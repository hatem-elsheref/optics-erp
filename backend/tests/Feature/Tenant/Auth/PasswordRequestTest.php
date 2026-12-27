<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Actions\ResetPasswordByLogin;
use App\Modules\Auth\Data\OperatorPasswordReset;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->mine = Branch::factory()->create(['code' => 'MINE']);
    $this->other = Branch::factory()->create(['code' => 'OTHER']);
});

/**
 * @param  list<string>  $permissions  of the person's own role
 * @param  list<Branch>  $branches
 * @param  array<string, mixed>  $attributes
 */
function prPerson(array $permissions = [], array $branches = [], array $attributes = []): User
{
    $user = User::factory()->create($attributes + ['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/** @param  list<Branch>  $branches */
function prOwner(array $branches = [], array $attributes = []): User
{
    $user = User::factory()->owner()->create($attributes);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

function prBrowser(): SpaBrowser
{
    return new SpaBrowser(test()->target, rtrim(test()->tenantUrl('/'), '/'));
}

/** @return TestResponse<Response> */
function prForgot(string $login, ?SpaBrowser $browser = null): TestResponse
{
    return ($browser ?? prBrowser())->send('POST', '/api/auth/password-requests', ['login' => $login]);
}

function prPending(User $user): PasswordResetRequest
{
    return PasswordResetRequest::query()->create(['user_id' => $user->id, 'status' => PasswordRequestStatus::Pending]);
}

/** @return list<string> the names on the list as the viewer sees it */
function prListed(User $viewer): array
{
    return test()->actingAs($viewer, 'sanctum')
        ->getJson(test()->tenantUrl('/api/password-requests'))
        ->assertOk()
        ->json('data.*.user.name');
}

it('answers the same for an unknown, a switched-off and an active account', function () {
    prPerson([], [$this->mine], ['username' => 'hany', 'phone' => '+201012345678']);
    prPerson([], [$this->mine], ['username' => 'gone', 'is_active' => false]);

    $answers = array_map(function (string $login): array {
        $response = prForgot($login)->assertStatus(202);

        return [$response->getStatusCode(), $response->getContent()];
    }, ['nobody', 'gone', 'hany', '01012345678']);

    expect(array_unique(array_map('serialize', $answers)))->toHaveCount(1)
        ->and($answers[0][1])->toBe('{"data":null}');
});

it('takes at least the same time whether or not the account exists', function () {
    prPerson([], [$this->mine], ['username' => 'hany']);

    foreach (['nobody', 'hany'] as $login) {
        $started = hrtime(true);
        prForgot($login)->assertStatus(202);
        expect((hrtime(true) - $started) / 1000)->toBeGreaterThanOrEqual(300_000);
    }
});

it('records a pending request only for an active account, by phone in any form or username', function () {
    $hany = prPerson([], [$this->mine], ['username' => 'hany', 'phone' => '+201012345678']);
    $gone = prPerson([], [$this->mine], ['username' => 'gone', 'is_active' => false]);

    prForgot('nobody');
    prForgot('gone');
    prForgot('+20 101 234 5678');

    $request = PasswordResetRequest::query()->sole();
    expect($request->user_id)->toBe($hany->id)
        ->and($request->status)->toBe(PasswordRequestStatus::Pending)
        ->and($request->requested_ip)->toBe('127.0.0.1')
        ->and(PasswordResetRequest::query()->where('user_id', $gone->id)->exists())->toBeFalse();

    expect(AuditEvent::query()->where('event', 'auth.password_reset_requested')->sole())
        ->actor_id->toBeNull()
        ->subject_id->toBe($hany->id)
        ->branch_ids->toBe([$this->mine->id]);
});

it('keeps one pending request per person and refreshes it', function () {
    $hany = prPerson([], [$this->mine], ['username' => 'hany']);
    $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00:00', 'UTC'));
    prForgot('hany');
    $this->travelTo(CarbonImmutable::parse('2026-12-10 11:00:00', 'UTC'));
    prForgot('HANY');

    $request = PasswordResetRequest::query()->where('user_id', $hany->id)->sole();
    expect($request->created_at->toIso8601String())->toBe('2026-12-10T11:00:00+00:00')
        ->and(AuditEvent::query()->where('event', 'auth.password_reset_requested')->count())->toBe(2);

    // A closed one does not stop a new one.
    $request->update(['status' => PasswordRequestStatus::Cancelled]);
    prForgot('hany');
    expect(PasswordResetRequest::query()->where('user_id', $hany->id)->count())->toBe(2);
});

it('throttles per login, whether or not it exists', function (string $login) {
    prPerson([], [$this->mine], ['username' => 'hany']);

    foreach (range(1, 5) as $attempt) {
        prForgot($login)->assertStatus(202);
    }

    prForgot($login)->assertStatus(429)->assertJsonPath('errors.request.0.code', 'too_many_requests');
    // Another login from the same address still goes through.
    prForgot('someone-else')->assertStatus(202);
})->with(['hany', 'nobody']);

it('throttles per address', function () {
    foreach (range(1, 20) as $attempt) {
        prForgot("nobody{$attempt}")->assertStatus(202);
    }

    prForgot('nobody-more')->assertStatus(429);
});

it('wants a login and a session', function () {
    prBrowser()->send('POST', '/api/auth/password-requests', [])
        ->assertStatus(422)
        ->assertJsonPath('errors.login.0.code', 'required');

    // Without the SPA's Referer there is no session: refused like signing in.
    $this->postJson($this->tenantUrl('/api/auth/password-requests'), ['login' => 'hany'])->assertForbidden();
});

it('lists pending requests of the people the viewer reaches, newest first', function () {
    $admin = prPerson(['users.manage'], [$this->mine]);
    $a = prPerson([], [$this->mine], ['name' => 'Alpha']);
    $b = prPerson([], [$this->mine], ['name' => 'Beta']);
    $outside = prPerson([], [$this->other], ['name' => 'Outside']);
    $both = prPerson([], [$this->mine, $this->other], ['name' => 'Both']);
    $closed = prPerson([], [$this->mine], ['name' => 'Closed']);
    $off = prPerson([], [$this->mine], ['name' => 'Off', 'is_active' => false]);
    $boss = prOwner([$this->mine], ['name' => 'Boss']);

    $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00:00', 'UTC'));
    foreach ([$a, $outside, $both, $off, $boss, $admin] as $person) {
        prPending($person);
    }
    PasswordResetRequest::query()->create(['user_id' => $closed->id, 'status' => PasswordRequestStatus::Resolved]);
    $this->travelTo(CarbonImmutable::parse('2026-12-10 11:00:00', 'UTC'));
    prPending($b);

    // Bounded admin: their branches only, no owners, not themselves, not switched off.
    expect(prListed($admin))->toBe(['Beta', 'Alpha']);

    // Everywhere but not an owner: still no owner's request.
    $wide = prPerson(['users.manage', 'branches.all']);
    expect(prListed($wide))->toEqualCanonicalizing(['Alpha', 'Beta', 'Outside', 'Both', $admin->name]);

    // An owner sees every active person's, owners' included.
    expect(prListed(prOwner()))->toEqualCanonicalizing(['Alpha', 'Beta', 'Outside', 'Both', 'Boss', $admin->name]);

    $response = $this->actingAs($admin, 'sanctum')->getJson($this->tenantUrl('/api/password-requests?per_page=10'))
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('meta.per_page', 10)
        ->assertJsonPath('data.0.status', 'pending')
        ->assertJsonPath('data.0.user.id', $b->id)
        ->assertJsonPath('data.0.user.branches.0.code', 'MINE');
    expect($response->json('data.0'))->toHaveKeys(['id', 'created_at', 'requested_ip', 'user_agent', 'user.role.slug']);
});

it('takes users.manage to list and dismiss', function () {
    $nobody = prPerson([], [$this->mine]);
    $request = prPending(prPerson([], [$this->mine]));

    $this->actingAs($nobody, 'sanctum')->getJson($this->tenantUrl('/api/password-requests'))->assertForbidden();
    $this->postJson($this->tenantUrl("/api/password-requests/{$request->id}/dismiss"))->assertForbidden();
    expect($request->fresh()->status)->toBe(PasswordRequestStatus::Pending);
});

it('dismisses a request within reach, and audits it', function () {
    $admin = prPerson(['users.manage'], [$this->mine]);
    $target = prPerson([], [$this->mine]);
    $request = prPending($target);

    $this->actingAs($admin, 'sanctum')
        ->postJson($this->tenantUrl("/api/password-requests/{$request->id}/dismiss"))
        ->assertNoContent();

    expect($request->fresh())
        ->status->toBe(PasswordRequestStatus::Cancelled)
        ->resolved_by->toBe($admin->id)
        ->resolved_at->not->toBeNull();
    expect(AuditEvent::query()->where('event', 'user.password_request_dismissed')->sole())
        ->actor_id->toBe($admin->id)
        ->subject_id->toBe($target->id)
        ->branch_ids->toBe([$this->mine->id]);

    // Only a pending one.
    $this->postJson($this->tenantUrl("/api/password-requests/{$request->id}/dismiss"))
        ->assertStatus(422)
        ->assertJsonPath('errors.request.0.code', 'not_pending');
});

it('hides or refuses requests beyond the admin\'s reach', function () {
    $admin = prPerson(['users.manage'], [$this->mine]);
    $outside = prPending(prPerson([], [$this->other]));
    $boss = prPending(prOwner([$this->mine]));
    $stronger = prPending(prPerson(['users.manage', 'audit.view'], [$this->mine]));

    $this->actingAs($admin, 'sanctum');
    $this->postJson($this->tenantUrl("/api/password-requests/{$outside->id}/dismiss"))->assertNotFound();
    $this->postJson($this->tenantUrl("/api/password-requests/{$boss->id}/dismiss"))->assertNotFound();
    $this->postJson($this->tenantUrl("/api/password-requests/{$stronger->id}/dismiss"))
        ->assertStatus(422)
        ->assertJsonPath('errors.request.0.code', 'beyond_own');

    // An admin over every branch who is not the owner may not dismiss the owner's.
    $wide = prPerson(['users.manage', 'branches.all']);
    $this->actingAs($wide, 'sanctum')
        ->postJson($this->tenantUrl("/api/password-requests/{$boss->id}/dismiss"))
        ->assertStatus(422)
        ->assertJsonPath('errors.request.0.code', 'beyond_own');

    expect(PasswordResetRequest::query()->where('status', PasswordRequestStatus::Pending)->count())->toBe(3);
});

it('resolves the pending request when a manager sets a new password', function () {
    $admin = prPerson(['users.manage'], [$this->mine]);
    $target = prPerson([], [$this->mine]);
    $request = prPending($target);

    $this->actingAs($admin, 'sanctum')
        ->getJson($this->tenantUrl("/api/users/{$target->id}"))
        ->assertJsonPath('data.pending_password_request.created_at', $request->created_at->toIso8601String());
    $listed = collect($this->getJson($this->tenantUrl('/api/users'))->assertOk()->json('data'))->keyBy('id');
    expect($listed[$target->id]['pending_password_request'])->not->toBeNull()
        ->and($listed[$admin->id]['pending_password_request'])->toBeNull();

    $this->putJson($this->tenantUrl("/api/users/{$target->id}/password"), ['password' => 'brand-new-pass'])->assertNoContent();

    expect($request->fresh())
        ->status->toBe(PasswordRequestStatus::Resolved)
        ->resolved_by->toBe($admin->id);
    expect($target->fresh()->must_change_password)->toBeTrue();
    $this->getJson($this->tenantUrl("/api/users/{$target->id}"))
        ->assertJsonPath('data.pending_password_request', null)
        ->assertJsonPath('data.must_change_password', true);
});

it('resolves the pending request on a platform reset', function () {
    $target = prPerson([], [$this->mine], ['username' => 'hany']);
    $request = prPending($target);

    app(ResetPasswordByLogin::class)->handle(new OperatorPasswordReset('hany', 'platform-pass'));

    expect($request->fresh())->status->toBe(PasswordRequestStatus::Resolved)->resolved_by->toBeNull()
        ->and($target->fresh()->must_change_password)->toBeTrue();
});

it('counts waiting requests on the dashboard for those who can act on them', function () {
    $admin = prPerson(['users.manage'], [$this->mine]);
    prPending(prPerson([], [$this->mine]));
    prPending(prPerson([], [$this->mine]));
    prPending(prPerson([], [$this->other]));

    $attention = fn (User $viewer) => collect($this->actingAs($viewer, 'sanctum')
        ->getJson($this->tenantUrl('/api/dashboard'))->assertOk()->json('data.attention'))
        ->firstWhere('code', 'password_reset_requests');

    expect($attention($admin))->toBe(['code' => 'password_reset_requests', 'params' => ['count' => 2]])
        ->and($attention(prOwner()))->toBe(['code' => 'password_reset_requests', 'params' => ['count' => 3]])
        ->and($attention(prPerson(['audit.view'], [$this->mine])))->toBeNull()
        ->and($attention(prPerson(['users.manage'], [Branch::factory()->create()])))->toBeNull();
});

it('resolves their pending request when the person changes their own password', function () {
    $hany = prPerson([], [$this->mine], ['username' => 'hany', 'password' => 'secret-pass']);
    $request = prPending($hany);
    $browser = prBrowser();
    $browser->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => 'secret-pass'])->assertOk();

    $browser->send('PUT', '/api/auth/password', [
        'current_password' => 'secret-pass', 'password' => 'brand-new-pass', 'password_confirmation' => 'brand-new-pass',
    ])->assertNoContent();

    expect($request->fresh())
        ->status->toBe(PasswordRequestStatus::Resolved)
        ->resolved_by->toBe($hany->id)
        ->resolved_at->not->toBeNull();
});

it('leaves out of the list and the count those holding more than the viewer', function () {
    $admin = prPerson(['users.manage'], [$this->mine]);
    $this->travelTo(CarbonImmutable::parse('2026-12-10 10:00:00', 'UTC'));
    prPending(prPerson([], [$this->mine], ['name' => 'Older']));
    $this->travelTo(CarbonImmutable::parse('2026-12-10 11:00:00', 'UTC'));
    prPending(prPerson(['audit.view'], [$this->mine], ['name' => 'Stronger']));
    prPending(prPerson([], [$this->mine], ['name' => 'Granted', 'permissions_grant' => ['audit.view']]));
    $this->travelTo(CarbonImmutable::parse('2026-12-10 12:00:00', 'UTC'));
    prPending(prPerson([], [$this->mine], ['name' => 'Newer']));

    $this->actingAs($admin, 'sanctum');
    foreach (['Newer', 'Older'] as $index => $name) {
        $this->getJson($this->tenantUrl('/api/password-requests?per_page=10&page=1'))
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath("data.{$index}.user.name", $name)
            ->assertJsonCount(2, 'data');
    }

    $attention = collect($this->getJson($this->tenantUrl('/api/dashboard'))->assertOk()->json('data.attention'));
    expect($attention->firstWhere('code', 'password_reset_requests')['params'])->toBe(['count' => 2]);
});

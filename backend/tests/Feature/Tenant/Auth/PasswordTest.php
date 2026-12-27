<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Actions\RevokeUserSessions;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $this->user = User::factory()->owner()->create(['username' => 'hany', 'password' => 'secret-pass']);
    $this->login = fn (SpaBrowser $browser, string $password = 'secret-pass') => $browser
        ->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => $password]);
    $this->change = fn (array $body = []) => $this->browser->send('PUT', '/api/auth/password', $body + [
        'current_password' => 'secret-pass',
        'password' => 'brand-new-pass',
        'password_confirmation' => 'brand-new-pass',
    ]);
});

it('changes own password and revokes other sessions', function () {
    $this->user->branches()->attach(($branch = Branch::factory()->create())->id);
    $other = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    ($this->login)($other)->assertOk();
    ($this->login)($this->browser)->assertOk();
    expect(DB::table('sessions')->where('user_id', $this->user->id)->count())->toBe(2);

    ($this->change)()->assertNoContent();

    expect(Hash::check('brand-new-pass', $this->user->fresh()->password))->toBeTrue()
        ->and(DB::table('sessions')->where('user_id', $this->user->id)->count())->toBe(1);

    $this->browser->send('GET', '/api/auth/me')->assertOk();
    $other->send('GET', '/api/auth/me')->assertStatus(401);
    ($this->login)($other, 'brand-new-pass')->assertOk();

    expect(AuditEvent::query()->where('event', 'auth.password_changed')->sole())
        ->actor_id->toBe($this->user->id)
        ->subject_id->toBe($this->user->id)
        ->branch_ids->toBe([$branch->id]);
});

it('requires the current password', function () {
    ($this->login)($this->browser)->assertOk();

    ($this->change)(['current_password' => 'nope-nope'])
        ->assertStatus(422)
        ->assertJsonPath('errors.current_password.0.code', 'current_password');

    expect(Hash::check('secret-pass', $this->user->fresh()->password))->toBeTrue();
});

it('requires a confirmed password of 8 characters', function () {
    ($this->login)($this->browser)->assertOk();

    ($this->change)(['password' => 'short', 'password_confirmation' => 'short'])
        ->assertStatus(422)
        ->assertJsonPath('errors.password.0.code', 'min')
        ->assertJsonPath('errors.password.0.params.min', 8);

    ($this->change)(['password_confirmation' => 'something-else'])
        ->assertStatus(422)
        ->assertJsonPath('errors.password.0.code', 'confirmed');
});

it('allows own password change when the tenant is suspended', function () {
    ($this->login)($this->browser)->assertOk();
    $original = Tenant::findOrFail('test')->only('status');
    Tenant::findOrFail('test')->update(['status' => TenantStatus::Suspended]);
    TenantProfile::forget('test');

    try {
        ($this->change)()->assertNoContent();
    } finally {
        Tenant::findOrFail('test')->update($original);
        TenantProfile::forget('test');
    }
});

it('revokes every session of one user only', function () {
    $someone = User::factory()->owner()->create();
    foreach (['a' => $this->user->id, 'b' => $this->user->id, 'c' => $someone->id] as $id => $userId) {
        DB::table('sessions')->insert(['id' => $id, 'user_id' => $userId, 'payload' => '', 'last_activity' => time()]);
    }

    app(RevokeUserSessions::class)->handle($this->user);

    expect(DB::table('sessions')->pluck('id')->all())->toBe(['c']);
});

it('throttles password changes per person', function () {
    ($this->login)($this->browser)->assertOk();

    foreach (range(1, 5) as $attempt) {
        ($this->change)(['current_password' => 'nope-nope'])->assertStatus(422);
    }

    $response = ($this->change)()
        ->assertStatus(429)
        ->assertJsonPath('errors.request.0.code', 'too_many_requests');

    expect((int) $response->headers->get('Retry-After'))->toBeGreaterThan(0)
        ->and(Hash::check('secret-pass', $this->user->fresh()->password))->toBeTrue();

    // Someone else at the same address is not held back.
    User::factory()->owner()->create(['username' => 'nour', 'password' => 'secret-pass']);
    $other = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $other->send('POST', '/api/auth/login', ['login' => 'nour', 'password' => 'secret-pass'])->assertOk();
    $other->send('PUT', '/api/auth/password', [
        'current_password' => 'secret-pass', 'password' => 'brand-new-pass', 'password_confirmation' => 'brand-new-pass',
    ])->assertNoContent();
});

<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

// The tenant record is central, so the wrapping tenant transaction does not roll these changes back.
$columns = ['name', 'status', 'trial_ends_at', 'max_branches', 'max_users'];

beforeEach(function () use ($columns) {
    $this->original = Tenant::findOrFail('test')->only($columns);
    dashboardTenant(['status' => TenantStatus::Active, 'trial_ends_at' => null, 'max_branches' => 10, 'max_users' => 50]);

    $this->travelTo(CarbonImmutable::parse('2026-12-10 12:00:00', 'UTC'));
    $this->mine = Branch::factory()->create(['code' => 'MINE']);
    $this->other = Branch::factory()->create(['code' => 'OTHER']);
});

afterEach(function () {
    dashboardTenant($this->original);
});

/** @param  array<string, mixed>  $attributes */
function dashboardTenant(array $attributes): void
{
    Tenant::findOrFail('test')->update($attributes);
    TenantProfile::forget('test');
}

/**
 * @param  list<string>  $permissions  of the person's own role
 * @param  list<Branch>  $branches
 */
function dashboardViewer(array $permissions = [], array $branches = []): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/** @param  array<string, mixed>  $attributes */
function dashboardEvent(array $attributes = []): AuditEvent
{
    return AuditEvent::query()->create($attributes + [
        'occurred_at' => CarbonImmutable::now()->utc(),
        'event' => 'thing.happened',
        'severity' => Severity::Info,
    ]);
}

/** @param  array<string, string>  $headers */
function dashboard(User $viewer, array $headers = []): TestResponse
{
    return test()->actingAs($viewer, 'sanctum')->getJson(test()->tenantUrl('/api/dashboard'), $headers)->assertOk();
}

/** @return array<string, array<string, int>> code => params */
function attention(User $viewer): array
{
    return array_column(dashboard($viewer)->json('data.attention'), 'params', 'code');
}

it('requires a session', function () {
    $this->getJson($this->tenantUrl('/api/dashboard'))->assertUnauthorized();
});

it('gives someone without permissions the tenant and attention only', function () {
    dashboardTenant(['name' => 'Shop']);
    dashboardEvent();

    $data = dashboard(dashboardViewer([], [$this->mine]))->json('data');

    expect($data)->toBe(['tenant' => ['name' => 'Shop', 'status' => 'active', 'trial_ends_at' => null], 'attention' => []]);
});

it('adds each block with its own permission', function (string $permission, array $blocks) {
    $data = dashboard(dashboardViewer([$permission], [$this->mine]))->json('data');

    expect(array_keys($data))->toEqualCanonicalizing(['tenant', 'attention', ...$blocks]);
})->with([
    ['users.manage', ['staff', 'branches_today', 'password_requests']],
    ['branches.manage', ['branches']],
    ['branches.all', ['branches']],
    ['audit.view', ['activity', 'today']],
]);

it('lists people without a branch only to users.manage with branches.all', function () {
    expect(dashboard(dashboardViewer(['users.manage', 'branches.all']))->json('data'))->toHaveKey('unassigned_users')
        ->and(dashboard(dashboardViewer(['branches.all']))->json('data'))->not->toHaveKey('unassigned_users')
        ->and(dashboard(dashboardViewer(['users.manage'], [$this->mine]))->json('data'))->not->toHaveKey('unassigned_users');
});

it('counts active staff and branches against the limits', function () {
    dashboardTenant(['max_branches' => 5, 'max_users' => 20]);
    Branch::factory()->inactive()->create();
    User::factory()->create();
    User::factory()->inactive()->create();

    dashboard(dashboardViewer(['users.manage', 'branches.all']))
        ->assertJsonPath('data.staff', ['active' => 2, 'max' => 20])
        ->assertJsonPath('data.branches', ['active' => 2, 'max' => 5]);
});

it('shows a branch admin only what is within their reach', function () {
    $viewer = dashboardViewer(['users.manage', 'branches.manage', 'audit.view'], [$this->mine]);
    dashboardViewer([], [$this->mine]);
    dashboardViewer([], [$this->other]);
    dashboardViewer([], [$this->mine, $this->other]);
    dashboardViewer(['branches.all'], [$this->mine]);
    dashboardViewer();
    $mine = dashboardEvent(['branch_id' => $this->mine->id, 'event' => 'auth.login_failed']);
    $about = dashboardEvent(['occurred_at' => now()->subHour(), 'branch_ids' => [$this->other->id, $this->mine->id]]);
    dashboardEvent(['branch_id' => $this->other->id, 'event' => 'auth.login_failed']);
    dashboardEvent(['event' => 'auth.login_failed']);

    $response = dashboard($viewer)
        ->assertJsonPath('data.staff.active', 2)
        ->assertJsonPath('data.branches.active', 1)
        ->assertJsonPath('data.activity.today', 2)
        ->assertJsonPath('data.activity.failed_logins_24h', 1)
        ->assertJsonPath('data.activity.latest.*.id', [$mine->id, $about->id]);

    expect($response->json('data.attention'))->toBe([]);
});

it('narrows the trail, not the limits, to the active branch', function () {
    $mine = dashboardEvent(['branch_id' => $this->mine->id]);
    dashboardEvent(['branch_id' => $this->other->id]);
    dashboardEvent();
    $viewer = dashboardViewer(['users.manage', 'audit.view', 'branches.all']);

    dashboard($viewer)->assertJsonPath('data.activity.today', 3);
    dashboard($viewer, ['X-Branch-Id' => $this->mine->id])
        ->assertJsonPath('data.activity.today', 1)
        ->assertJsonPath('data.activity.latest.*.id', [$mine->id])
        ->assertJsonPath('data.staff.active', 1)
        ->assertJsonPath('data.branches.active', 2);
});

it('refuses an active branch the person cannot work in', function () {
    $this->actingAs(dashboardViewer([], [$this->mine]), 'sanctum')
        ->getJson($this->tenantUrl('/api/dashboard'), ['X-Branch-Id' => $this->other->id])
        ->assertForbidden()
        ->assertJsonPath('errors.branch.0.code', 'branch_forbidden');
});

it('lists the six newest events as the trail does, without a query per row', function () {
    $ids = collect(range(1, 8))->map(fn (int $i): string => dashboardEvent(['occurred_at' => now()->subMinutes($i)])->id);
    $viewer = dashboardViewer(['audit.view', 'branches.all']);

    DB::connection('tenant')->enableQueryLog();
    $response = dashboard($viewer);
    $queries = collect(DB::connection('tenant')->getQueryLog())->filter(fn (array $q): bool => str_contains($q['query'], 'audit_events'));
    DB::connection('tenant')->disableQueryLog();

    // today, failed in 24h, the six newest, and today's list for the home page.
    expect($queries)->toHaveCount(4)
        ->and($response->json('data.activity.latest.*.id'))->toBe($ids->take(6)->all())
        ->and($response->json('data.activity.latest.0'))->toHaveKeys(['occurred_at', 'actor_name', 'event', 'severity', 'data']);
});

it('counts today as the Cairo day', function (string $now, string $start) {
    $this->travelTo(CarbonImmutable::parse($now, 'UTC'));
    $start = CarbonImmutable::parse($start, 'UTC');
    dashboardEvent(['occurred_at' => $start->subSecond()]);
    dashboardEvent(['occurred_at' => $start]);

    dashboard(dashboardViewer(['audit.view', 'branches.all']))->assertJsonPath('data.activity.today', 1);
})->with([
    'winter, UTC+2' => ['2026-12-09 22:30:00', '2026-12-09 22:00:00'],
    'summer, UTC+3' => ['2026-07-14 21:30:00', '2026-07-14 21:00:00'],
]);

it('counts failed logins of the last 24 hours, whatever the day', function () {
    foreach ([now()->subDay(), now()->subDay()->subSecond(), now()->subHours(20)] as $at) {
        dashboardEvent(['occurred_at' => $at, 'event' => 'auth.login_failed']);
    }

    dashboard(dashboardViewer(['audit.view', 'branches.all']))->assertJsonPath('data.activity.failed_logins_24h', 2);
});

it('flags failed logins from three, to readers of the trail only', function () {
    $auditor = dashboardViewer(['audit.view', 'branches.all']);
    $plain = dashboardViewer([], [$this->mine]);
    dashboardEvent(['event' => 'auth.login_failed']);
    dashboardEvent(['event' => 'auth.login_failed']);

    expect(attention($auditor))->not->toHaveKey('failed_logins');

    dashboardEvent(['event' => 'auth.login_failed']);

    expect(attention($auditor)['failed_logins'])->toBe(['count' => 3])
        ->and(attention($plain))->toBe([]);
});

it('warns of a trial ending within fourteen days', function (int $seconds, ?int $days) {
    dashboardTenant(['status' => TenantStatus::Trial, 'trial_ends_at' => now()->addSeconds($seconds)]);

    expect(attention(dashboardViewer())['trial_ending']['days'] ?? null)->toBe($days);
})->with([
    'just over' => [14 * 86400 + 1, null],
    'fourteen days' => [14 * 86400, 14],
    'an hour' => [3600, 1],
    'ended' => [-1, null],
]);

it('says nothing about the trial of an active tenant', function () {
    dashboardTenant(['status' => TenantStatus::Active, 'trial_ends_at' => now()->addDay()]);

    expect(attention(dashboardViewer()))->toBe([]);
});

it('counts active people who have no branch to work in', function () {
    $admin = dashboardViewer(['users.manage', 'branches.all']);
    User::factory()->owner()->create();
    User::factory()->inactive()->create();
    dashboardViewer([], [$this->mine]);

    expect(attention($admin))->not->toHaveKey('users_without_branch');

    dashboardViewer();

    expect(attention($admin)['users_without_branch'])->toBe(['count' => 1])
        ->and(attention(dashboardViewer(['users.manage'], [$this->mine])))->not->toHaveKey('users_without_branch');
});

it('warns when one place or none is left for staff, counting everyone', function () {
    $admin = dashboardViewer(['users.manage'], [$this->mine]);
    dashboardViewer([], [$this->other]);
    dashboardTenant(['max_users' => 4]);

    expect(attention($admin))->not->toHaveKey('limit_users_near');

    dashboardTenant(['max_users' => 3]);

    expect(attention($admin)['limit_users_near'])->toBe(['active' => 2, 'max' => 3]);
});

it('says when the branch limit is reached, to branches.all only', function () {
    $all = dashboardViewer(['branches.all']);
    $bounded = dashboardViewer(['branches.manage'], [$this->mine, $this->other]);
    dashboardTenant(['max_branches' => 3]);

    expect(attention($all))->not->toHaveKey('limit_branches_reached');

    dashboardTenant(['max_branches' => 2]);

    expect(attention($all)['limit_branches_reached'])->toBe(['active' => 2, 'max' => 2])
        ->and(attention($bounded))->toBe([]);
});

/** @return array<string, array<string, mixed>> branch id => its row */
function branchesToday(User $viewer): array
{
    return collect(dashboard($viewer)->json('data.branches_today'))->keyBy('id')->all();
}

function dashboardLogin(User $user, CarbonInterface $at, bool $failed = false): AuditEvent
{
    return dashboardEvent([
        'occurred_at' => $at,
        'event' => $failed ? 'auth.login_failed' : 'auth.login',
        'severity' => $failed ? Severity::Warning : Severity::Info,
        'subject_type' => 'user',
        'subject_id' => $user->id,
        'subject_label' => $user->name,
        'actor_id' => $failed ? null : $user->id,
        'actor_name' => $failed ? null : $user->name,
        'branch_ids' => $user->assignedBranchIds(),
    ]);
}

function dashboardPending(User $user): PasswordResetRequest
{
    return PasswordResetRequest::query()->create(['user_id' => $user->id, 'status' => PasswordRequestStatus::Pending]);
}

it('lists today\'s events as the trail shows them, newest first, from the start of the Cairo day', function () {
    // 2026-12-10 12:00 UTC is 14:00 in Cairo; the day began at 2026-12-09 22:00 UTC.
    $actor = dashboardViewer([], [$this->mine]);
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-12-09 21:30:00', 'UTC')]); // 23:30 yesterday in Cairo
    $first = dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-12-09 22:00:00', 'UTC'), 'branch_id' => $this->mine->id]);
    $last = dashboardEvent([
        'occurred_at' => now()->subMinute(), 'event' => 'user.updated', 'actor_id' => $actor->id, 'actor_name' => $actor->name,
        'subject_type' => 'user', 'subject_id' => $actor->id, 'subject_label' => $actor->name,
    ]);

    $today = dashboard(dashboardViewer(['audit.view', 'branches.all']))->json('data.today');

    expect($today['truncated'])->toBeFalse()
        ->and($today['first_event_at'])->toBe($first->occurred_at->toIso8601String())
        ->and(array_column($today['events'], 'id'))->toBe([$last->id, $first->id])
        ->and($today['events'][0])->toBe([
            'id' => $last->id,
            'event' => 'user.updated',
            'occurred_at' => $last->occurred_at->toIso8601String(),
            'actor' => ['id' => $actor->id, 'name' => $actor->name],
            'subject_label' => $actor->name,
            'subject_type' => 'user',
            'subject_id' => $actor->id,
            'branch_id' => null,
        ])
        ->and($today['events'][1]['actor'])->toBeNull();
});

it('gives no first event on a quiet day', function () {
    dashboardEvent(['occurred_at' => now()->subDay()]);

    dashboard(dashboardViewer(['audit.view', 'branches.all']))
        ->assertJsonPath('data.today', ['first_event_at' => null, 'events' => [], 'truncated' => false]);
});

it('shows at most 300 of today\'s events and says when there were more', function () {
    $start = CarbonImmutable::parse('2026-12-09 22:00:00', 'UTC');
    $rows = collect(range(0, 300))->map(fn (int $i): array => [
        'id' => (string) Str::ulid(), 'occurred_at' => $start->addSeconds($i), 'event' => 'thing.happened', 'severity' => 'info',
    ]);
    DB::connection('tenant')->table('audit_events')->insert($rows->all());
    $viewer = dashboardViewer(['audit.view', 'branches.all']);

    $today = dashboard($viewer)->json('data.today');

    expect($today['events'])->toHaveCount(300)
        ->and($today['truncated'])->toBeTrue()
        ->and($today['events'][0]['id'])->toBe($rows->last()['id'])
        ->and($today['first_event_at'])->toBe($start->toIso8601String());

    DB::connection('tenant')->table('audit_events')->where('id', $rows->first()['id'])->delete();

    expect(dashboard($viewer)->json('data.today'))->truncated->toBeFalse()->events->toHaveCount(300);
});

it('keeps today\'s events within the trail the viewer may read', function () {
    $mine = dashboardEvent(['branch_id' => $this->mine->id]);
    $about = dashboardEvent(['branch_ids' => [$this->mine->id]]);
    dashboardEvent(['branch_id' => $this->other->id]);
    dashboardEvent();

    expect(dashboard(dashboardViewer(['audit.view'], [$this->mine]))->json('data.today.events.*.id'))
        ->toEqualCanonicalizing([$mine->id, $about->id]);
});

it('lists every active branch with branches.all, and only the assigned ones otherwise', function () {
    $closed = Branch::factory()->inactive()->create(['code' => 'SHUT']);
    $open = Branch::query()->where('is_active', true)->pluck('id')->all();

    expect(array_keys(branchesToday(dashboardViewer(['users.manage', 'branches.all']))))->toEqualCanonicalizing($open)
        ->and($open)->toContain($this->mine->id, $this->other->id)->not->toContain($closed->id)
        ->and(array_keys(branchesToday(dashboardViewer(['users.manage'], [$this->mine, $closed]))))
        ->toEqualCanonicalizing([$this->mine->id, $closed->id]);

    expect(branchesToday(dashboardViewer(['users.manage'], [$this->mine]))[$this->mine->id])
        ->toMatchArray(['name' => $this->mine->name, 'code' => 'MINE', 'is_active' => true]);
});

it('lists each branch\'s active staff within reach, with how their sign-ins went today', function () {
    $admin = dashboardViewer(['users.manage'], [$this->mine]);
    $mona = dashboardViewer([], [$this->mine]);
    $both = dashboardViewer([], [$this->mine, $this->other]);
    $away = dashboardViewer([], [$this->other]);
    User::factory()->inactive()->create()->branches()->attach($this->mine->id);
    $yesterday = CarbonImmutable::parse('2026-12-09 21:30:00', 'UTC'); // 23:30 in Cairo, the day before
    dashboardLogin($mona, $yesterday);
    dashboardLogin($mona, $yesterday, failed: true);
    $first = dashboardLogin($mona, CarbonImmutable::parse('2026-12-10 07:00:00', 'UTC'));
    $last = dashboardLogin($mona, CarbonImmutable::parse('2026-12-10 11:00:00', 'UTC'));
    dashboardLogin($mona, CarbonImmutable::parse('2026-12-10 08:00:00', 'UTC'), failed: true);
    dashboardLogin($mona, CarbonImmutable::parse('2026-12-10 08:01:00', 'UTC'), failed: true);
    dashboardLogin($away, now()->subHour());

    $staff = collect(branchesToday($admin)[$this->mine->id]['staff'])->keyBy('id');

    expect($staff->keys()->all())->toEqualCanonicalizing([$admin->id, $mona->id])
        ->and($staff[$mona->id])->toBe([
            'id' => $mona->id,
            'name' => $mona->name,
            'role' => ['id' => $mona->role->id, 'slug' => $mona->role->slug, 'name' => $mona->role->name],
            'first_login_at' => $first->occurred_at->toIso8601String(),
            'last_login_at' => $last->occurred_at->toIso8601String(),
            'failed_logins_today' => 2,
        ])
        ->and($staff[$admin->id])->toMatchArray(['first_login_at' => null, 'last_login_at' => null, 'failed_logins_today' => 0]);

    // Seen by someone over every branch, a person working in two is listed in both.
    $wide = branchesToday(dashboardViewer(['users.manage', 'branches.all']));
    expect(array_column($wide[$this->other->id]['staff'], 'id'))->toEqualCanonicalizing([$both->id, $away->id])
        ->and(array_column($wide[$this->mine->id]['staff'], 'id'))->toContain($both->id);
});

it('counts a branch\'s trail by Cairo hour, for readers of the trail only', function () {
    // Cairo is UTC+2 in December: 21:30 UTC the day before is 23:30 yesterday, 22:10 UTC is 00:10 today.
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-12-09 21:30:00', 'UTC'), 'branch_id' => $this->mine->id]);
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-12-09 22:10:00', 'UTC'), 'branch_id' => $this->mine->id]);
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-12-10 07:05:00', 'UTC'), 'branch_ids' => [$this->mine->id]]);
    dashboardEvent([
        'occurred_at' => CarbonImmutable::parse('2026-12-10 07:50:00', 'UTC'), 'branch_ids' => [$this->mine->id, $this->other->id],
        'event' => 'auth.login_failed',
    ]);
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-12-10 08:00:00', 'UTC'), 'branch_id' => $this->other->id]);

    $wide = branchesToday(dashboardViewer(['users.manage', 'audit.view', 'branches.all']));

    expect($wide[$this->mine->id]['hours'])->toBe([
        ['hour' => 0, 'events' => 1, 'failed' => 0],
        ['hour' => 9, 'events' => 2, 'failed' => 1],
    ])
        ->and($wide[$this->other->id]['hours'])->toBe([
            ['hour' => 9, 'events' => 1, 'failed' => 1],
            ['hour' => 10, 'events' => 1, 'failed' => 0],
        ])
        ->and(branchesToday(dashboardViewer(['users.manage', 'branches.all']))[$this->mine->id]['hours'])->toBe([]);
});

it('takes the hour in summer time, UTC+3', function () {
    $this->travelTo(CarbonImmutable::parse('2026-07-14 12:00:00', 'UTC'));
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-07-13 21:00:00', 'UTC'), 'branch_id' => $this->mine->id]);
    dashboardEvent(['occurred_at' => CarbonImmutable::parse('2026-07-13 20:59:59', 'UTC'), 'branch_id' => $this->mine->id]);

    expect(branchesToday(dashboardViewer(['users.manage', 'audit.view'], [$this->mine]))[$this->mine->id]['hours'])
        ->toBe([['hour' => 0, 'events' => 1, 'failed' => 0]]);
});

it('shows a branch admin the hours of their own branches only', function () {
    dashboardEvent(['branch_id' => $this->mine->id]);
    dashboardEvent(['branch_id' => $this->other->id]);

    $rows = branchesToday(dashboardViewer(['users.manage', 'audit.view'], [$this->mine]));

    expect(array_keys($rows))->toBe([$this->mine->id])
        ->and($rows[$this->mine->id]['hours'])->toBe([['hour' => 14, 'events' => 1, 'failed' => 0]]);
});

it('flags what needs attention in each branch', function () {
    $admin = dashboardViewer(['users.manage', 'audit.view', 'branches.all']);
    foreach ([now()->subHours(23), now()->subHours(2), now()->subMinute()] as $at) {
        dashboardEvent(['occurred_at' => $at, 'event' => 'auth.login_failed', 'branch_ids' => [$this->mine->id]]);
    }
    dashboardEvent(['occurred_at' => now()->subDay()->subSecond(), 'event' => 'auth.login_failed', 'branch_id' => $this->other->id]);
    dashboardEvent(['event' => 'auth.login_failed', 'branch_id' => $this->other->id]);
    dashboardPending(dashboardViewer([], [$this->other]));
    dashboardPending(dashboardViewer([], [$this->other, $this->mine]));

    $rows = branchesToday($admin);

    expect($rows[$this->mine->id]['attention'])->toBe([
        ['code' => 'failed_logins', 'params' => ['count' => 3]],
        ['code' => 'password_reset_requests', 'params' => ['count' => 1]],
    ])
        ->and($rows[$this->other->id]['attention'])->toBe([['code' => 'password_reset_requests', 'params' => ['count' => 2]]])
        // Failed sign-ins are for readers of the trail.
        ->and(branchesToday(dashboardViewer(['users.manage', 'branches.all']))[$this->mine->id]['attention'])
        ->toBe([['code' => 'password_reset_requests', 'params' => ['count' => 1]]]);
});

it('lists up to ten active people with no branch, newest first', function () {
    $admin = dashboardViewer(['users.manage', 'branches.all']);
    User::factory()->inactive()->create();
    User::factory()->owner()->create();
    dashboardViewer(['branches.all']);
    $ids = collect(range(1, 11))->map(function (int $i): string {
        $this->travelTo(CarbonImmutable::parse('2026-12-10 12:00:00', 'UTC')->subMinutes(12 - $i));

        return dashboardViewer()->id;
    });
    $this->travelTo(CarbonImmutable::parse('2026-12-10 12:00:00', 'UTC'));

    $listed = dashboard($admin)->json('data.unassigned_users');
    $newest = User::query()->findOrFail($ids->last());

    expect(array_column($listed, 'id'))->toBe($ids->reverse()->take(10)->values()->all())
        ->and($listed[0])->toBe(['id' => $newest->id, 'name' => $newest->name, 'created_at' => $newest->created_at->toIso8601String()]);
});

it('lists the password requests the viewer could resolve, five at most', function () {
    $admin = dashboardViewer(['users.manage'], [$this->mine]);
    $people = collect(range(1, 6))->map(function (int $i): PasswordResetRequest {
        $this->travelTo(CarbonImmutable::parse('2026-12-10 12:00:00', 'UTC')->subMinutes(10 - $i));

        return dashboardPending(dashboardViewer([], [$this->mine]));
    });
    $this->travelTo(CarbonImmutable::parse('2026-12-10 12:00:00', 'UTC'));
    dashboardPending(dashboardViewer([], [$this->other]));
    $boss = User::factory()->owner()->create();
    $boss->branches()->attach($this->mine->id);
    dashboardPending($boss);
    dashboardPending(dashboardViewer(['users.manage', 'audit.view'], [$this->mine]));
    dashboardPending($admin);
    $inactive = dashboardViewer([], [$this->mine]);
    dashboardPending($inactive);
    $inactive->update(['is_active' => false]);

    $requests = dashboard($admin)->json('data.password_requests');
    $newest = $people->last();

    expect($requests['count'])->toBe(6)
        ->and(array_column($requests['items'], 'id'))->toBe($people->reverse()->take(5)->pluck('id')->values()->all())
        ->and($requests['items'][0])->toBe([
            'id' => $newest->id,
            'user' => ['id' => $newest->user->id, 'name' => $newest->user->name],
            'created_at' => $newest->created_at->toIso8601String(),
        ]);

    expect(attention($admin)['password_reset_requests'])->toBe(['count' => 6]);
});

it('builds the home page in a handful of queries, however many branches and people', function () {
    $viewer = dashboardViewer(['users.manage', 'audit.view', 'branches.all']);
    $queries = function () use ($viewer): int {
        DB::connection('tenant')->flushQueryLog();
        DB::connection('tenant')->enableQueryLog();
        dashboard($viewer);
        $count = count(DB::connection('tenant')->getQueryLog());
        DB::connection('tenant')->disableQueryLog();

        return $count;
    };
    $grow = function (int $size): void {
        foreach (range(1, $size) as $i) {
            $branch = Branch::factory()->create();

            foreach (range(1, $size) as $j) {
                $person = dashboardViewer([], [$branch, $this->mine]);
                dashboardLogin($person, now()->subMinutes($j));
                dashboardLogin($person, now()->subMinutes($j), failed: true);
                dashboardPending($person);
            }
        }
    };

    $grow(1);
    $queries(); // The first request also loads the viewer's role.
    $small = $queries();
    $grow(4);

    expect($queries())->toBe($small)->and($small)->toBeLessThanOrEqual(25);
});

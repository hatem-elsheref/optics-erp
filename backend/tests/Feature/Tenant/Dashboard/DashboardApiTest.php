<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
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
    ['users.manage', ['staff']],
    ['branches.manage', ['branches']],
    ['branches.all', ['branches']],
    ['audit.view', ['activity']],
]);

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

    expect($queries)->toHaveCount(3)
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

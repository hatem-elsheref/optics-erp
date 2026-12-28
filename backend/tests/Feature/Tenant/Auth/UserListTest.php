<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;

beforeEach(function () {
    $this->mine = Branch::factory()->create(['code' => 'MINE', 'name' => 'المعادي']);
    $this->other = Branch::factory()->create(['code' => 'OTHER', 'name' => 'Zamalek']);
});

/**
 * @param  list<Branch>  $branches
 * @param  array<string, mixed>  $attributes
 * @param  list<string>  $permissions
 */
function staffer(string $name, array $branches = [], array $attributes = [], array $permissions = []): User
{
    $user = User::factory()->create($attributes + [
        'name' => $name,
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
    ]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/** @return list<string> */
function staffNames(string $query): array
{
    return test()->getJson(test()->tenantUrl('/api/users?'.$query))->assertOk()->json('data.*.name');
}

/** Reads every page, and answers the names in the order given. */
function walk(string $url): array
{
    $names = [];
    $number = 1;

    do {
        $page = test()->getJson(test()->tenantUrl($url.'&page='.$number))->assertOk();
        array_push($names, ...$page->json('data.*.name'));
    } while ($number++ < $page->json('meta.last_page'));

    return $names;
}

/** @return list<list<string>> the rows of a downloaded CSV, its BOM checked and removed */
function csvRows(string $url): array
{
    $response = test()->get(test()->tenantUrl($url))->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    expect($response->headers->get('Content-Disposition'))->toStartWith('attachment; filename=');
    $content = $response->streamedContent();
    expect($content)->toStartWith("\xEF\xBB\xBF");
    $lines = explode("\n", rtrim(substr($content, 3), "\n"));

    return array_map(fn (string $line): array => str_getcsv($line, escape: ''), $lines);
}

it('filters staff by role, assigned branch and status', function () {
    $this->actingAs(staffer('Admin', [], [], ['users.manage', 'branches.all']), 'sanctum');
    $a = staffer('Amal', [$this->mine]);
    staffer('Bassem', [$this->mine, $this->other], ['is_active' => false]);
    staffer('Caro', [$this->other]);

    expect(staffNames('role_id='.$a->role_id))->toBe(['Amal'])
        ->and(staffNames('branch_id='.$this->mine->id))->toBe(['Amal', 'Bassem'])
        ->and(staffNames('branch_id='.$this->other->id.'&status=active'))->toBe(['Caro'])
        ->and(staffNames('status=inactive'))->toBe(['Bassem'])
        ->and(staffNames('status=active'))->toBe(['Admin', 'Amal', 'Caro']);
});

it('finds staff by q in name, username and either form of the phone', function (string $term) {
    $this->actingAs(staffer('Admin', [], ['phone' => null, 'username' => 'boss'], ['users.manage', 'branches.all']), 'sanctum');
    staffer('Zed Amal', [$this->mine], ['phone' => '+201012345678', 'username' => 'First.User']);
    staffer('Bassem', [$this->mine], ['phone' => '+201198765432', 'username' => 'bassem']);

    expect(staffNames('q='.urlencode($term)))->toBe(['Zed Amal']);
})->with(['zed a', 'ZED', 'first.user', '01012345678', '0101234', '010 1234-5678', '+201012345678', '+20 101 234', '201012']);

it('sorts staff and pages stably through ties and never signed in', function (string $sort, array $expected) {
    $mine = ['created_at' => '2026-01-09 00:00:00', 'last_login_at' => '2026-12-09 00:00:00'];
    $this->actingAs(staffer('Viewer', [], $mine, ['users.manage', 'branches.all']), 'sanctum');
    // Ids ascend in creation order, which decides every tie.
    $people = [['B', '2026-01-02', '2026-12-02'], ['A', '2026-01-02', null], ['C', '2026-01-01', '2026-12-02'], ['A', '2026-01-03', null]];

    foreach ($people as $i => $row) {
        staffer($row[0], [], [
            'id' => '01hzzzzzzzzzzzzzzzzzzzzzz'.$i,
            'created_at' => $row[1].' 00:00:00',
            'last_login_at' => $row[2] === null ? null : $row[2].' 00:00:00',
        ]);
    }

    expect(walk('/api/users?per_page=10&sort='.$sort))->toBe($expected);
})->with([
    'name' => ['name', ['A', 'A', 'B', 'C', 'Viewer']],
    'name desc' => ['-name', ['Viewer', 'C', 'B', 'A', 'A']],
    'created' => ['created_at', ['C', 'B', 'A', 'A', 'Viewer']],
    'created desc' => ['-created_at', ['Viewer', 'A', 'A', 'B', 'C']],
    'sign-in' => ['last_login_at', ['A', 'A', 'B', 'C', 'Viewer']],
    'sign-in desc' => ['-last_login_at', ['Viewer', 'C', 'B', 'A', 'A']],
]);

it('refuses parameters it does not know', function (string $query, string $field, string $code) {
    $this->actingAs(staffer('Admin', [], [], ['users.manage', 'branches.all']), 'sanctum');

    foreach (['/api/users', '/api/users/export'] as $path) {
        $this->getJson($this->tenantUrl("{$path}?{$query}"))->assertStatus(422)->assertJsonPath("errors.{$field}.0.code", $code);
    }
})->with([
    ['sort=password', 'sort', 'in'],
    ['status=deleted', 'status', 'in'],
    ['role_id=1', 'role_id', 'ulid'],
    ['branch_id=x', 'branch_id', 'ulid'],
    ['q[]=a', 'q', 'string'],
]);

it('keeps every tied row once across pages', function (string $sort) {
    $this->actingAs(staffer('Same', [], [], ['users.manage', 'branches.all']), 'sanctum');
    $at = ['created_at' => '2026-01-01 00:00:00'];
    foreach (range(1, 24) as $i) {
        staffer('Same', [], $at);
    }
    $ids = [];

    foreach ([1, 2, 3] as $number) {
        array_push($ids, ...$this->getJson($this->tenantUrl("/api/users?per_page=10&sort={$sort}&page={$number}"))->json('data.*.id'));
    }

    expect($ids)->toHaveCount(25)->and(array_unique($ids))->toHaveCount(25);
})->with(['name', '-name', 'created_at', '-created_at', 'last_login_at', '-last_login_at']);

it('refuses a page or page size it does not allow', function (string $query, string $field, string $code) {
    $this->actingAs(staffer('Admin', [], [], ['users.manage', 'roles.manage', 'audit.view', 'branches.all']), 'sanctum');

    foreach (['/api/users', '/api/branches', '/api/roles', '/api/audit-events'] as $path) {
        $this->getJson($this->tenantUrl("{$path}?{$query}"))->assertStatus(422)->assertJsonPath("errors.{$field}.0.code", $code);
    }
})->with([
    ['per_page=1', 'per_page', 'in'],
    ['per_page=20', 'per_page', 'in'],
    ['per_page=101', 'per_page', 'in'],
    ['per_page=all', 'per_page', 'integer'],
    ['page=0', 'page', 'min'],
    ['page=-1', 'page', 'min'],
    ['page=two', 'page', 'integer'],
    ['page=99999999999999999', 'page', 'max'],
]);

it('takes every allowed page size on every list, fifteen by default', function () {
    $this->actingAs(staffer('Admin', [], [], ['users.manage', 'roles.manage', 'audit.view', 'branches.all']), 'sanctum');

    foreach (['/api/users', '/api/branches', '/api/roles', '/api/audit-events'] as $path) {
        $this->getJson($this->tenantUrl($path))->assertOk()->assertJsonPath('meta.per_page', 15)->assertJsonPath('meta.current_page', 1);

        foreach ([10, 15, 25, 50, 100] as $size) {
            $this->getJson($this->tenantUrl("{$path}?per_page={$size}"))->assertOk()->assertJsonPath('meta.per_page', $size);
        }
    }
});

it('keeps a bounded admin within reach whatever is asked, in the list and the export', function () {
    $admin = staffer('Admin', [$this->mine], ['locale' => 'en', 'phone' => null, 'username' => 'admin'], ['users.manage']);
    staffer('Inside', [$this->mine], ['phone' => '+201000000001', 'username' => 'inside']);
    $outside = staffer('Outside', [$this->other], ['phone' => '+201000000002', 'username' => 'outside']);
    staffer('Both', [$this->mine, $this->other], ['phone' => '+201000000003', 'username' => 'both']);
    $this->actingAs($admin, 'sanctum');

    expect(staffNames('q=01000000002'))->toBe([])
        ->and(staffNames('q=outside'))->toBe([])
        ->and(staffNames('branch_id='.$this->other->id))->toBe([])
        ->and(staffNames('role_id='.$outside->role_id))->toBe([])
        ->and(staffNames('sort=-last_login_at'))->toEqualCanonicalizing(['Admin', 'Inside'])
        // The total counts only those within reach, on a page past the end too.
        ->and(test()->getJson(test()->tenantUrl('/api/users?page=2'))->json('meta'))
        ->toBe(['current_page' => 2, 'per_page' => 15, 'total' => 2, 'last_page' => 1, 'from' => null, 'to' => null])
        ->and(array_column(array_slice(csvRows('/api/users/export'), 1), 0))->toBe(['Admin', 'Inside'])
        ->and(csvRows('/api/users/export?q=01000000002'))->toHaveCount(1)
        ->and(csvRows('/api/users/export?branch_id='.$this->other->id))->toHaveCount(1);
});

it('exports the filtered staff in the reader\'s language', function (string $locale, array $headers, string $status, string $separator) {
    $this->actingAs(staffer('Admin', [], ['locale' => $locale], ['users.manage', 'branches.all']), 'sanctum');
    $role = Role::factory()->create(['name' => 'كاشير', 'permissions' => []]);
    staffer('=Nour, "N"', [$this->other, $this->mine], [
        'username' => 'nour', 'phone' => '+201012345678', 'role_id' => $role->id, 'is_active' => false,
        'last_login_at' => '2026-12-20 10:00:00', 'created_at' => '2026-12-01 10:00:00',
    ]);

    expect(csvRows('/api/users/export?status=inactive&sort=-name&per_page=10&page=3'))->toBe([
        $headers,
        [
            "\t=Nour, \"N\"", 'nour', "\t+201012345678", 'كاشير', 'المعادي'.$separator.'Zamalek', $status,
            '2026-12-20 12:00:00', '2026-12-01 12:00:00',
        ],
    ]);
})->with([
    'ar' => ['ar', ['الاسم', 'اسم المستخدم', 'رقم الهاتف', 'الدور', 'الفروع', 'الحالة', 'آخر دخول', 'تاريخ الإنشاء'], 'موقوف', '، '],
    'en' => ['en', ['Name', 'Username', 'Phone', 'Role', 'Branches', 'Status', 'Last sign-in', 'Created'], 'Inactive', ', '],
]);

it('exports a seeded starter role in the reader\'s language, a renamed one as stored', function (string $locale, string $cashier) {
    $this->actingAs(staffer('Admin', [], ['locale' => $locale], ['users.manage', 'branches.all']), 'sanctum');
    // The shop's starter roles: one as seeded, one renamed.
    $seeded = Role::query()->where('slug', 'cashier')->sole();
    $renamed = tap(Role::query()->where('slug', 'optometrist')->sole())->update(['name' => 'فحص النظر']);
    staffer('Bassem', [], ['role_id' => $seeded->id]);
    staffer('Carmen', [], ['role_id' => $renamed->id]);

    $rows = array_slice(csvRows('/api/users/export?sort=name&q=a'), 1);

    expect(array_column($rows, 3, 0))->toMatchArray(['Bassem' => $cashier, 'Carmen' => 'فحص النظر']);
})->with([
    'ar' => ['ar', 'كاشير'],
    'en' => ['en', 'Cashier'],
]);

it('takes users.manage to export, and a session', function () {
    $this->getJson($this->tenantUrl('/api/users/export'))->assertUnauthorized();

    $this->actingAs(staffer('Nobody', [], [], ['audit.view', 'branches.all']), 'sanctum')
        ->getJson($this->tenantUrl('/api/users/export'))->assertForbidden()->assertJsonPath('errors.auth.0.code', 'forbidden');
});

it('searches roles by name', function () {
    $this->actingAs(staffer('Admin', [], [], ['roles.manage']), 'sanctum');
    Role::factory()->create(['name' => 'Qqq Optician', 'permissions' => []]);
    Role::factory()->create(['name' => 'Qqq 100%', 'permissions' => []]);
    $find = fn (string $q) => $this->getJson($this->tenantUrl('/api/roles?q='.urlencode($q)))->assertOk()->json('data.*.name');

    expect($find('qqq'))->toBe(['Qqq 100%', 'Qqq Optician'])
        ->and($find('optic'))->toBe(['Qqq Optician'])
        ->and($find('0%'))->toBe(['Qqq 100%']);

    $this->getJson($this->tenantUrl('/api/roles?q=qqq&per_page=10'))->assertOk()->assertJsonPath('meta.total', 2);
    $this->getJson($this->tenantUrl('/api/roles?q[]=a'))->assertStatus(422)->assertJsonPath('errors.q.0.code', 'string');
});

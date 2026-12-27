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

/** Follows next_cursor to the end one row at a time, then prev_cursor back, and answers both walks. */
function walk(string $url): array
{
    $forward = $backward = [];
    $cursor = '';

    do {
        $page = test()->getJson(test()->tenantUrl($url.$cursor))->assertOk();
        array_push($forward, ...$page->json('data.*.name'));
        $next = $page->json('meta.next_cursor');
        $cursor = '&cursor='.$next;
    } while ($next !== null && count($forward) < 20);

    while (($previous = $page->json('meta.prev_cursor')) !== null && count($backward) < 20) {
        $page = test()->getJson(test()->tenantUrl($url.'&cursor='.$previous))->assertOk();
        array_unshift($backward, ...$page->json('data.*.name'));
    }

    return [$forward, $backward];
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

it('sorts staff and keeps the cursor stable through ties and never signed in', function (string $sort, array $expected) {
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

    [$forward, $backward] = walk('/api/users?per_page=1&sort='.$sort);

    expect($forward)->toBe($expected)
        ->and($backward)->toBe(array_slice($expected, 0, -1));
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

it('refuses a cursor from another sort or with a mangled date', function () {
    $this->actingAs(staffer('Admin', [], [], ['users.manage', 'branches.all']), 'sanctum');
    $cursor = base64_encode(json_encode(['last_login_sort' => 'nonsense', 'id' => 'x', '_pointsToNextItems' => true]));

    foreach (['last_login_at', 'name'] as $sort) {
        $this->getJson($this->tenantUrl("/api/users?sort={$sort}&cursor={$cursor}"))
            ->assertStatus(422)->assertJsonPath('errors.cursor.0.code', 'invalid');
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

    expect(csvRows('/api/users/export?status=inactive&sort=-name&per_page=1'))->toBe([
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

    $first = $this->getJson($this->tenantUrl('/api/roles?q=qqq&per_page=1'))->assertOk();
    $this->getJson($this->tenantUrl('/api/roles?q=qqq&per_page=1&cursor='.$first->json('meta.next_cursor')))
        ->assertOk()->assertJsonPath('data.*.name', ['Qqq Optician']);
    $this->getJson($this->tenantUrl('/api/roles?q[]=a'))->assertStatus(422)->assertJsonPath('errors.q.0.code', 'string');
});

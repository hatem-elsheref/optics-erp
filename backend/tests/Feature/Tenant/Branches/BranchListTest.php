<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;

beforeEach(function () {
    // Ids ascend in this order, which decides the tie between the two made on the same day.
    $rows = [['B2', 'Zamalek', '2026-01-02', true], ['A1', 'Maadi', '2026-01-02', false], ['C3', 'المعادي', '2026-01-01', true]];
    $this->branches = array_map(fn (int $i, array $row): Branch => Branch::factory()->create([
        'id' => '01hzzzzzzzzzzzzzzzzzzzzzz'.$i,
        'code' => $row[0], 'name' => $row[1], 'created_at' => $row[2].' 00:00:00', 'is_active' => $row[3],
    ]), array_keys($rows), $rows);

    $this->everywhere = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['branches.all']])->id]);
});

/** @return list<string> */
function branchCodes(string $query = ''): array
{
    return test()->getJson(test()->tenantUrl('/api/branches?'.$query))->assertOk()->json('data.*.code');
}

it('searches by name or code and filters by status', function () {
    $this->actingAs($this->everywhere, 'sanctum');

    expect(branchCodes())->toBe(['A1', 'B2', 'C3'])
        ->and(branchCodes('q=maa'))->toBe(['A1'])
        ->and(branchCodes('q=b2'))->toBe(['B2'])
        ->and(branchCodes('q='.urlencode('معادي')))->toBe(['C3'])
        ->and(branchCodes('q=%25'))->toBe([])
        ->and(branchCodes('status=active'))->toBe(['B2', 'C3'])
        ->and(branchCodes('status=inactive'))->toBe(['A1']);
});

it('sorts, and pages stably through ties', function (string $sort, array $expected) {
    // Enough more rows, all made on one day, that the list runs onto a second page.
    foreach (range(1, 9) as $i) {
        Branch::factory()->create(['code' => 'F'.$i, 'name' => 'F'.$i, 'created_at' => '2026-02-01 00:00:00']);
    }
    $this->actingAs($this->everywhere, 'sanctum');

    $first = branchCodes("per_page=10&sort={$sort}");
    $second = branchCodes("per_page=10&sort={$sort}&page=2");
    $all = [...$first, ...$second];

    expect($second)->toHaveCount(2)
        ->and(array_unique($all))->toHaveCount(12)
        ->and(array_values(array_intersect($all, $expected)))->toBe($expected);
})->with([
    ['code', ['A1', 'B2', 'C3']],
    ['-code', ['C3', 'B2', 'A1']],
    ['name', ['A1', 'B2', 'C3']],
    ['-name', ['C3', 'B2', 'A1']],
    ['created_at', ['C3', 'B2', 'A1']],
    ['-created_at', ['A1', 'B2', 'C3']],
]);

it('refuses unknown values', function (string $query, string $field) {
    $this->actingAs($this->everywhere, 'sanctum')->getJson($this->tenantUrl("/api/branches?{$query}"))
        ->assertStatus(422)->assertJsonPath("errors.{$field}.0.code", 'in');
})->with([['sort=address', 'sort'], ['status=closed', 'status']]);

it('never widens a branch person\'s reach', function () {
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['branches.manage']])->id]);
    $user->branches()->attach([$this->branches[0]->id, $this->branches[1]->id]);
    $this->actingAs($user, 'sanctum');

    expect(branchCodes('q=a'))->toBe(['B2'])
        ->and(branchCodes('status=inactive'))->toBe([])
        ->and(branchCodes('q=C3&sort=-name'))->toBe([]);
});

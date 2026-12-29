<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;

// The tenant record is central, so the wrapping tenant transaction does not roll these changes back.
beforeEach(function () {
    $this->originalMax = Tenant::findOrFail('test')->max_branches;
    setMaxBranches(10);

    $this->mine = Branch::factory()->create(['code' => 'MINE']);
    $this->other = Branch::factory()->create(['code' => 'OTHER']);
});

afterEach(function () {
    setMaxBranches($this->originalMax);
});

function setMaxBranches(int $max): void
{
    Tenant::findOrFail('test')->update(['max_branches' => $max]);
    TenantProfile::forget('test');
}

/**
 * @param  list<string>  $permissions
 * @param  list<Branch>  $branches
 */
function staff(array $permissions = [], array $branches = []): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

it('lists only branches the user may reach', function () {
    $closed = Branch::factory()->inactive()->create(['code' => 'CLOSED']);
    $url = $this->tenantUrl('/api/branches');

    $this->actingAs(staff([], [$this->mine, $closed]), 'sanctum')->getJson($url)
        ->assertOk()
        ->assertExactJson([
            'data' => [[
                'id' => $this->mine->id,
                'code' => 'MINE',
                'name' => $this->mine->name,
                'phone' => null,
                'address' => null,
                'is_active' => true,
                'kind' => 'shop',
            ]],
            'meta' => ['current_page' => 1, 'per_page' => 15, 'total' => 1, 'last_page' => 1, 'from' => 1, 'to' => 1],
        ]);

    $this->actingAs(staff(['branches.all']), 'sanctum')->getJson($url)
        ->assertOk()
        ->assertJsonPath('data.*.code', ['CLOSED', 'MINE', 'OTHER']);
});

it('counts only the branches the reader reaches, on every page', function () {
    Branch::factory()->count(12)->create();
    $reached = Branch::factory()->count(10)->create();
    $this->actingAs(staff([], [$this->mine, ...$reached]), 'sanctum');

    $this->getJson($this->tenantUrl('/api/branches?per_page=10&page=2'))->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('meta', ['current_page' => 2, 'per_page' => 10, 'total' => 11, 'last_page' => 2, 'from' => 11, 'to' => 11]);
    $this->getJson($this->tenantUrl('/api/branches?per_page=10&page=3'))->assertOk()
        ->assertJsonPath('data', [])
        ->assertJsonPath('meta', ['current_page' => 3, 'per_page' => 10, 'total' => 11, 'last_page' => 2, 'from' => null, 'to' => null]);
});

it('shows a reachable branch only', function () {
    $this->actingAs(staff([], [$this->mine]), 'sanctum');

    $this->getJson($this->tenantUrl("/api/branches/{$this->mine->id}"))->assertOk()->assertJsonPath('data.code', 'MINE');
    $this->getJson($this->tenantUrl("/api/branches/{$this->other->id}"))
        ->assertForbidden()
        ->assertJsonPath('errors.auth.0.code', 'forbidden');
    $this->getJson($this->tenantUrl('/api/branches/01ARZ3NDEKTSV4RRFFQ69G5FAV'))->assertNotFound();
});

it('creates a branch only with both branches.manage and branches.all', function () {
    $data = ['code' => 'maadi', 'name' => 'Maadi', 'phone' => '0223456789', 'address' => '9 Road 9'];

    $this->actingAs(staff(['branches.manage'], [$this->mine]), 'sanctum')
        ->postJson($this->tenantUrl('/api/branches'), $data)
        ->assertForbidden();
    $this->actingAs(staff(['branches.all']), 'sanctum')
        ->postJson($this->tenantUrl('/api/branches'), $data)
        ->assertForbidden();

    $response = $this->actingAs(staff(['branches.manage', 'branches.all']), 'sanctum')
        ->postJson($this->tenantUrl('/api/branches'), $data)
        ->assertCreated()
        ->assertJsonPath('data.code', 'MAADI')
        ->assertJsonPath('data.phone', '0223456789')
        ->assertJsonPath('data.is_active', true);

    $event = AuditEvent::query()->where('event', 'branch.created')->sole();
    expect($event->subject_id)->toBe($response->json('data.id'))
        ->and($event->branch_id)->toBe($response->json('data.id'))
        ->and($event->subject_label)->toBe('Maadi')
        ->and($event->data)->toEqual([
            'code' => 'MAADI', 'name' => 'Maadi', 'phone' => '0223456789', 'address' => '9 Road 9', 'kind' => 'shop',
        ]);
});

it('validates branch input', function (array $data, string $field, string $code) {
    $this->actingAs(staff(['branches.manage', 'branches.all']), 'sanctum')
        ->postJson($this->tenantUrl('/api/branches'), $data + ['code' => 'NEW', 'name' => 'New'])
        ->assertStatus(422)
        ->assertJsonPath("errors.{$field}.0.code", $code);
})->with([
    'missing code' => [['code' => ''], 'code', 'required'],
    'taken code, any case' => [['code' => 'mine'], 'code', 'unique'],
    'long code' => [['code' => str_repeat('A', 17)], 'code', 'max'],
    'spaces in code' => [['code' => 'A B'], 'code', 'alpha_dash'],
    'missing name' => [['name' => ''], 'name', 'required'],
    'unknown kind' => [['kind' => 'kiosk'], 'kind', 'in'],
    'empty kind' => [['kind' => ''], 'kind', 'required'],
]);

it('creates a warehouse, and changes a branch\'s kind with it in the trail', function () {
    $this->actingAs(staff(['branches.manage', 'branches.all']), 'sanctum');

    $id = $this->postJson($this->tenantUrl('/api/branches'), ['code' => 'STORE', 'name' => 'Store', 'kind' => 'warehouse'])
        ->assertCreated()->assertJsonPath('data.kind', 'warehouse')->json('data.id');

    expect(Branch::query()->findOrFail($id)->isWarehouse())->toBeTrue()
        ->and($this->mine->fresh()->isWarehouse())->toBeFalse()
        ->and(AuditEvent::query()->where('event', 'branch.created')->sole()->data['kind'])->toBe('warehouse');

    // A body without the kind keeps it.
    $this->putJson($this->tenantUrl("/api/branches/{$id}"), ['code' => 'STORE', 'name' => 'Main store'])
        ->assertOk()->assertJsonPath('data.kind', 'warehouse');
    $this->putJson($this->tenantUrl("/api/branches/{$id}"), ['code' => 'STORE', 'name' => 'Main store', 'kind' => 'shop'])
        ->assertOk()->assertJsonPath('data.kind', 'shop');

    $last = AuditEvent::query()->where('event', 'branch.updated')->orderByDesc('id')->first();
    expect($last->data)->toEqual(['before' => ['kind' => 'warehouse'], 'after' => ['kind' => 'shop']]);
});

it('stops at max_branches with limit_branches', function () {
    // Two active branches; an inactive one does not count.
    $closed = Branch::factory()->inactive()->create();
    setMaxBranches(2);
    $this->actingAs(staff(['branches.all', 'branches.manage']), 'sanctum');

    $this->postJson($this->tenantUrl('/api/branches'), ['code' => 'NEW', 'name' => 'New'])
        ->assertStatus(422)
        ->assertJsonPath('errors.branch.0.code', 'limit_branches')
        ->assertJsonPath('errors.branch.0.params.max', 2);
    $this->postJson($this->tenantUrl("/api/branches/{$closed->id}/activate"))
        ->assertStatus(422)
        ->assertJsonPath('errors.branch.0.code', 'limit_branches');

    expect(Branch::query()->count())->toBe(3)
        ->and($closed->fresh()->is_active)->toBeFalse();

    // Activating what is already active changes nothing, even at the limit.
    $this->postJson($this->tenantUrl("/api/branches/{$this->mine->id}/activate"))->assertOk();

    setMaxBranches(3);
    $this->postJson($this->tenantUrl("/api/branches/{$closed->id}/activate"))->assertOk()->assertJsonPath('data.is_active', true);

    expect(AuditEvent::query()->pluck('event')->all())->toBe(['branch.activated']);
});

it('updates a reachable branch with branches.manage and refuses another branch', function () {
    $data = ['code' => 'MINE', 'name' => 'Renamed', 'phone' => '0100'];

    $this->actingAs(staff([], [$this->mine]), 'sanctum')
        ->putJson($this->tenantUrl("/api/branches/{$this->mine->id}"), $data)
        ->assertForbidden();

    $this->actingAs(staff(['branches.manage'], [$this->mine]), 'sanctum');

    $this->putJson($this->tenantUrl("/api/branches/{$this->other->id}"), ['code' => 'OTHER', 'name' => 'Hijacked'])->assertForbidden();
    $this->postJson($this->tenantUrl("/api/branches/{$this->other->id}/deactivate"))->assertForbidden();
    $this->postJson($this->tenantUrl("/api/branches/{$this->other->id}/activate"))->assertForbidden();

    $original = $this->mine->name;
    $this->putJson($this->tenantUrl("/api/branches/{$this->mine->id}"), $data)->assertOk()->assertJsonPath('data.name', 'Renamed');
    // Saving the same again records nothing.
    $this->putJson($this->tenantUrl("/api/branches/{$this->mine->id}"), $data)->assertOk();

    $event = AuditEvent::query()->where('event', 'branch.updated')->sole();
    expect($event->branch_id)->toBe($this->mine->id)
        ->and($event->data)->toEqual([
            'before' => ['name' => $original, 'phone' => null],
            'after' => ['name' => 'Renamed', 'phone' => '0100'],
        ])
        ->and($this->other->fresh()->name)->not->toBe('Hijacked')
        ->and($this->other->fresh()->is_active)->toBeTrue();
});

it('does not let a user without branches.all reopen a closed branch of theirs', function () {
    $closed = Branch::factory()->inactive()->create();

    $this->actingAs(staff(['branches.manage'], [$this->mine, $closed]), 'sanctum')
        ->postJson($this->tenantUrl("/api/branches/{$closed->id}/activate"))
        ->assertForbidden()
        ->assertJsonPath('errors.auth.0.code', 'forbidden');

    expect($closed->fresh()->is_active)->toBeFalse();
});

it('locks the code once a document number was issued', function () {
    $this->actingAs(staff(['branches.manage'], [$this->mine]), 'sanctum');
    $url = $this->tenantUrl("/api/branches/{$this->mine->id}");

    $this->putJson($url, ['code' => 'EARLY', 'name' => 'Mine'])->assertOk()->assertJsonPath('data.code', 'EARLY');

    DB::table('document_sequences')->insert(['branch_id' => $this->mine->id, 'type' => 'invoice', 'year' => 2026, 'next_number' => 2]);

    $this->putJson($url, ['code' => 'LATE', 'name' => 'Changed'])
        ->assertStatus(422)
        ->assertJsonPath('errors.code.0.code', 'code_locked');

    expect($this->mine->fresh()->only(['code', 'name']))->toBe(['code' => 'EARLY', 'name' => 'Mine']);

    // The same code in another case is not a change.
    $this->putJson($url, ['code' => 'early', 'name' => 'Changed'])->assertOk()->assertJsonPath('data.name', 'Changed');
});

it('deactivates and audits with the branch as subject', function () {
    $actor = staff(['branches.all', 'branches.manage']);
    $this->actingAs($actor, 'sanctum');
    $url = $this->tenantUrl("/api/branches/{$this->other->id}/deactivate");

    $this->postJson($url)->assertOk()->assertJsonPath('data.is_active', false);
    $this->postJson($url)->assertOk();

    $event = AuditEvent::query()->where('event', 'branch.deactivated')->sole();
    expect($event->subject_type)->toBe('branch')
        ->and($event->subject_id)->toBe($this->other->id)
        ->and($event->branch_id)->toBe($this->other->id)
        ->and($event->subject_label)->toBe($this->other->name)
        ->and($event->actor_id)->toBe($actor->id)
        ->and($this->other->fresh()->is_active)->toBeFalse();
});

it('requires a session', function () {
    $this->getJson($this->tenantUrl('/api/branches'))->assertUnauthorized()->assertJsonPath('errors.auth.0.code', 'unauthenticated');
});

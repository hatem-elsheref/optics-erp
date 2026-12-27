<?php

declare(strict_types=1);

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Database\Seeders\TenantSeeder;
use Illuminate\Support\Facades\DB;

it('returns immutable timestamps on users and roles', function () {
    $user = User::factory()->create(['last_login_at' => now()])->refresh();

    foreach ([$user->created_at, $user->updated_at, $user->last_login_at, $user->role->created_at, $user->role->updated_at] as $at) {
        expect($at)->toBeInstanceOf(CarbonImmutable::class);
    }
});

it('seeds the starter roles once, keeping later edits', function () {
    // The test tenant was seeded when it was created.
    expect(Role::query()->count())->toBe(5);

    Role::query()->where('slug', 'cashier')->firstOrFail()->update(['name' => 'Till', 'permissions' => ['audit.view']]);
    $this->seed(TenantSeeder::class);

    expect(Role::query()->count())->toBe(5)
        ->and(Role::query()->where('slug', 'cashier')->firstOrFail()->only(['name', 'permissions']))
        ->toBe(['name' => 'Till', 'permissions' => ['audit.view']]);
});

it('gives the owner every branch including new ones', function () {
    $first = Branch::factory()->create();
    $owner = User::factory()->owner()->create();

    expect($owner->isOwner())->toBeTrue()
        ->and($owner->seesAllBranches())->toBeTrue()
        ->and($owner->permissions())->toBe(Permissions::all())
        ->and($owner->allowedBranchIds())->toBe([$first->id]);

    $new = Branch::factory()->create();
    $closed = Branch::factory()->inactive()->create();

    expect($owner->allowedBranchIds())->toEqualCanonicalizing([$first->id, $new->id])
        ->and($owner->canReachBranch($new->id))->toBeTrue()
        ->and($owner->canReachBranch($closed->id))->toBeFalse();
});

it('limits a normal user to their active branches', function () {
    [$own, $closed, $other] = Branch::factory()->count(3)->create()->all();
    $user = User::factory()->create();
    $user->branches()->attach([$own->id, $closed->id]);
    $closed->update(['is_active' => false]);

    expect($user->isOwner())->toBeFalse()
        ->and($user->seesAllBranches())->toBeFalse()
        ->and($user->allowedBranchIds())->toBe([$own->id])
        ->and($user->canReachBranch($own->id))->toBeTrue()
        ->and($user->canReachBranch($closed->id))->toBeFalse()
        ->and($user->canReachBranch($other->id))->toBeFalse();
});

it('applies grant and deny on top of the role', function () {
    $role = Role::factory()->create(['permissions' => ['users.manage', 'audit.view']]);
    $user = User::factory()->for($role)->create([
        'permissions_grant' => ['branches.all'],
        'permissions_deny' => ['audit.view'],
    ])->refresh();

    expect($user->permissions())->toBe(['branches.all', 'users.manage'])
        ->and($user->hasPermission('users.manage'))->toBeTrue()
        ->and($user->hasPermission('audit.view'))->toBeFalse()
        ->and($user->seesAllBranches())->toBeTrue()
        ->and($role->grants('audit.view'))->toBeTrue()
        ->and($role->grants('branches.all'))->toBeFalse();
});

it('has the column defaults the database promises', function () {
    DB::table('users')->insert([
        'id' => $id = strtolower((string) str()->ulid()),
        'name' => 'Raw',
        'username' => 'raw',
        'password' => 'x',
        'role_id' => Role::query()->where('slug', 'cashier')->value('id'),
    ]);

    $user = User::query()->findOrFail($id);

    expect($user->only(['permissions_grant', 'permissions_deny', 'is_active', 'locale']))
        ->toBe(['permissions_grant' => [], 'permissions_deny' => [], 'is_active' => true, 'locale' => 'ar'])
        ->and((new User)->only(['permissions_grant', 'permissions_deny', 'is_active', 'locale']))
        ->toBe(['permissions_grant' => [], 'permissions_deny' => [], 'is_active' => true, 'locale' => 'ar']);
});

it('works out permissions once, until the user changes', function () {
    $user = User::factory()->create();
    expect($user->permissions())->toBe([]);

    DB::enableQueryLog();
    $user->permissions();
    expect(DB::getQueryLog())->toBe([]);
    DB::disableQueryLog();

    $user->update(['role_id' => Role::factory()->create(['permissions' => ['audit.view']])->id]);
    expect($user->permissions())->toBe(['audit.view']);

    $user->update(['permissions_grant' => ['users.manage']]);
    expect($user->permissions())->toBe(['users.manage', 'audit.view']);

    $user->update(['permissions_deny' => ['audit.view']]);
    expect($user->permissions())->toBe(['users.manage']);

    // Changes made elsewhere are picked up on refresh.
    $user->role->update(['permissions' => ['settings.manage']]);
    expect($user->permissions())->toBe(['users.manage'])
        ->and($user->refreshPermissions()->permissions())->toBe(['users.manage', 'settings.manage']);

    User::query()->findOrFail($user->id)->update(['permissions_grant' => []]);
    expect($user->refresh()->permissions())->toBe(['settings.manage']);
});

it('knows an owner by the system role, as the guards do', function () {
    $system = User::factory()->create(['role_id' => Role::factory()->create(['is_system' => true])->id]);

    expect($system->isOwner())->toBeTrue();
});

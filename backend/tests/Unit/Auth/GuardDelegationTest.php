<?php

declare(strict_types=1);

use App\Modules\Auth\Actions\GuardDelegation;
use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Http\ApiError;
use Illuminate\Database\Eloquent\Collection;

/**
 * A person held in memory: the guard needs no database.
 *
 * @param  list<string>  $permissions
 * @param  list<string>  $branchIds
 */
function person(array $permissions, array $branchIds = []): User
{
    $user = new User;
    $user->setRelation('role', new Role(['permissions' => $permissions]));
    $user->setRelation('branches', new Collection(array_map(
        static fn (string $id): Branch => (new Branch)->forceFill(['id' => $id]),
        $branchIds,
    )));

    return $user;
}

/** @return array{field: string, code: string, params: array<string, mixed>, status: int}|null null when allowed */
function refusal(Closure $check): ?array
{
    try {
        $check(new GuardDelegation);
    } catch (ApiError $e) {
        return ['field' => $e->field, 'code' => $e->errorCode, 'params' => $e->params, 'status' => $e->status];
    }

    return null;
}

function beyondOwn(string $field, string $param, array $offending): array
{
    return ['field' => $field, 'code' => 'beyond_own', 'params' => [$param => $offending], 'status' => 422];
}

it('lets a person hand out only permissions they hold', function () {
    $actor = person(['users.manage', 'audit.view']);

    expect(refusal(fn ($guard) => $guard->permissions($actor, ['audit.view', 'users.manage'], 'permissions')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->permissions($actor, [], 'permissions')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->permissions($actor, ['audit.view', 'settings.manage', 'branches.all'], 'permissions')))
        ->toBe(beyondOwn('permissions', 'permissions', ['settings.manage', 'branches.all']));
});

it('reads * as every permission', function () {
    expect(refusal(fn ($guard) => $guard->permissions(person([Permissions::ALL]), [Permissions::ALL], 'permissions')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->permissions(person(Permissions::all()), [Permissions::ALL], 'permissions')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->permissions(person(array_slice(Permissions::all(), 1)), [Permissions::ALL], 'permissions')))
        ->toBe(beyondOwn('permissions', 'permissions', ['branches.manage']));
});

it('judges by effective permissions, after grants and denies', function () {
    $actor = person(['audit.view']);
    $actor->permissions_grant = ['users.manage'];
    $actor->permissions_deny = ['audit.view'];

    expect(refusal(fn ($guard) => $guard->permissions($actor, ['users.manage'], 'permissions')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->permissions($actor, ['audit.view'], 'permissions')))->not->toBeNull();
});

it('lets a person hand out only their own branches', function () {
    $actor = person([], ['a', 'b']);

    expect(refusal(fn ($guard) => $guard->branches($actor, ['b', 'a'], 'branches')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->branches($actor, [], 'branches')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->branches($actor, ['a', 'c'], 'branches')))
        ->toBe(beyondOwn('branches', 'branches', ['c']))
        ->and(refusal(fn ($guard) => $guard->branches(person(['branches.all']), ['a', 'c'], 'branches')))->toBeNull();
});

it('lets a person act on someone who reaches no further than they do', function () {
    $actor = person(['users.manage', 'audit.view'], ['a', 'b']);

    $refused = ['field' => 'user', 'code' => 'beyond_own', 'params' => [], 'status' => 422];

    expect(refusal(fn ($guard) => $guard->reach($actor, person(['audit.view'], ['a']), 'user')))->toBeNull()
        // Nothing about the other person is given away.
        ->and(refusal(fn ($guard) => $guard->reach($actor, person(['settings.manage'], ['a']), 'user')))->toBe($refused)
        ->and(refusal(fn ($guard) => $guard->reach($actor, person(['audit.view'], ['a', 'c']), 'user')))->toBe($refused)
        // Someone with every branch is out of reach of someone without.
        ->and(refusal(fn ($guard) => $guard->reach($actor, person(['branches.all']), 'user')))->toBe($refused)
        // So is someone with no branch at all.
        ->and(refusal(fn ($guard) => $guard->reach($actor, person([]), 'user')))->toBe($refused)
        ->and(refusal(fn ($guard) => $guard->reach(person(['branches.all']), person([], ['c']), 'user')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->reach(person(['branches.all']), person([]), 'user')))->toBeNull();
});

it('keeps the owner role among owners', function () {
    $owner = person([Permissions::ALL]);
    $owner->role->is_system = true;
    $almost = person(Permissions::all());
    $refused = ['field' => 'user', 'code' => 'beyond_own', 'params' => [], 'status' => 422];

    expect(refusal(fn ($guard) => $guard->reach($almost, $owner, 'user')))->toBe($refused)
        ->and(refusal(fn ($guard) => $guard->role($almost, $owner->role, 'user')))->toBe($refused)
        ->and(refusal(fn ($guard) => $guard->reach($owner, $owner, 'user')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->role($owner, $owner->role, 'user')))->toBeNull()
        ->and(refusal(fn ($guard) => $guard->role(person([]), new Role(['permissions' => ['audit.view']]), 'role_id')))
        ->toBe(beyondOwn('role_id', 'permissions', ['audit.view']));
});

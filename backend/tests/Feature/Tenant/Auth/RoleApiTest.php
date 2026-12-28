<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;

/** @param  list<string>  $permissions */
function roleActor(array $permissions): User
{
    return User::factory()->create(['role_id' => Role::factory()->create(['name' => 'Actor', 'permissions' => $permissions])->id]);
}

function ownerRole(): Role
{
    return Role::query()->where('slug', 'owner')->firstOrFail();
}

it('lists roles with the permission catalogue', function () {
    $this->actingAs(roleActor(['users.manage']), 'sanctum');
    User::factory()->count(2)->create(['role_id' => Role::query()->where('slug', 'cashier')->value('id')]);

    $response = $this->getJson($this->tenantUrl('/api/roles'))
        ->assertOk()
        ->assertJsonCount(6, 'data')
        ->assertJsonPath('meta.current_page', 1)->assertJsonPath('meta.per_page', 15)->assertJsonPath('meta.last_page', 1);

    $roles = collect($response->json('data'))->keyBy('slug');
    expect($roles['owner'])->toBe([
        'id' => ownerRole()->id,
        'slug' => 'owner',
        'name' => 'المدير',
        'permissions' => ['*'],
        'is_system' => true,
        'users_count' => 0,
    ])
        ->and($roles['cashier']['users_count'])->toBe(2);

    $this->getJson($this->tenantUrl('/api/roles/'.$roles['cashier']['id']))
        ->assertOk()
        ->assertExactJson(['data' => $roles['cashier']]);
    $this->getJson($this->tenantUrl('/api/permissions'))->assertOk()->assertExactJson(['data' => Permissions::GROUPS]);
});

it('pages roles with totals', function () {
    $this->actingAs(roleActor(['roles.manage']), 'sanctum');
    Role::factory()->count(6)->create(['permissions' => []]);
    $total = Role::query()->count();

    $this->getJson($this->tenantUrl('/api/roles?per_page=10'))->assertOk()->assertJsonCount(10, 'data')
        ->assertJsonPath('meta', ['current_page' => 1, 'per_page' => 10, 'total' => $total, 'last_page' => 2, 'from' => 1, 'to' => 10]);
    $this->getJson($this->tenantUrl('/api/roles?per_page=10&page=2'))->assertOk()->assertJsonCount($total - 10, 'data')
        ->assertJsonPath('meta',
            ['current_page' => 2, 'per_page' => 10, 'total' => $total, 'last_page' => 2, 'from' => 11, 'to' => $total]);
});

it('hides roles from staff without roles.manage or users.manage', function () {
    $this->actingAs(roleActor(['branches.all', 'settings.manage']), 'sanctum');

    foreach (['/api/roles', '/api/roles/'.ownerRole()->id, '/api/permissions'] as $path) {
        $this->getJson($this->tenantUrl($path))->assertForbidden()->assertJsonPath('errors.auth.0.code', 'forbidden');
    }
});

it('requires a session', function () {
    $this->getJson($this->tenantUrl('/api/roles'))->assertUnauthorized();
    $this->getJson($this->tenantUrl('/api/permissions'))->assertUnauthorized();
});

it('refuses role writes without branches.all', function (array $permissions) {
    $role = Role::factory()->create(['name' => 'Spare']);
    $this->actingAs(roleActor($permissions), 'sanctum');
    $data = ['name' => 'New', 'permissions' => []];

    $this->postJson($this->tenantUrl('/api/roles'), $data)->assertForbidden();
    $this->putJson($this->tenantUrl("/api/roles/{$role->id}"), $data)->assertForbidden();
    $this->deleteJson($this->tenantUrl("/api/roles/{$role->id}"))->assertForbidden();

    expect($role->fresh()->name)->toBe('Spare')
        ->and(Role::query()->where('name', 'New')->exists())->toBeFalse()
        ->and(AuditEvent::query()->count())->toBe(0);
})->with([
    'roles.manage alone' => [['roles.manage']],
    'branches.all with users.manage' => [['branches.all', 'users.manage']],
]);

it('creates, updates and deletes a role, auditing each', function () {
    $this->actingAs(roleActor(['roles.manage', 'branches.all', 'audit.view']), 'sanctum');

    // Stored in catalogue order.
    $created = $this->postJson($this->tenantUrl('/api/roles'), ['name' => 'Auditor', 'permissions' => ['audit.view', 'branches.all']])
        ->assertCreated()
        ->assertJsonPath('data.name', 'Auditor')
        ->assertJsonPath('data.permissions', ['branches.all', 'audit.view'])
        ->assertJsonPath('data.is_system', false)
        ->assertJsonPath('data.users_count', 0);
    $role = Role::query()->findOrFail($created->json('data.id'));
    expect($created->json('data.slug'))->toBe($role->slug)->not->toBeEmpty();
    $url = $this->tenantUrl("/api/roles/{$role->id}");

    $update = ['name' => 'Reader', 'permissions' => ['audit.view']];
    $this->putJson($url, $update)->assertOk()->assertJsonPath('data.name', 'Reader')->assertJsonPath('data.slug', $role->slug);
    // Saving the same again records nothing.
    $this->putJson($url, $update)->assertOk();
    $this->deleteJson($url)->assertNoContent();
    $this->getJson($url)->assertNotFound();

    $events = AuditEvent::query()->orderBy('id')->get()->keyBy('event');
    expect(AuditEvent::query()->count())->toBe(3)
        ->and($events->keys()->all())->toEqualCanonicalizing(['role.created', 'role.updated', 'role.deleted'])
        ->and($events['role.created']->data)->toEqual([
            'name' => 'Auditor', 'permissions' => ['branches.all', 'audit.view'], 'role_slug' => $role->slug,
        ])
        ->and($events['role.updated']->data)->toEqual([
            'role_slug' => $role->slug,
            'before' => ['name' => 'Auditor', 'permissions' => ['branches.all', 'audit.view']],
            'after' => ['name' => 'Reader', 'permissions' => ['audit.view']],
        ])
        ->and($events['role.deleted']->data)->toEqual(['name' => 'Reader', 'permissions' => ['audit.view'], 'role_slug' => $role->slug]);

    foreach ($events as $event) {
        expect($event->subject_id)->toBe($role->id)
            ->and($event->subject_type)->toBe('role')
            ->and($event->branch_id)->toBeNull();
    }
});

it('validates role input', function (array $data, string $field, string $code) {
    $response = $this->actingAs(roleActor(['roles.manage', 'branches.all']), 'sanctum')
        ->postJson($this->tenantUrl('/api/roles'), $data + ['name' => 'New', 'permissions' => []])
        ->assertStatus(422);

    // The field of one entry has a dot in its own name, so it is not a path.
    expect($response->json('errors')[$field][0]['code'])->toBe($code);
})->with([
    'missing name' => [['name' => ''], 'name', 'required'],
    'long name' => [['name' => str_repeat('a', 256)], 'name', 'max'],
    'permissions not a list' => [['permissions' => 'audit.view'], 'permissions', 'array'],
    'unknown permission' => [['permissions' => ['no.such']], 'permissions.0', 'in'],
    'the wildcard' => [['permissions' => ['*']], 'permissions.0', 'in'],
    'repeated permission' => [['permissions' => ['audit.view', 'audit.view']], 'permissions.0', 'distinct'],
]);

it('wants the permissions list even when empty', function () {
    $this->actingAs(roleActor(['roles.manage', 'branches.all']), 'sanctum')
        ->postJson($this->tenantUrl('/api/roles'), ['name' => 'New'])
        ->assertStatus(422)
        ->assertJsonPath('errors.permissions.0.code', 'present');
});

it('refuses granting a permission the actor lacks', function () {
    $role = Role::factory()->create(['name' => 'Spare', 'permissions' => []]);
    $this->actingAs(roleActor(['roles.manage', 'branches.all']), 'sanctum');
    $data = ['name' => 'Spare', 'permissions' => ['roles.manage', 'settings.manage', 'audit.view']];

    foreach (
        [
            $this->postJson($this->tenantUrl('/api/roles'), ['name' => 'New'] + $data),
            $this->putJson($this->tenantUrl("/api/roles/{$role->id}"), $data),
        ] as $response
    ) {
        $response->assertStatus(422)
            ->assertJsonPath('errors.permissions.0.code', 'beyond_own')
            ->assertJsonPath('errors.permissions.0.params.permissions', ['settings.manage', 'audit.view']);
    }

    expect($role->fresh()->permissions)->toBe([])
        ->and(Role::query()->where('name', 'New')->exists())->toBeFalse()
        ->and(AuditEvent::query()->count())->toBe(0);
});

it('refuses changing a role that holds more than the actor', function () {
    $role = Role::factory()->create(['name' => 'Manager', 'permissions' => ['settings.manage']]);

    $this->actingAs(roleActor(['roles.manage', 'branches.all']), 'sanctum')
        ->putJson($this->tenantUrl("/api/roles/{$role->id}"), ['name' => 'Manager', 'permissions' => []])
        ->assertStatus(422)
        ->assertJsonPath('errors.permissions.0.code', 'beyond_own');

    expect($role->fresh()->permissions)->toBe(['settings.manage']);
});

it('refuses deleting a role that holds more than the actor', function () {
    $role = Role::factory()->create(['name' => 'Manager', 'permissions' => ['settings.manage', 'audit.view']]);

    $this->actingAs(roleActor(['roles.manage', 'branches.all', 'audit.view']), 'sanctum')
        ->deleteJson($this->tenantUrl("/api/roles/{$role->id}"))
        ->assertStatus(422)
        ->assertJsonPath('errors.permissions.0.code', 'beyond_own')
        ->assertJsonPath('errors.permissions.0.params.permissions', ['settings.manage']);

    expect($role->fresh())->not->toBeNull()
        ->and(AuditEvent::query()->count())->toBe(0);
});

it('lets the owner grant anything', function () {
    $this->actingAs(User::factory()->owner()->create(), 'sanctum')
        ->postJson($this->tenantUrl('/api/roles'), ['name' => 'Everything', 'permissions' => Permissions::all()])
        ->assertCreated()
        ->assertJsonPath('data.permissions', Permissions::all());
});

it('protects the owner role', function () {
    $owner = ownerRole();
    $this->actingAs(User::factory()->owner()->create(), 'sanctum');
    $url = $this->tenantUrl("/api/roles/{$owner->id}");

    $this->putJson($url, ['name' => 'Boss', 'permissions' => []])->assertStatus(422)->assertJsonPath('errors.role.0.code', 'role_system');
    $this->deleteJson($url)->assertStatus(422)->assertJsonPath('errors.role.0.code', 'role_system');

    expect($owner->fresh()->only(['name', 'permissions']))->toBe(['name' => 'المدير', 'permissions' => ['*']])
        ->and(AuditEvent::query()->count())->toBe(0);
});

it('refuses deleting a role in use', function () {
    $role = Role::factory()->create();
    User::factory()->count(2)->create(['role_id' => $role->id]);

    $this->actingAs(roleActor(['roles.manage', 'branches.all']), 'sanctum')
        ->deleteJson($this->tenantUrl("/api/roles/{$role->id}"))
        ->assertStatus(422)
        ->assertJsonPath('errors.role.0.code', 'role_in_use')
        ->assertJsonPath('errors.role.0.params.users', 2);

    expect($role->fresh())->not->toBeNull()
        ->and(AuditEvent::query()->count())->toBe(0);
});

it('refuses an actor adding a permission to their own role', function () {
    $actor = roleActor(['roles.manage', 'branches.all']);

    $this->actingAs($actor, 'sanctum')
        ->putJson($this->tenantUrl("/api/roles/{$actor->role_id}"), [
            'name' => 'Actor',
            'permissions' => ['roles.manage', 'branches.all', 'audit.view'],
        ])
        ->assertStatus(422)
        ->assertJsonPath('errors.permissions.0.code', 'beyond_own')
        ->assertJsonPath('errors.permissions.0.params.permissions', ['audit.view']);

    expect(Role::query()->findOrFail($actor->role_id)->permissions)->toBe(['roles.manage', 'branches.all']);
});

it('refuses taking branches.all from a role while someone would be left without a branch', function () {
    $role = Role::factory()->create(['permissions' => ['branches.all', 'audit.view']]);
    User::factory()->count(2)->create(['role_id' => $role->id]);
    // Not counted: one has a branch, one holds branches.all themselves, one is switched off.
    User::factory()->create(['role_id' => $role->id])->branches()->attach(Branch::factory()->create()->id);
    User::factory()->create(['role_id' => $role->id, 'permissions_grant' => ['branches.all']]);
    User::factory()->create(['role_id' => $role->id, 'is_active' => false]);
    $this->actingAs(roleActor(['roles.manage', 'branches.all', 'audit.view']), 'sanctum');
    $url = $this->tenantUrl("/api/roles/{$role->id}");

    $this->putJson($url, ['name' => 'Auditor', 'permissions' => ['audit.view']])
        ->assertStatus(422)
        ->assertJsonPath('errors.permissions.0.code', 'branches_required')
        ->assertJsonPath('errors.permissions.0.params.users', 2);

    expect($role->fresh()->permissions)->toBe(['branches.all', 'audit.view'])
        ->and(AuditEvent::query()->where('event', 'role.updated')->exists())->toBeFalse();

    // Keeping it, other changes go through.
    $this->putJson($url, ['name' => 'Renamed', 'permissions' => ['branches.all']])->assertOk();
});

it('takes branches.all from a role when everyone on it keeps somewhere to work', function () {
    $role = Role::factory()->create(['permissions' => ['branches.all']]);
    User::factory()->create(['role_id' => $role->id])->branches()->attach(Branch::factory()->create()->id);
    User::factory()->create(['role_id' => $role->id, 'permissions_grant' => ['branches.all']]);
    User::factory()->create(['role_id' => $role->id, 'is_active' => false]);

    $this->actingAs(roleActor(['roles.manage', 'branches.all']), 'sanctum')
        ->putJson($this->tenantUrl("/api/roles/{$role->id}"), ['name' => 'Bounded', 'permissions' => []])
        ->assertOk();

    expect($role->fresh()->permissions)->toBe([]);
});

<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Actions\SaveUser;
use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Data\UserData;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Http\ApiError;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\SpaBrowser;

// The tenant record is central, so the wrapping tenant transaction does not roll these changes back.
beforeEach(function () {
    $this->originalMaxUsers = Tenant::findOrFail('test')->max_users;
    setMaxUsers(50);

    $this->mine = Branch::factory()->create(['code' => 'MINE']);
    $this->other = Branch::factory()->create(['code' => 'OTHER']);
});

afterEach(function () {
    setMaxUsers($this->originalMaxUsers);
});

function setMaxUsers(int $max): void
{
    Tenant::findOrFail('test')->update(['max_users' => $max]);
    TenantProfile::forget('test');
}

/**
 * @param  list<string>  $permissions  of the person's own role
 * @param  list<Branch>  $branches
 * @param  array<string, mixed>  $attributes
 */
function member(array $permissions = [], array $branches = [], array $attributes = []): User
{
    $user = User::factory()->create($attributes + ['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/** @param  list<Branch>  $branches */
function owner(array $branches = []): User
{
    $user = User::factory()->owner()->create();
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/**
 * A valid form for a new person in the given branches, with a role holding nothing.
 *
 * @param  list<Branch>  $branches
 * @param  array<string, mixed>  $replace
 * @return array<string, mixed>
 */
function userForm(array $branches, array $replace = []): array
{
    return $replace + [
        'name' => 'Nour',
        'phone' => null,
        'username' => 'nour',
        'password' => 'secret-pass',
        'role_id' => Role::factory()->create(['permissions' => []])->id,
        'branch_ids' => array_map(fn (Branch $branch): string => $branch->id, $branches),
        'permissions_grant' => [],
        'permissions_deny' => [],
    ];
}

/**
 * What the edit form sends back for someone as they are.
 *
 * @param  array<string, mixed>  $replace
 * @return array<string, mixed>
 */
function formOf(User $user, array $replace = []): array
{
    return $replace + [
        'name' => $user->name,
        'phone' => $user->phone,
        'username' => $user->username,
        'role_id' => $user->role_id,
        'branch_ids' => $user->branches()->pluck('branches.id')->all(),
        'permissions_grant' => $user->permissions_grant,
        'permissions_deny' => $user->permissions_deny,
    ];
}

it('hides users who can reach a branch outside the admin\'s branches', function () {
    $admin = member(['users.manage'], [$this->mine], ['name' => 'A admin']);
    $inside = member([], [$this->mine], ['name' => 'B inside']);
    $hidden = [
        member([], [$this->other]),
        member([], [$this->mine, $this->other]),
        member(['branches.all'], [$this->mine]),
        member([], [$this->mine], ['permissions_grant' => ['branches.all']]),
        owner([$this->mine]),
        // No branch at all, and not every branch either.
        member(),
    ];
    // Holding it by role and having it denied leaves only the assigned branches.
    $denied = member(['branches.all'], [$this->mine], ['name' => 'C denied', 'permissions_deny' => ['branches.all']]);

    $this->actingAs($admin, 'sanctum')->getJson($this->tenantUrl('/api/users'))
        ->assertOk()
        ->assertJsonPath('data.*.id', [$admin->id, $inside->id, $denied->id])
        ->assertJsonPath('meta', ['per_page' => 25, 'next_cursor' => null, 'prev_cursor' => null]);

    $this->getJson($this->tenantUrl("/api/users/{$inside->id}"))->assertOk()->assertJsonPath('data.id', $inside->id);

    foreach ($hidden as $user) {
        $this->getJson($this->tenantUrl("/api/users/{$user->id}"))->assertNotFound()->assertJsonPath('errors.resource.0.code', 'not_found');
    }

    $this->actingAs(owner(), 'sanctum')->getJson($this->tenantUrl('/api/users'))->assertOk()->assertJsonCount(10, 'data');
});

it('answers with the user\'s role, branches and overrides', function () {
    $user = member([], [$this->other, $this->mine], ['name' => 'Nour', 'permissions_deny' => ['audit.view']]);

    $this->actingAs(owner(), 'sanctum')->getJson($this->tenantUrl("/api/users/{$user->id}"))
        ->assertOk()
        ->assertExactJson(['data' => [
            'id' => $user->id,
            'name' => 'Nour',
            'phone' => $user->phone,
            'username' => $user->username,
            'role' => ['id' => $user->role_id, 'slug' => $user->role->slug, 'name' => $user->role->name],
            'branches' => [
                ['id' => $this->mine->id, 'code' => 'MINE', 'name' => $this->mine->name],
                ['id' => $this->other->id, 'code' => 'OTHER', 'name' => $this->other->name],
            ],
            'permissions_grant' => [],
            'permissions_deny' => ['audit.view'],
            'is_active' => true,
            'last_login_at' => null,
            'created_at' => $user->created_at->toIso8601String(),
        ]]);
});

it('searches by name, phone or username and pages with a cursor', function () {
    $this->actingAs(owner(), 'sanctum');
    $a = member([], [$this->mine], ['name' => 'Zed Amal', 'phone' => '+201012345678', 'username' => 'first']);
    $b = member([], [$this->mine], ['name' => 'Zed Bassem', 'phone' => null, 'username' => 'amal_b']);
    $find = fn (string $term) => $this->getJson($this->tenantUrl('/api/users?search='.urlencode($term)))->assertOk()->json('data.*.id');

    expect($find('amal'))->toBe([$a->id, $b->id])
        ->and($find('0101234'))->toBe([$a->id])
        ->and($find('01012345678'))->toBe([$a->id])
        ->and($find('+2010123'))->toBe([$a->id])
        // Wildcards are searched for as written.
        ->and($find('%'))->toBe([])
        ->and($find('amal_'))->toBe([$b->id]);

    $first = $this->getJson($this->tenantUrl('/api/users?search=Zed&per_page=1'))->assertOk()->assertJsonPath('data.*.id', [$a->id]);

    $this->getJson($this->tenantUrl('/api/users?search=Zed&per_page=1&cursor='.$first->json('meta.next_cursor')))
        ->assertOk()
        ->assertJsonPath('data.*.id', [$b->id])
        ->assertJsonPath('meta.next_cursor', null);
    $this->getJson($this->tenantUrl('/api/users?per_page=101'))->assertStatus(422)->assertJsonPath('errors.per_page.0.code', 'max');
});

it('takes users.manage for every staff route', function () {
    $target = member([], [$this->mine]);
    $this->actingAs(member(['roles.manage', 'branches.all', 'settings.manage']), 'sanctum');
    $url = $this->tenantUrl("/api/users/{$target->id}");

    $this->getJson($this->tenantUrl('/api/users'))->assertForbidden();
    $this->getJson($url)->assertForbidden()->assertJsonPath('errors.auth.0.code', 'forbidden');
    $this->postJson($this->tenantUrl('/api/users'), userForm([$this->mine]))->assertForbidden();
    $this->putJson($url, formOf($target))->assertForbidden();
    $this->postJson("{$url}/activate")->assertForbidden();
    $this->postJson("{$url}/deactivate")->assertForbidden();
    $this->putJson("{$url}/password", ['password' => 'brand-new-pass'])->assertForbidden();

    expect(AuditEvent::query()->count())->toBe(0);
});

it('requires a session', function () {
    $this->getJson($this->tenantUrl('/api/users'))->assertUnauthorized();
});

it('refuses editing such a user with beyond_own', function (Closure $target) {
    $user = $target->call($this);
    $before = [$user->fresh()->getAttributes(), $user->branches()->pluck('branches.id')->all()];
    $this->actingAs(member(['users.manage'], [$this->mine]), 'sanctum');
    $url = $this->tenantUrl("/api/users/{$user->id}");
    $form = userForm([$this->mine]);

    foreach (
        [
            $this->putJson($url, $form),
            $this->postJson("{$url}/deactivate"),
            $this->postJson("{$url}/activate"),
            $this->putJson("{$url}/password", ['password' => 'brand-new-pass']),
        ] as $response
    ) {
        $response->assertStatus(422)
            ->assertJsonPath('errors.user.0.code', 'beyond_own')
            ->assertJsonPath('errors.user.0.params', []);
    }

    expect([$user->fresh()->getAttributes(), $user->branches()->pluck('branches.id')->all()])->toBe($before)
        ->and(AuditEvent::query()->count())->toBe(0);
})->with([
    'another branch' => [fn () => member([], [$this->mine, $this->other])],
    'every branch' => [fn () => member(['branches.all'])],
    'the owner' => [fn () => owner([$this->mine])],
    'more permissions, same branch' => [fn () => member(['settings.manage'], [$this->mine])],
    'no branch at all' => [fn () => member()],
]);

it('refuses assigning a branch the admin lacks', function () {
    $target = member([], [$this->mine]);
    $this->actingAs(member(['users.manage'], [$this->mine]), 'sanctum');
    $form = userForm([$this->mine, $this->other]);

    foreach (
        [
            $this->postJson($this->tenantUrl('/api/users'), $form),
            $this->putJson($this->tenantUrl("/api/users/{$target->id}"), formOf($target, ['branch_ids' => $form['branch_ids']])),
        ] as $response
    ) {
        $response->assertStatus(422)
            ->assertJsonPath('errors.branch_ids.0.code', 'beyond_own')
            ->assertJsonPath('errors.branch_ids.0.params.branches', [$this->other->id]);
    }

    expect(User::query()->where('username', 'nour')->exists())->toBeFalse()
        ->and($target->branches()->pluck('branches.id')->all())->toBe([$this->mine->id]);
});

it('refuses a role that holds more than the admin, even with the excess denied', function (array $role, array $deny) {
    $role = Role::factory()->create(['permissions' => $role]);
    $target = member([], [$this->mine]);
    $this->actingAs(member(['users.manage'], [$this->mine]), 'sanctum');
    $replace = ['role_id' => $role->id, 'permissions_deny' => $deny];

    foreach (
        [
            $this->postJson($this->tenantUrl('/api/users'), userForm([$this->mine], $replace)),
            $this->putJson($this->tenantUrl("/api/users/{$target->id}"), formOf($target, $replace)),
        ] as $response
    ) {
        $response->assertStatus(422)->assertJsonPath('errors.role_id.0.code', 'beyond_own');
    }

    expect($target->fresh()->role_id)->toBe($target->role_id);
})->with([
    'a permission more' => [['audit.view'], []],
    'denied down' => [['audit.view'], ['audit.view']],
    'every permission' => [['*'], []],
]);

it('refuses the owner role to anyone but an owner', function () {
    $target = member([], [$this->mine]);
    $ownerRoleId = owner()->role_id;
    // Every permission there is, but not the owner role.
    $this->actingAs(member(Permissions::all()), 'sanctum');

    foreach (
        [
            $this->postJson($this->tenantUrl('/api/users'), userForm([$this->mine], ['role_id' => $ownerRoleId])),
            $this->putJson($this->tenantUrl("/api/users/{$target->id}"), formOf($target, ['role_id' => $ownerRoleId])),
        ] as $response
    ) {
        $response->assertStatus(422)->assertJsonPath('errors.role_id.0.code', 'beyond_own');
    }

    expect($target->fresh()->role_id)->toBe($target->role_id)
        ->and(User::query()->where('username', 'nour')->exists())->toBeFalse();
});

it('lets only an owner write to an owner', function () {
    $target = owner([$this->mine]);
    owner();
    $before = $target->fresh()->getAttributes();
    $this->actingAs(member(Permissions::all()), 'sanctum');
    $url = $this->tenantUrl("/api/users/{$target->id}");

    // Seen, but not touched.
    $this->getJson($url)->assertOk();

    foreach (
        [
            $this->putJson($url, formOf($target, ['name' => 'Taken over'])),
            $this->postJson("{$url}/deactivate"),
            $this->postJson("{$url}/activate"),
            $this->putJson("{$url}/password", ['password' => 'brand-new-pass']),
        ] as $response
    ) {
        $response->assertStatus(422)
            ->assertJsonPath('errors.user.0.code', 'beyond_own')
            ->assertJsonPath('errors.user.0.params', []);
    }

    expect($target->fresh()->getAttributes())->toBe($before)
        ->and(AuditEvent::query()->count())->toBe(0);
});

it('refuses granting a permission the admin lacks', function () {
    $this->actingAs(member(['users.manage'], [$this->mine]), 'sanctum')
        ->postJson($this->tenantUrl('/api/users'), userForm([$this->mine], ['permissions_grant' => ['users.manage', 'audit.view']]))
        ->assertStatus(422)
        ->assertJsonPath('errors.permissions_grant.0.code', 'beyond_own')
        ->assertJsonPath('errors.permissions_grant.0.params.permissions', ['audit.view']);
});

it('refuses granting branches.all without holding it', function () {
    $target = member([], [$this->mine]);
    $admin = member(['users.manage'], [$this->mine]);
    $this->actingAs($admin, 'sanctum');
    $replace = ['permissions_grant' => ['branches.all']];

    foreach (
        [
            $this->postJson($this->tenantUrl('/api/users'), userForm([$this->mine], $replace)),
            $this->putJson($this->tenantUrl("/api/users/{$target->id}"), formOf($target, $replace)),
            // Nor to themselves.
            $this->putJson($this->tenantUrl("/api/users/{$admin->id}"), formOf($admin, $replace)),
        ] as $response
    ) {
        $response->assertStatus(422)->assertJsonPath('errors.permissions_grant.0.code', 'beyond_own');
    }

    expect($target->fresh()->permissions_grant)->toBe([])
        ->and($admin->fresh()->permissions_grant)->toBe([]);
});

it('does not let an admin lift a deny from themselves', function () {
    $admin = member(['users.manage', 'audit.view'], [$this->mine], ['permissions_deny' => ['audit.view']]);

    $this->actingAs($admin, 'sanctum')
        ->putJson($this->tenantUrl("/api/users/{$admin->id}"), formOf($admin, ['permissions_deny' => []]))
        ->assertStatus(422)
        ->assertJsonPath('errors.role_id.0.code', 'beyond_own');

    expect($admin->fresh()->permissions_deny)->toBe(['audit.view']);
});

it('validates user input', function (array $data, string $field, string $code) {
    User::factory()->create(['username' => 'taken', 'phone' => '+201111111111']);

    $response = $this->actingAs(owner(), 'sanctum')
        ->postJson($this->tenantUrl('/api/users'), userForm([$this->mine], $data))
        ->assertStatus(422);

    // The field of one entry has a dot in its own name, so it is not a path.
    expect($response->json('errors')[$field][0]['code'])->toBe($code);
})->with([
    'missing name' => [['name' => ''], 'name', 'required'],
    'missing password' => [['password' => ''], 'password', 'required'],
    'short password' => [['password' => 'short'], 'password', 'min'],
    'not a mobile' => [['phone' => '0223456789'], 'phone', 'phone_invalid'],
    'taken phone, local form' => [['phone' => '011 1111-1111'], 'phone', 'unique'],
    'taken username, any case' => [['username' => 'TAKEN'], 'username', 'unique'],
    'phone as username' => [['username' => '01012345678'], 'username', 'username_phone_like'],
    'spaced phone as username' => [['username' => '+20 101-234-5678'], 'username', 'username_phone_like'],
    'long username' => [['username' => str_repeat('a', 65)], 'username', 'max'],
    'unknown role' => [['role_id' => '01ARZ3NDEKTSV4RRFFQ69G5FAV'], 'role_id', 'exists'],
    'unknown branch' => [['branch_ids' => ['01ARZ3NDEKTSV4RRFFQ69G5FAV']], 'branch_ids.0', 'exists'],
    'unknown permission' => [['permissions_grant' => ['no.such']], 'permissions_grant.0', 'in'],
    'wildcard grant' => [['permissions_grant' => ['*']], 'permissions_grant.0', 'in'],
    'wildcard deny' => [['permissions_deny' => ['*']], 'permissions_deny.0', 'in'],
    'grants not a list' => [['permissions_grant' => 'audit.view'], 'permissions_grant', 'array'],
]);

it('wants the lists even when empty, so leaving one out cannot lift a deny', function () {
    $this->actingAs(owner(), 'sanctum')
        ->postJson($this->tenantUrl('/api/users'), ['name' => 'N', 'username' => 'n', 'password' => 'secret-pass'])
        ->assertStatus(422)
        ->assertJsonPath('errors.branch_ids.0.code', 'present')
        ->assertJsonPath('errors.permissions_grant.0.code', 'present')
        ->assertJsonPath('errors.permissions_deny.0.code', 'present');
});

it('refuses overrides on the owner role', function (string $field) {
    $target = owner([$this->mine]);
    $actor = owner();

    $this->actingAs($actor, 'sanctum')
        ->putJson($this->tenantUrl("/api/users/{$target->id}"), formOf($target, [$field => ['audit.view']]))
        ->assertStatus(422)
        ->assertJsonPath("errors.{$field}.0.code", 'role_system');

    expect($target->fresh()->{$field})->toBe([]);
})->with(['permissions_grant', 'permissions_deny']);

it('accepts a local-form phone and stores E.164', function () {
    $this->actingAs(owner(), 'sanctum')
        ->postJson($this->tenantUrl('/api/users'), userForm([$this->mine], ['phone' => '010 1234-5678', 'username' => null]))
        ->assertCreated()
        ->assertJsonPath('data.phone', '+201012345678')
        ->assertJsonPath('data.username', null)
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.branches.*.code', ['MINE']);

    $user = User::query()->where('phone', '+201012345678')->sole();
    expect(Hash::check('secret-pass', $user->password))->toBeTrue();
});

it('requires phone or username, and a branch', function () {
    $this->actingAs(owner(), 'sanctum');
    $url = $this->tenantUrl('/api/users');

    $this->postJson($url, userForm([$this->mine], ['username' => '', 'phone' => '']))
        ->assertStatus(422)
        ->assertJsonPath('errors.phone.0.code', 'login_required');
    $this->postJson($url, userForm([]))->assertStatus(422)->assertJsonPath('errors.branch_ids.0.code', 'branches_required');

    // Every branch needs none assigned, by role or by grant, but not when it is then denied.
    $all = Role::factory()->create(['permissions' => ['branches.all']]);
    $this->postJson($url, userForm([], ['role_id' => $all->id, 'permissions_deny' => ['branches.all']]))
        ->assertStatus(422)
        ->assertJsonPath('errors.branch_ids.0.code', 'branches_required');
    $this->postJson($url, userForm([], ['role_id' => $all->id]))->assertCreated();
    $this->postJson($url, userForm([], ['username' => 'two', 'permissions_grant' => ['branches.all']]))->assertCreated();
});

it('protects the last active owner', function () {
    $last = owner([$this->mine]);
    User::factory()->owner()->inactive()->create();
    $cashier = Role::query()->firstOrCreate(['slug' => 'cashier'], ['name' => 'Cashier']);
    $this->actingAs($last, 'sanctum');
    $url = $this->tenantUrl("/api/users/{$last->id}");

    $this->postJson("{$url}/deactivate")->assertStatus(422)->assertJsonPath('errors.user.0.code', 'last_owner');
    $this->putJson($url, formOf($last, ['role_id' => $cashier->id]))
        ->assertStatus(422)
        ->assertJsonPath('errors.user.0.code', 'last_owner');

    expect($last->fresh()->only(['is_active', 'role_id']))->toBe(['is_active' => true, 'role_id' => $last->role_id]);

    // Editing them otherwise is fine, and with a second owner either can step down.
    $this->putJson($url, formOf($last, ['name' => 'Renamed']))->assertOk();
    $second = owner([$this->mine]);
    $this->actingAs($second, 'sanctum');
    $this->putJson($url, formOf($last->fresh(), ['role_id' => $cashier->id]))->assertOk()->assertJsonPath('data.role.slug', 'cashier');
    $this->postJson($this->tenantUrl("/api/users/{$second->id}/deactivate"))
        ->assertStatus(422)
        ->assertJsonPath('errors.user.0.code', 'last_owner');
});

it('refuses deactivating oneself', function () {
    $admin = member(['users.manage'], [$this->mine]);

    $this->actingAs($admin, 'sanctum')
        ->postJson($this->tenantUrl("/api/users/{$admin->id}/deactivate"))
        ->assertStatus(422)
        ->assertJsonPath('errors.user.0.code', 'self_deactivate');

    expect($admin->fresh()->is_active)->toBeTrue();
});

it('stops at max_users with limit_users', function () {
    $closed = User::factory()->owner()->inactive()->create();
    $actor = owner();
    // One active user; the inactive one does not count.
    setMaxUsers(2);
    $this->actingAs($actor, 'sanctum');
    $url = $this->tenantUrl('/api/users');

    $this->postJson($url, userForm([$this->mine]))->assertCreated();
    $this->postJson($url, userForm([$this->mine], ['username' => 'third']))
        ->assertStatus(422)
        ->assertJsonPath('errors.user.0.code', 'limit_users')
        ->assertJsonPath('errors.user.0.params.max', 2);
    $this->postJson("{$url}/{$closed->id}/activate")->assertStatus(422)->assertJsonPath('errors.user.0.code', 'limit_users');

    expect($closed->fresh()->is_active)->toBeFalse()
        ->and(User::query()->where('username', 'third')->exists())->toBeFalse();

    // Editing and re-activating who is already active do not take a place.
    $this->putJson("{$url}/{$actor->id}", formOf($actor, ['name' => 'Still me', 'branch_ids' => []]))->assertOk();
    $this->postJson("{$url}/{$actor->id}/activate")->assertOk();

    setMaxUsers(3);
    $this->postJson("{$url}/{$closed->id}/activate")->assertOk()->assertJsonPath('data.is_active', true);
});

it('revokes sessions on deactivate and on password reset', function () {
    $target = member([], [$this->mine], ['username' => 'hany', 'password' => 'secret-pass']);
    $bystander = member([], [$this->mine]);
    $browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $login = fn (string $password) => $browser->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => $password]);
    $sessions = fn (User $user): int => DB::table('sessions')->where('user_id', $user->id)->count();
    DB::table('sessions')->insert(['id' => 'other', 'user_id' => $bystander->id, 'payload' => '', 'last_activity' => time()]);
    $admin = member(['users.manage'], [$this->mine]);
    $url = $this->tenantUrl("/api/users/{$target->id}");

    $login('secret-pass')->assertOk();
    expect($sessions($target))->toBe(1);

    SpaBrowser::forgetRequestState();
    $this->actingAs($admin, 'sanctum')->putJson("{$url}/password", ['password' => 'short'])
        ->assertStatus(422)
        ->assertJsonPath('errors.password.0.code', 'min');
    $this->putJson("{$url}/password", ['password' => 'brand-new-pass'])->assertNoContent();

    expect($sessions($target))->toBe(0)->and($sessions($bystander))->toBe(1);
    $browser->send('GET', '/api/auth/me')->assertStatus(401);
    $browser->cookies = [];
    $login('brand-new-pass')->assertOk();
    expect($sessions($target))->toBe(1);

    SpaBrowser::forgetRequestState();
    $this->actingAs($admin, 'sanctum')->postJson("{$url}/deactivate")->assertOk()->assertJsonPath('data.is_active', false);

    expect($sessions($target))->toBe(0)->and($sessions($bystander))->toBe(1);
    $browser->send('GET', '/api/auth/me')->assertStatus(401);
});

it('refuses resetting one\'s own password without the current one', function () {
    $admin = member(['users.manage'], [$this->mine], ['username' => 'hany', 'password' => 'secret-pass']);
    $browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $other = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $browser->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => 'secret-pass'])->assertOk();
    $other->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => 'secret-pass'])->assertOk();

    $browser->send('PUT', "/api/users/{$admin->id}/password", ['password' => 'brand-new-pass'])
        ->assertStatus(422)
        ->assertJsonPath('errors.user.0.code', 'self_password');

    expect(Hash::check('secret-pass', $admin->fresh()->password))->toBeTrue()
        ->and(DB::table('sessions')->where('user_id', $admin->id)->count())->toBe(2)
        ->and(AuditEvent::query()->where('event', 'user.password_reset')->exists())->toBeFalse();
});

it('audits every change with severity notice and never the password', function () {
    $this->actingAs($actor = owner(), 'sanctum');
    $url = $this->tenantUrl('/api/users');
    $form = userForm([$this->mine]);
    $role = Role::query()->findOrFail($form['role_id']);

    $id = $this->postJson($url, $form)->assertCreated()->json('data.id');
    $update = array_merge($form, ['name' => 'Renamed', 'branch_ids' => [$this->other->id], 'permissions_grant' => ['audit.view']]);
    unset($update['password']);
    $this->putJson("{$url}/{$id}", $update)->assertOk()->assertJsonPath('data.permissions_grant', ['audit.view']);
    // Saving the same again, or asking for the state they are in, records nothing.
    $this->putJson("{$url}/{$id}", $update)->assertOk();
    $this->postJson("{$url}/{$id}/activate")->assertOk();
    $this->postJson("{$url}/{$id}/deactivate")->assertOk();
    $this->postJson("{$url}/{$id}/deactivate")->assertOk();
    $this->postJson("{$url}/{$id}/activate")->assertOk();
    $this->putJson("{$url}/{$id}/password", ['password' => 'brand-new-pass'])->assertNoContent();

    $events = AuditEvent::query()->orderBy('id')->get();
    expect($events->pluck('event')->all())->toEqualCanonicalizing(
        ['user.created', 'user.updated', 'user.deactivated', 'user.activated', 'user.password_reset'],
    );

    foreach ($events as $event) {
        expect($event->severity)->toBe(Severity::Notice)
            ->and($event->subject_id)->toBe($id)
            ->and($event->actor_id)->toBe($actor->id)
            ->and(json_encode($event->data))->not->toContain('secret-pass', 'brand-new-pass', 'password');
    }

    $before = [
        'name' => 'Nour',
        'phone' => null,
        'username' => 'nour',
        'role_id' => $role->id,
        'role' => $role->name,
        'branch_ids' => [$this->mine->id],
        'permissions_grant' => [],
        'permissions_deny' => [],
    ];
    $after = array_merge($before, ['name' => 'Renamed', 'branch_ids' => [$this->other->id], 'permissions_grant' => ['audit.view']]);
    $byName = $events->keyBy('event');
    expect($byName['user.created']->data)->toEqual($before)
        ->and($byName['user.updated']->data)->toEqual(['before' => $before, 'after' => $after]);
});

it('records which branches\' people each staff event is about', function () {
    $this->actingAs(owner(), 'sanctum');
    $url = $this->tenantUrl('/api/users');
    $form = userForm([$this->mine]);

    $id = $this->postJson($url, $form)->assertCreated()->json('data.id');
    $update = array_merge($form, ['branch_ids' => [$this->other->id]]);
    unset($update['password']);
    $this->putJson("{$url}/{$id}", $update)->assertOk();
    $this->postJson("{$url}/{$id}/deactivate")->assertOk();
    $this->postJson("{$url}/{$id}/activate")->assertOk();
    $this->putJson("{$url}/{$id}/password", ['password' => 'brand-new-pass'])->assertNoContent();

    $branches = AuditEvent::query()->get()->keyBy('event')->map(fn (AuditEvent $event) => $event->branch_ids);
    $both = [$this->mine->id, $this->other->id];
    sort($both);

    expect($branches['user.created'])->toBe([$this->mine->id])
        // Both where they were and where they went.
        ->and($branches['user.updated'])->toBe($both)
        ->and($branches['user.deactivated'])->toBe([$this->other->id])
        ->and($branches['user.activated'])->toBe([$this->other->id])
        ->and($branches['user.password_reset'])->toBe([$this->other->id])
        ->and(AuditEvent::query()->pluck('branch_id')->filter()->all())->toBe([]);
});

it('refuses a role that is gone by the time of the write', function () {
    $data = new UserData('Nour', null, 'nour', 'secret-pass', '01ARZ3NDEKTSV4RRFFQ69G5FAV', [$this->mine->id], [], []);

    expect(fn () => app(SaveUser::class)->handle($data, owner()))
        ->toThrow(fn (ApiError $e) => expect([$e->field, $e->errorCode, $e->status])->toBe(['role_id', 'exists', 422]));
});

it('answers a phone or username taken in the meantime with unique, not a 500', function (?string $phone, ?string $username, string $field) {
    User::factory()->create(['phone' => '+201111111111', 'username' => 'taken']);
    $role = Role::factory()->create();
    // Straight to the action: the form's own check has already passed when the other write lands.
    $data = new UserData('Nour', $phone, $username, 'secret-pass', $role->id, [$this->mine->id], [], []);

    expect(fn () => app(SaveUser::class)->handle($data, owner()))
        ->toThrow(fn (ApiError $e) => expect([$e->field, $e->errorCode, $e->status])->toBe([$field, 'unique', 422]));
})->with([
    'phone' => ['+201111111111', null, 'phone'],
    'username' => [null, 'TAKEN', 'username'],
]);

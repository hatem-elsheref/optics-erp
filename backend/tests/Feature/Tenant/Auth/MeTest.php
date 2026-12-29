<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $role = Role::factory()->create(['slug' => 'seller', 'name' => 'Seller', 'permissions' => ['users.manage']]);
    $this->user = User::factory()->create(['username' => 'sara', 'password' => 'secret-pass', 'role_id' => $role->id]);
    [$this->mine, $closed] = [Branch::factory()->create(['code' => 'MINE']), Branch::factory()->inactive()->create()];
    Branch::factory()->create(['code' => 'OTHER']);
    $this->user->branches()->attach([$this->mine->id, $closed->id]);
    $this->login = fn () => $this->browser->send('POST', '/api/auth/login', ['login' => 'sara', 'password' => 'secret-pass'])->assertOk();
});

it('returns permissions, allowed branches and tenant status', function () {
    $login = ($this->login)();
    $profile = TenantProfile::current();

    $me = $this->browser->send('GET', '/api/auth/me')->assertOk()->assertExactJson(['data' => [
        'id' => $this->user->id,
        'name' => $this->user->name,
        'phone' => $this->user->phone,
        'username' => 'sara',
        'locale' => 'ar',
        'must_change_password' => false,
        'role' => ['id' => $this->user->role_id, 'slug' => 'seller', 'name' => 'Seller'],
        'permissions' => ['users.manage'],
        'branches' => [['id' => $this->mine->id, 'code' => 'MINE', 'name' => $this->mine->name, 'kind' => 'shop']],
        'tenant' => [
            'name' => $profile->name,
            'status' => $profile->status->value,
            'trial_ends_at' => $profile->trialEndsAt?->toIso8601String(),
            'max_branches' => $profile->maxBranches,
            'max_users' => $profile->maxUsers,
        ],
    ]]);

    expect($login->json())->toBe($me->json());
});

it('says which of the branches is a warehouse', function () {
    $this->mine->update(['kind' => 'warehouse']);
    ($this->login)();

    $this->browser->send('GET', '/api/auth/me')->assertOk()->assertJsonPath('data.branches.0.kind', 'warehouse');
});

it('lists every active branch for someone with branches.all, attached or not', function () {
    // The SPA decides where a person may act (e.g. "switch to receive" on a transfer) from these branches alone.
    $this->user->role->update(['permissions' => ['users.manage', 'branches.all']]);
    ($this->login)();

    $codes = collect($this->browser->send('GET', '/api/auth/me')->assertOk()->json('data.branches'))->pluck('code');

    expect($codes->sort()->values()->all())->toBe(['MINE', 'OTHER']);
});

it('returns 401 on the next request after the user is deactivated', function () {
    ($this->login)();
    $this->browser->send('GET', '/api/auth/me')->assertOk();

    User::query()->whereKey($this->user->id)->update(['is_active' => false]);

    $this->browser->send('GET', '/api/auth/me')->assertStatus(401)->assertJsonPath('errors.auth.0.code', 'unauthenticated');

    // The session itself is gone, so reactivating does not bring it back.
    User::query()->whereKey($this->user->id)->update(['is_active' => true]);
    $this->browser->send('GET', '/api/auth/me')->assertStatus(401);
    expect(DB::table('sessions')->where('user_id', $this->user->id)->exists())->toBeFalse();
});

it('saves the language preference', function () {
    ($this->login)();

    $this->browser->send('PUT', '/api/auth/preferences', ['locale' => 'en'])->assertOk()->assertJsonPath('data.locale', 'en');

    expect($this->user->fresh()->locale)->toBe('en');
    $this->browser->send('PUT', '/api/auth/preferences', ['locale' => 'fr'])
        ->assertStatus(422)
        ->assertJsonPath('errors.locale.0.code', 'in');
});

it('requires a session for every route but login', function (string $method, string $path) {
    $this->browser->send($method, $path)->assertStatus(401)->assertJsonPath('errors.auth.0.code', 'unauthenticated');
})->with([
    ['POST', '/api/auth/logout'],
    ['GET', '/api/auth/me'],
    ['PUT', '/api/auth/password'],
    ['PUT', '/api/auth/preferences'],
]);

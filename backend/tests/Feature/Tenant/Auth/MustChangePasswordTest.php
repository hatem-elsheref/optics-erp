<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\Hash;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->branch = Branch::factory()->create();
    $this->user = User::factory()->create([
        'username' => 'hany',
        'phone' => '+201012345678',
        'password' => 'secret-pass',
        'role_id' => Role::factory()->create(['permissions' => ['users.manage']])->id,
    ]);
    $this->user->branches()->attach($this->branch->id);
    $this->browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $this->signIn = fn () => $this->browser
        ->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => 'secret-pass'])
        ->assertOk();
    $this->change = fn (array $body = []) => $this->browser->send('PUT', '/api/auth/password', $body + [
        'current_password' => 'secret-pass',
        'password' => 'brand-new-pass',
        'password_confirmation' => 'brand-new-pass',
    ]);
});

it('starts false and is shown on me', function () {
    ($this->signIn)()->assertJsonPath('data.must_change_password', false);
});

it('blocks everything but me, sign out and the password change while set', function () {
    $this->user->update(['must_change_password' => true]);

    ($this->signIn)()->assertJsonPath('data.must_change_password', true);
    $this->browser->send('GET', '/api/auth/me')->assertOk()->assertJsonPath('data.must_change_password', true);

    $blocked = [['GET', '/api/dashboard'], ['GET', '/api/users'], ['PUT', '/api/auth/preferences'], ['GET', '/api/password-requests']];

    foreach ($blocked as [$method, $path]) {
        $this->browser->send($method, $path)
            ->assertForbidden()
            ->assertJsonPath('errors.auth.0.code', 'password_change_required');
    }

    ($this->change)()->assertNoContent();

    expect($this->user->fresh()->must_change_password)->toBeFalse();
    $this->browser->send('GET', '/api/auth/me')->assertJsonPath('data.must_change_password', false);
    $this->browser->send('GET', '/api/dashboard')->assertOk();
});

it('still lets the person sign out', function () {
    $this->user->update(['must_change_password' => true]);
    ($this->signIn)();

    $this->browser->send('POST', '/api/auth/logout')->assertNoContent();
});

it('refuses reusing the current password', function () {
    ($this->signIn)();

    ($this->change)(['password' => 'secret-pass', 'password_confirmation' => 'secret-pass'])
        ->assertStatus(422)
        ->assertJsonPath('errors.password.0.code', 'different');

    expect(Hash::check('secret-pass', $this->user->fresh()->password))->toBeTrue();
});

it('refuses a password that is the person\'s login', function (string $password) {
    ($this->signIn)();

    ($this->change)(['password' => $password, 'password_confirmation' => $password])
        ->assertStatus(422)
        ->assertJsonPath('errors.password.0.code', 'password_like_login');
})->with(['01012345678', '+201012345678', '201012345678']);

it('refuses a password that is the username, in any case', function () {
    $this->user->update(['username' => 'hany.kamal']);
    $this->browser->send('POST', '/api/auth/login', ['login' => 'hany.kamal', 'password' => 'secret-pass'])->assertOk();

    ($this->change)(['password' => 'HANY.KAMAL', 'password_confirmation' => 'HANY.KAMAL'])
        ->assertStatus(422)
        ->assertJsonPath('errors.password.0.code', 'password_like_login');
});

it('applies the same rules to a manager\'s reset', function () {
    $admin = User::factory()->owner()->create();
    $url = $this->tenantUrl("/api/users/{$this->user->id}/password");

    $this->actingAs($admin, 'sanctum')->putJson($url, ['password' => 'short'])
        ->assertStatus(422)->assertJsonPath('errors.password.0.code', 'min');
    $this->putJson($url, ['password' => 'hany1234'])->assertNoContent();
    $this->user->update(['username' => 'hanyhany']);
    $this->putJson($url, ['password' => 'HanyHany'])
        ->assertStatus(422)->assertJsonPath('errors.password.0.code', 'password_like_login');
    $this->putJson($url, ['password' => '010 1234 5678'])
        ->assertStatus(422)->assertJsonPath('errors.password.0.code', 'password_like_login');
});

it('is set by a manager\'s reset and the person is sent to choose their own', function () {
    $admin = User::factory()->owner()->create();
    $this->actingAs($admin, 'sanctum')
        ->putJson($this->tenantUrl("/api/users/{$this->user->id}/password"), ['password' => 'given-pass'])
        ->assertNoContent();

    expect($this->user->fresh()->must_change_password)->toBeTrue();

    $this->browser->send('POST', '/api/auth/login', ['login' => 'hany', 'password' => 'given-pass'])
        ->assertOk()
        ->assertJsonPath('data.must_change_password', true);
    $this->browser->send('GET', '/api/dashboard')->assertForbidden();
    ($this->change)(['current_password' => 'given-pass'])->assertNoContent();
    $this->browser->send('GET', '/api/dashboard')->assertOk();
});

it('is set on a person a manager creates', function () {
    $admin = User::factory()->owner()->create();

    $this->actingAs($admin, 'sanctum')->postJson($this->tenantUrl('/api/users'), [
        'name' => 'New', 'username' => 'newcomer', 'password' => 'given-pass',
        'role_id' => $this->user->role_id, 'branch_ids' => [$this->branch->id],
        'permissions_grant' => [], 'permissions_deny' => [],
    ])->assertCreated()->assertJsonPath('data.must_change_password', true);

    $this->browser->send('POST', '/api/auth/login', ['login' => 'newcomer', 'password' => 'given-pass'])
        ->assertOk()
        ->assertJsonPath('data.must_change_password', true);
});

it('applies the password rules to a new person', function (string $password) {
    $admin = User::factory()->owner()->create();

    $this->actingAs($admin, 'sanctum')->postJson($this->tenantUrl('/api/users'), [
        'name' => 'New', 'username' => 'newcomer', 'phone' => '01098765432', 'password' => $password,
        'role_id' => $this->user->role_id, 'branch_ids' => [$this->branch->id],
        'permissions_grant' => [], 'permissions_deny' => [],
    ])->assertStatus(422)->assertJsonPath('errors.password.0.code', 'password_like_login');
})->with(['NewComer', '01098765432', '+201098765432']);

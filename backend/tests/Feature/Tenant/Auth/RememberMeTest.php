<?php

declare(strict_types=1);

use App\Modules\Auth\Actions\ResetPasswordByLogin;
use App\Modules\Auth\Actions\SetUserActive;
use App\Modules\Auth\Data\OperatorPasswordReset;
use App\Modules\Auth\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->owner = User::factory()->owner()->create(['username' => 'boss', 'password' => 'secret-pass']);
    $this->user = User::factory()->owner()->create(['username' => 'dina', 'password' => 'secret-pass']);
    $this->recaller = Auth::guard('web')->getRecallerName();
    $this->browser = fn () => new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $this->signIn = function (array $body = [], string $login = 'dina'): SpaBrowser {
        $browser = ($this->browser)();
        $browser->send('POST', '/api/auth/login', $body + ['login' => $login, 'password' => 'secret-pass'])->assertOk();

        return $browser;
    };
    // A browser that kept the remember cookie and lost its session.
    $this->returns = function (SpaBrowser $from) {
        $browser = ($this->browser)();
        $browser->cookies = [$this->recaller => $from->cookies[$this->recaller]];

        return $browser->send('GET', '/api/auth/me');
    };
});

it('sets the recaller cookie only when asked to', function (array $body) {
    $response = ($this->browser)()->send('POST', '/api/auth/login', $body + ['login' => 'dina', 'password' => 'secret-pass']);

    $response->assertOk()->assertCookieMissing($this->recaller);
})->with([[[]], [['remember' => false]]]);

it('remembers for the configured time', function () {
    $this->freezeSecond();
    config(['auth.guards.web.remember' => 3 * 24 * 60]);

    $cookie = ($this->browser)()
        ->send('POST', '/api/auth/login', ['login' => 'dina', 'password' => 'secret-pass', 'remember' => true])
        ->assertOk()
        ->assertCookieNotExpired($this->recaller)
        ->getCookie($this->recaller, false);

    expect($cookie?->getExpiresTime())->toBe(now()->addDays(3)->getTimestamp())
        ->and($cookie?->isHttpOnly())->toBeTrue();
});

it('defaults to 30 days', function () {
    expect(config('auth.guards.web.remember'))->toBe(30 * 24 * 60);
});

it('refuses a remember value that is not a boolean', function () {
    ($this->browser)()
        ->send('POST', '/api/auth/login', ['login' => 'dina', 'password' => 'secret-pass', 'remember' => 'forever'])
        ->assertStatus(422)
        ->assertJsonPath('errors.remember.0.code', 'boolean');
});

it('signs back in after the session expires, only with the recaller', function () {
    $remembered = ($this->signIn)(['remember' => true]);
    $forgotten = ($this->signIn)();

    $this->travel(3)->hours();

    $forgotten->send('GET', '/api/auth/me')->assertStatus(401);
    $remembered->send('GET', '/api/auth/me')->assertOk()->assertJsonPath('data.id', $this->user->id);
});

it('drops an older recaller when someone signs in without remember me', function () {
    $browser = ($this->signIn)(['remember' => true]);

    $browser->send('POST', '/api/auth/login', ['login' => 'boss', 'password' => 'secret-pass'])
        ->assertOk()
        ->assertCookieExpired($this->recaller);
});

it('refuses an inactive person with a valid recaller', function () {
    $browser = ($this->signIn)(['remember' => true]);
    // Switched off behind the Action's back, so the cookie still matches.
    $this->user->newQuery()->whereKey($this->user->id)->update(['is_active' => false]);

    ($this->returns)($browser)->assertStatus(401);
    expect(DB::table('sessions')->where('user_id', $this->user->id)->count())->toBe(1);
});

it('stops working after an admin resets the password', function () {
    $browser = ($this->signIn)(['remember' => true]);
    ($this->signIn)([], 'boss')
        ->send('PUT', "/api/users/{$this->user->id}/password", ['password' => 'brand-new-pass'])
        ->assertSuccessful();

    ($this->returns)($browser)->assertStatus(401);
});

it('stops working after platform:reset-password', function () {
    $browser = ($this->signIn)(['remember' => true]);

    app(ResetPasswordByLogin::class)->handle(new OperatorPasswordReset('dina', 'brand-new-pass'));

    ($this->returns)($browser)->assertStatus(401);
});

it('stays dead after deactivation, even once switched on again', function () {
    $browser = ($this->signIn)(['remember' => true]);

    app(SetUserActive::class)->handle($this->user, false, $this->owner);
    app(SetUserActive::class)->handle($this->user->fresh(), true, $this->owner);

    ($this->returns)($browser)->assertStatus(401);
});

it('stops working after sign-out', function () {
    $browser = ($this->signIn)(['remember' => true]);
    $copy = clone $browser;

    $browser->send('POST', '/api/auth/logout')->assertNoContent()->assertCookieExpired($this->recaller);

    ($this->returns)($copy)->assertStatus(401);
});

it('keeps only the changing device remembered after an own password change', function () {
    $other = ($this->signIn)(['remember' => true]);
    $mine = ($this->signIn)(['remember' => true]);
    $old = clone $mine;

    $mine->send('PUT', '/api/auth/password', [
        'current_password' => 'secret-pass', 'password' => 'brand-new-pass', 'password_confirmation' => 'brand-new-pass',
    ])->assertNoContent();

    ($this->returns)($other)->assertStatus(401);
    ($this->returns)($old)->assertStatus(401);
    ($this->returns)($mine)->assertOk();
    $mine->send('GET', '/api/auth/me')->assertOk();
    expect(DB::table('sessions')->where('user_id', $this->user->id)->count())->toBeGreaterThan(0);
});

it('does not start remembering a device on an own password change', function () {
    $browser = ($this->signIn)();

    $browser->send('PUT', '/api/auth/password', [
        'current_password' => 'secret-pass', 'password' => 'brand-new-pass', 'password_confirmation' => 'brand-new-pass',
    ])->assertNoContent()->assertCookieMissing($this->recaller);
});

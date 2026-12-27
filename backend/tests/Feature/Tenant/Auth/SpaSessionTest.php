<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Stancl\Tenancy\Middleware\InitializeTenancyByDomain;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    User::factory()->owner()->create(['username' => 'nour', 'password' => 'secret-pass']);
});

it('serves the csrf cookie on a tenant host', function () {
    $this->browser->send('GET', '/sanctum/csrf-cookie')->assertNoContent()->assertCookie('XSRF-TOKEN');
});

it('has no csrf cookie on a central host', function () {
    $this->get('http://localhost/sanctum/csrf-cookie')->assertNotFound();
});

it('runs the whole SPA flow with CSRF enforced', function () {
    // Laravel skips the CSRF check while the environment is "testing".
    $this->app->instance('env', 'local');
    $credentials = ['login' => 'nour', 'password' => 'secret-pass'];

    $this->browser->send('POST', '/api/auth/login', $credentials)
        ->assertStatus(419)
        ->assertJsonPath('errors.auth.0.code', 'csrf_mismatch');

    $this->browser->send('GET', '/sanctum/csrf-cookie')->assertNoContent();
    $this->browser->send('POST', '/api/auth/login', $credentials)->assertOk();
    $this->browser->send('GET', '/api/auth/me')->assertOk()->assertJsonPath('data.username', 'nour');
    $this->browser->send('PUT', '/api/auth/preferences', ['locale' => 'en'])->assertOk();
    $this->browser->send('POST', '/api/auth/logout')->assertNoContent();
    $this->browser->send('GET', '/api/auth/me')->assertStatus(401);
});

it('identifies the tenant before the session starts', function (string $method, string $uri, string $sessionStarter) {
    $route = Route::getRoutes()->match(request()->create($this->tenantUrl($uri), $method));
    $middleware = app('router')->gatherRouteMiddleware($route);

    $tenancy = array_search(InitializeTenancyByDomain::class, $middleware, true);
    $session = array_search($sessionStarter, $middleware, true);

    expect($tenancy)->toBeInt()->and($session)->toBeInt()->and($tenancy)->toBeLessThan($session);
})->with([
    ['GET', '/sanctum/csrf-cookie', StartSession::class],
    ['POST', '/api/auth/login', EnsureFrontendRequestsAreStateful::class],
    ['GET', '/api/auth/me', EnsureFrontendRequestsAreStateful::class],
]);

it('refuses to log in a caller that is not the SPA', function () {
    $this->postJson($this->tenantUrl('/api/auth/login'), ['login' => 'nour', 'password' => 'secret-pass'])
        ->assertStatus(403)
        ->assertJsonPath('errors.auth.0.code', 'forbidden');
});

it('ignores bearer tokens', function () {
    $this->withToken('1|whatever')->getJson($this->tenantUrl('/api/auth/me'))->assertStatus(401);
});

it('answers 401 and not a redirect without an Accept header', function () {
    $this->get($this->tenantUrl('/api/auth/me'))->assertStatus(401)->assertJsonPath('errors.auth.0.code', 'unauthenticated');
});

it('has no language switch route', function () {
    $this->get($this->tenantUrl('/locale/en'))->assertNotFound();
    $this->get('http://localhost/locale/en')->assertNotFound();
});

<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use Best\Blueprint\Tenancy\TenantDomains;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\Support\SpaBrowser;
use Tests\Support\WithoutTenantTransaction;
use Tests\TestCase;

uses(WithoutTenantTransaction::class);

// Nothing is rolled back here: remove what a test wrote to the shared tenant. The second tenant is dropped whole.
afterEach(function () {
    tenancy()->initialize($this->tenant());
    DB::table('settings')->where('key', 'isolation.probe')->delete();

    foreach (['sessions', 'audit_events', 'branch_user', 'users'] as $table) {
        DB::table($table)->delete();
    }
});

/** One request the way production gets it: no tenant chosen before the host is read, none left chosen after. */
function shopRequest(SpaBrowser $browser, string $method, string $path, array $data = []): TestResponse
{
    tenancy()->end();

    try {
        return $browser->send($method, $path, $data);
    } finally {
        tenancy()->end();
    }
}

function shopBrowser(TestCase $test, Tenant $shop): SpaBrowser
{
    $domains = app(TenantDomains::class);
    $browser = new SpaBrowser($test, rtrim($domains->url($domains->forTenant($shop->id), '/'), '/'));
    shopRequest($browser, 'GET', '/sanctum/csrf-cookie')->assertNoContent();

    return $browser;
}

/** @param  array<string, mixed>  $attributes */
function shopOwner(Tenant $shop, array $attributes): User
{
    return $shop->run(fn () => User::factory()->owner()->create($attributes + ['password' => 'secret-pass']));
}

function signedIn(TestCase $test, Tenant $shop, string $username): SpaBrowser
{
    $browser = shopBrowser($test, $shop);
    shopRequest($browser, 'POST', '/api/auth/login', ['login' => $username, 'password' => 'secret-pass'])->assertOk();

    return $browser;
}

it('gives a second tenant its own database and stays on the test tenant', function () {
    DB::table('settings')->insert(['key' => 'isolation.probe', 'value' => '1']);

    $other = $this->secondTenant();

    expect($other->id)->toBe('other')
        ->and(tenant('id'))->toBe('test')
        ->and(DB::connection()->transactionLevel())->toBe(0)
        ->and(DB::table('settings')->where('key', 'isolation.probe')->exists())->toBeTrue()
        ->and($other->run(fn () => DB::table('settings')->where('key', 'isolation.probe')->exists()))->toBeFalse();
});

it('removes the second tenant after the test', function () {
    expect(Tenant::find('other'))->toBeNull()
        ->and(DB::select("show databases like 'blueprint\\_test\\_other'"))->toBe([]);
});

// ShopSessionTest covers a cookie from the second shop on the shared one. Here it goes the other way, against the
// worst case: the other shop has a person with the same id and login.
it('cannot log into tenant B with a tenant A session cookie', function () {
    $other = $this->secondTenant();
    $id = (string) str()->ulid();
    shopOwner($this->tenant(), ['id' => $id, 'username' => 'sara']);
    shopOwner($other, ['id' => $id, 'username' => 'sara', 'password' => 'another-pass']);

    $mine = signedIn($this, $this->tenant(), 'sara');
    $stolen = shopBrowser($this, $other);
    $stolen->cookies = $mine->cookies;

    shopRequest($stolen, 'GET', '/api/auth/me')->assertUnauthorized()->assertJsonPath('errors.auth.0.code', 'unauthenticated');

    // A write is stopped too. CSRF is not checked in tests (in production it refuses first, 419), so this is the sign-in check alone.
    $stolen->cookies = $mine->cookies;
    shopRequest($stolen, 'PUT', '/api/auth/preferences', ['locale' => 'en'])->assertUnauthorized();

    // Nor does the password of one shop open the other.
    shopRequest($stolen, 'POST', '/api/auth/login', ['login' => 'sara', 'password' => 'secret-pass'])
        ->assertStatus(422)
        ->assertJsonPath('errors.login.0.code', 'invalid_credentials');

    expect($other->run(fn () => DB::table('sessions')->whereNotNull('user_id')->count()))->toBe(0)
        ->and($other->run(fn () => User::query()->findOrFail($id)->locale))->toBe('ar');

    shopRequest($mine, 'GET', '/api/auth/me')->assertOk()->assertJsonPath('data.id', $id);
});

it('rejects a remember cookie from tenant A on tenant B', function () {
    $other = $this->secondTenant();
    // The worst case: the same id, login and password hash in both shops.
    $same = ['id' => (string) str()->ulid(), 'username' => 'sara', 'password' => Hash::make('secret-pass')];
    shopOwner($this->tenant(), $same);
    shopOwner($other, $same);

    $mine = shopBrowser($this, $this->tenant());
    $login = shopRequest($mine, 'POST', '/api/auth/login', ['login' => 'sara', 'password' => 'secret-pass', 'remember' => true])
        ->assertOk();
    $name = Auth::guard('web')->getRecallerName();

    // Host-only: a browser never sends it to another shop.
    expect($login->getCookie($name, false)?->getDomain())->toBeNull();

    // And if it is carried there by hand, it signs nobody in.
    $stolen = shopBrowser($this, $other);
    $stolen->cookies[$name] = $mine->cookies[$name];
    shopRequest($stolen, 'GET', '/api/auth/me')->assertUnauthorized();

    expect($other->run(fn () => DB::table('sessions')->whereNotNull('user_id')->count()))->toBe(0);

    // It does work at home, without the session cookie.
    $returning = shopBrowser($this, $this->tenant());
    $returning->cookies = [$name => $mine->cookies[$name]];
    shopRequest($returning, 'GET', '/api/auth/me')->assertOk()->assertJsonPath('data.id', $same['id']);
});

it('does not list tenant A users from tenant B', function () {
    $other = $this->secondTenant();
    $here = shopOwner($this->tenant(), ['username' => 'here', 'name' => 'Only Here']);
    $there = shopOwner($other, ['username' => 'there', 'name' => 'Only There']);

    $a = signedIn($this, $this->tenant(), 'here');
    $b = signedIn($this, $other, 'there');

    shopRequest($b, 'GET', '/api/users')->assertOk()->assertJsonPath('data.*.id', [$there->id]);
    shopRequest($b, 'GET', '/api/users?search=Only+Here')->assertOk()->assertJsonPath('data', []);
    shopRequest($b, 'GET', "/api/users/{$here->id}")->assertNotFound();
    shopRequest($b, 'POST', "/api/users/{$here->id}/deactivate")->assertNotFound();
    shopRequest($a, 'GET', '/api/users')->assertOk()->assertJsonPath('data.*.id', [$here->id]);

    expect($this->tenant()->run(fn () => User::query()->findOrFail($here->id)->is_active))->toBeTrue();
});

it('keeps tenant A cache entries apart from tenant B', function () {
    $other = $this->secondTenant();
    $other->update(['name' => 'Other Optics', 'max_users' => 3]);
    shopOwner($this->tenant(), ['username' => 'here']);
    shopOwner($other, ['username' => 'there']);
    $a = signedIn($this, $this->tenant(), 'here');
    $b = signedIn($this, $other, 'there');
    $mine = $this->tenant()->only(['name', 'max_users']);

    // Both profiles cached, in turn and then read again from the cache.
    foreach ([1, 2] as $round) {
        shopRequest($a, 'GET', '/api/auth/me')
            ->assertJsonPath('data.tenant.name', $mine['name'])
            ->assertJsonPath('data.tenant.max_users', $mine['max_users']);
        shopRequest($b, 'GET', '/api/auth/me')
            ->assertJsonPath('data.tenant.name', 'Other Optics')
            ->assertJsonPath('data.tenant.max_users', 3);
    }

    $cache = app('cache.central')->store();
    expect($cache->get('tenant-profile:test')['name'])->toBe($mine['name'])
        ->and($cache->get('tenant-profile:other')['name'])->toBe('Other Optics');

    // Suspending one shop drops its entry only, and leaves the other writing.
    $other->update(['status' => TenantStatus::Suspended]);
    expect($cache->has('tenant-profile:other'))->toBeFalse()
        ->and($cache->has('tenant-profile:test'))->toBeTrue();

    shopRequest($b, 'PUT', '/api/auth/preferences', ['locale' => 'en'])
        ->assertStatus(402)
        ->assertJsonPath('errors.tenant.0.code', 'tenant_suspended');
    shopRequest($a, 'PUT', '/api/auth/preferences', ['locale' => 'en'])->assertOk();
});

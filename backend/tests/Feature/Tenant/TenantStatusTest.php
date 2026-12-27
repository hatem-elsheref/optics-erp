<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\Support\SpaBrowser;

// The tenant record is central, so the wrapping tenant transaction does not roll these changes back.
$columns = ['name', 'status', 'trial_ends_at', 'max_branches', 'max_users'];

beforeEach(function () use ($columns) {
    $this->original = Tenant::findOrFail('test')->only($columns);

    Route::middleware(['api', 'tenant'])->prefix('api/_probe')->group(function (): void {
        Route::match(['get', 'post', 'put', 'patch', 'delete'], 'thing', fn () => ['data' => 'ok']);
    });
});

afterEach(function () {
    Tenant::findOrFail('test')->update($this->original);
    TenantProfile::forget('test');
});

function setTenant(array $attributes): void
{
    Tenant::findOrFail('test')->update($attributes);
    TenantProfile::forget('test');
}

it('allows writes for an active tenant', function () {
    // A leftover trial date does not matter once the tenant is active.
    setTenant(['status' => TenantStatus::Active, 'trial_ends_at' => now()->subDay()]);

    $this->postJson($this->tenantUrl('/api/_probe/thing'))->assertOk();
});

it('allows writes while the trial is running', function () {
    setTenant(['status' => TenantStatus::Trial, 'trial_ends_at' => now()->addDay()]);

    $this->postJson($this->tenantUrl('/api/_probe/thing'))->assertOk();
});

it('blocks writes with tenant_suspended when suspended', function (string $method) {
    setTenant(['status' => TenantStatus::Suspended]);

    $this->json($method, $this->tenantUrl('/api/_probe/thing'))
        ->assertStatus(402)
        ->assertJsonPath('errors.tenant.0.code', 'tenant_suspended');
})->with(['POST', 'PUT', 'PATCH', 'DELETE']);

it('blocks writes when the trial has ended', function () {
    setTenant(['status' => TenantStatus::Trial, 'trial_ends_at' => now()->subDay()]);

    $this->postJson($this->tenantUrl('/api/_probe/thing'))
        ->assertStatus(402)
        ->assertJsonPath('errors.tenant.0.code', 'tenant_suspended');
});

it('keeps reads open when suspended', function () {
    setTenant(['status' => TenantStatus::Suspended]);

    $this->getJson($this->tenantUrl('/api/_probe/thing'))->assertOk();
    $this->call('HEAD', $this->tenantUrl('/api/_probe/thing'))->assertOk();
});

it('keeps login, logout and own password change open when suspended', function () {
    User::factory()->owner()->create(['username' => 'karim', 'password' => 'secret-pass']);
    $browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    setTenant(['status' => TenantStatus::Suspended]);

    $browser->send('POST', '/api/auth/login', ['login' => 'karim', 'password' => 'secret-pass'])->assertOk();
    $browser->send('PUT', '/api/auth/password', [
        'current_password' => 'secret-pass',
        'password' => 'brand-new-pass',
        'password_confirmation' => 'brand-new-pass',
    ])->assertNoContent();
    // Every other write on the same module stays closed.
    $browser->send('PUT', '/api/auth/preferences', ['locale' => 'en'])->assertStatus(402);

    $browser->send('POST', '/api/auth/logout')->assertNoContent();
});

it('caches the profile until it is forgotten', function () {
    setTenant(['name' => 'Before', 'max_branches' => 3, 'max_users' => 9]);

    expect(TenantProfile::current())
        ->name->toBe('Before')
        ->maxBranches->toBe(3)
        ->maxUsers->toBe(9);

    // Past the model, whose saved hook would forget the profile itself.
    Tenant::query()->whereKey('test')->toBase()->update(['name' => 'After']);
    expect(TenantProfile::current()->name)->toBe('Before');

    TenantProfile::forget('test');
    expect(TenantProfile::current()->name)->toBe('After');
});

it('stores the profile in real central columns', function () {
    setTenant(['name' => 'Columns', 'contact_phone' => '+201001234567']);

    $row = DB::connection(config('tenancy.database.central_connection'))->table('tenants')->where('id', 'test')->first();

    expect($row->name)->toBe('Columns')
        ->and($row->contact_phone)->toBe('+201001234567')
        ->and((int) $row->max_branches)->toBeGreaterThan(0)
        ->and(json_decode($row->data, true))->not->toHaveKeys(['name', 'status', 'created_at', 'updated_at']);

    Tenant::findOrFail('test')->update(['contact_phone' => null]);
});

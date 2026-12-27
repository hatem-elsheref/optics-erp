<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use Best\Blueprint\Tenancy\TenantDomains;
use Illuminate\Support\Facades\DB;
use Tests\Support\SpaBrowser;
use Tests\Support\WithoutTenantTransaction;

// No transaction: these requests start with no tenant chosen, as in production.
uses(WithoutTenantTransaction::class);

it('keeps each session in its own shop, chosen from the host alone', function () {
    $other = $this->secondTenant();
    $domains = app(TenantDomains::class);
    $origin = rtrim($domains->url($domains->forTenant($other->id), '/'), '/');
    $userId = $other->run(fn () => User::factory()->owner()->create(['username' => 'omar', 'password' => 'secret-pass'])->id);
    tenancy()->end();

    $browser = new SpaBrowser($this, $origin);
    $browser->send('GET', '/sanctum/csrf-cookie')->assertNoContent();
    tenancy()->end();
    $browser->send('POST', '/api/auth/login', ['login' => 'omar', 'password' => 'secret-pass'])->assertOk();
    tenancy()->end();
    $browser->send('GET', '/api/auth/me')->assertOk()->assertJsonPath('data.id', $userId);
    tenancy()->end();

    expect($other->run(fn () => DB::table('sessions')->where('user_id', $userId)->count()))->toBe(1);

    // The same cookies on another shop sign nobody in.
    $elsewhere = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $elsewhere->cookies = $browser->cookies;

    try {
        $elsewhere->send('GET', '/api/auth/me')->assertStatus(401);
    } finally {
        // Not rolled back here: remove the anonymous session this left in the shared tenant.
        DB::table('sessions')->delete();
    }
});

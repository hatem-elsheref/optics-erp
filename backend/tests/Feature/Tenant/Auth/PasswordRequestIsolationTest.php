<?php

declare(strict_types=1);

use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use Best\Blueprint\Tenancy\TenantDomains;
use Illuminate\Support\Facades\DB;
use Tests\Support\SpaBrowser;
use Tests\Support\WithoutTenantTransaction;

uses(WithoutTenantTransaction::class);

afterEach(function () {
    tenancy()->initialize($this->tenant());

    foreach (['password_reset_requests', 'sessions', 'audit_events', 'branch_user', 'users'] as $table) {
        DB::table($table)->delete();
    }
});

it('keeps a request in the shop it was asked in', function () {
    $mine = User::factory()->owner()->create(['username' => 'hany']);
    $other = $this->secondTenant();
    $theirs = $other->run(fn () => User::factory()->owner()->create(['username' => 'dina']));

    $domains = app(TenantDomains::class);
    $browser = new SpaBrowser($this, rtrim($domains->url($domains->forTenant($other->id), '/'), '/'));

    tenancy()->end();
    // "hany" exists only in the test shop: asking in the other shop must not reach it.
    $browser->send('POST', '/api/auth/password-requests', ['login' => 'hany'])->assertStatus(202);
    $browser->send('POST', '/api/auth/password-requests', ['login' => 'dina'])->assertStatus(202);
    tenancy()->end();

    expect($other->run(fn () => PasswordResetRequest::query()->pluck('user_id')->all()))->toBe([$theirs->id]);
    tenancy()->initialize($this->tenant());
    expect(PasswordResetRequest::query()->where('user_id', $mine->id)->exists())->toBeFalse();
});

<?php

declare(strict_types=1);

use App\Modules\Platform\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

uses(WithoutTenantTransaction::class);

afterEach(fn () => DB::table('settings')->where('key', 'isolation.probe')->delete());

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

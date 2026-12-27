<?php

declare(strict_types=1);

use Illuminate\Support\Facades\DB;

it('runs inside the reused test tenant', function () {
    expect(tenancy()->initialized)->toBeTrue()
        ->and(tenant('id'))->toBe('test')
        ->and($this->tenant()->id)->toBe('test')
        ->and(DB::connection()->getDatabaseName())->toBe('blueprint_test_test')
        ->and($this->tenantUrl('/api/me'))->toBe('http://test.optics.test:8000/api/me');

    DB::table('settings')->insert(['key' => 'harness.probe', 'value' => '1']);
});

it('keeps the tenant and rolls back the previous test writes', function () {
    expect(tenant('id'))->toBe('test')
        ->and(DB::connection()->transactionLevel())->toBe(1)
        ->and(DB::table('settings')->where('key', 'harness.probe')->exists())->toBeFalse();
});

it('refuses a second tenant while the test is wrapped in a transaction', function () {
    expect(fn () => $this->secondTenant())->toThrow(LogicException::class);
});

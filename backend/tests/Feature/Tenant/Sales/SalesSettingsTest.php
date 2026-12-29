<?php

declare(strict_types=1);

use App\Shared\Settings\Settings;
use Best\Blueprint\Facades\Setting;

it('lets a cashier discount up to 10 % of the subtotal until the shop says otherwise', function () {
    expect(Setting::get(Settings::SALES_MAX_DISCOUNT_PERCENT))->toBe('10')
        ->and(Settings::SALES_MAX_DISCOUNT_PERCENT)->toBe('sales.max_discount_percent');
});

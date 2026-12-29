<?php

use Tests\Support\UsesTenant;
use Tests\TestCase;

require_once __DIR__.'/Support/cash.php';
require_once __DIR__.'/Support/sales.php';
require_once __DIR__.'/Support/stock.php';
require_once __DIR__.'/Support/suppliers.php';
require_once __DIR__.'/Support/transfers.php';

uses(TestCase::class)->in('Feature');

// Tests of tenant code. Central tests live in tests/Feature/Central, without the trait.
uses(UsesTenant::class)->in('Feature/Tenant');

// Timings on a large shop, outside the test suites: `vendor/bin/pest tests/Perf`.
uses(TestCase::class, UsesTenant::class)->in('Perf');

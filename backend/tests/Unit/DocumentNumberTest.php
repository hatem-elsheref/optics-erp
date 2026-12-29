<?php

declare(strict_types=1);

use App\Shared\Documents\DocumentNumber;

it('writes the catalog and stock numbers', function () {
    expect(DocumentNumber::product(2027, 12))->toBe('P-2027-000012')
        ->and(DocumentNumber::variant(123))->toBe('V-0000123')
        ->and(DocumentNumber::adjustment('maadi', 2027, 3))->toBe('ADJ-MAADI-2027-000003');
});

it('writes the supplier, purchase and transfer numbers', function () {
    expect(DocumentNumber::supplier(7))->toBe('S-000007')
        ->and(DocumentNumber::supplier(1234567))->toBe('S-1234567')
        ->and(DocumentNumber::receipt('maadi', 2027, 1))->toBe('GRN-MAADI-2027-000001')
        ->and(DocumentNumber::supplierReturn('maadi', 2027, 2))->toBe('SR-MAADI-2027-000002')
        ->and(DocumentNumber::payment('maadi', 2027, 3))->toBe('SP-MAADI-2027-000003')
        ->and(DocumentNumber::transfer('wh', 2027, 4))->toBe('TR-WH-2027-000004');
});

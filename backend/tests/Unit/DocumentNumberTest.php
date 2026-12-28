<?php

declare(strict_types=1);

use App\Shared\Documents\DocumentNumber;

it('writes the catalog and stock numbers', function () {
    expect(DocumentNumber::product(2027, 12))->toBe('P-2027-000012')
        ->and(DocumentNumber::variant(123))->toBe('V-0000123')
        ->and(DocumentNumber::adjustment('maadi', 2027, 3))->toBe('ADJ-MAADI-2027-000003');
});

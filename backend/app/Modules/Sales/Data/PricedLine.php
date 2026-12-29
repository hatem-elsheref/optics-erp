<?php

declare(strict_types=1);

namespace App\Modules\Sales\Data;

/**
 * One invoice line as priced by PriceInvoice; every amount 2 places, VAT included. `key` is the caller's, given back so
 * the line can be matched to what it came from.
 */
final readonly class PricedLine
{
    /**
     * @param  string  $gross  unit price × quantity
     * @param  string  $discountShare  its part of the header discount
     * @param  string  $netTotal  gross − share: what the customer pays for the line
     * @param  string  $vat  the VAT inside the net total
     */
    public function __construct(
        public int $key,
        public string $gross,
        public string $discountShare,
        public string $netTotal,
        public string $vat,
    ) {}
}

<?php

declare(strict_types=1);

namespace App\Modules\Sales\Data;

/**
 * An invoice's totals as priced by PriceInvoice, 2 places, VAT included: subtotal = Σ gross, total = subtotal − discount
 * = Σ net, discount = Σ shares, vat = Σ line VAT.
 */
final readonly class PricedInvoice
{
    /** @param  list<PricedLine>  $lines  in the order given */
    public function __construct(
        public string $subtotal,
        public string $discount,
        public string $vat,
        public string $total,
        public array $lines,
    ) {}
}

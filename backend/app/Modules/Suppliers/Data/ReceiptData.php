<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use Carbon\CarbonImmutable;

/** A draft receipt as entered: the whole document, which replaces what a draft held. */
final readonly class ReceiptData
{
    /**
     * @param  CarbonImmutable  $receivedOn  the day in Africa/Cairo
     * @param  string  $discount  2 places, 0 up to the subtotal
     * @param  string  $tax  2 places, not part of any cost
     * @param  list<ReceiptLineData>  $lines
     */
    public function __construct(
        public string $supplierId,
        public ?string $supplierInvoiceNo,
        public ?CarbonImmutable $supplierInvoiceDate,
        public CarbonImmutable $receivedOn,
        public string $discount,
        public string $tax,
        public ?string $note,
        public array $lines,
    ) {}
}

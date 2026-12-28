<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\Ean13;
use Carbon\CarbonImmutable;

/**
 * The shop's next own barcode, passing over any a supplier's code already took. Call inside the transaction that saves
 * the variant.
 */
final class NextBarcode
{
    public function __construct(private readonly AllocateDocumentNumber $numbers) {}

    /** @param  array<string, mixed>  $reserved  barcodes about to be saved, as keys */
    public function handle(array $reserved = []): string
    {
        do {
            // Sequences are kept per year: always the same one.
            $barcode = Ean13::fromSequence($this->numbers->handle('barcode', CarbonImmutable::create(2000), shopWide: true));
        } while (isset($reserved[$barcode]) || ProductVariant::query()->where('barcode', $barcode)->exists());

        return $barcode;
    }
}

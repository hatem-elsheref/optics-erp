<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\Ean13;
use Carbon\CarbonImmutable;

/**
 * The shop's next own barcodes, passing over any a supplier's code already took. Call inside the transaction that saves
 * the variants.
 */
final class NextBarcode
{
    public function __construct(private readonly AllocateDocumentNumber $numbers) {}

    /**
     * @param  array<string, mixed>  $reserved  barcodes about to be saved, as keys
     * @return list<string> `count` free barcodes: one block of numbers, plus one for each round that met a taken one
     */
    public function block(int $count, array $reserved = []): array
    {
        $barcodes = [];

        while (($missing = $count - count($barcodes)) > 0) {
            // Sequences are kept per year: always the same one.
            $first = $this->numbers->reserve('barcode', CarbonImmutable::create(2000), true, $missing);
            $codes = array_map(Ean13::fromSequence(...), range($first, $first + $missing - 1));
            $taken = $reserved + ProductVariant::query()->whereIn('barcode', $codes)->pluck('barcode')->flip()->all();

            foreach ($codes as $code) {
                if (! isset($taken[$code])) {
                    $barcodes[] = $code;
                }
            }
        }

        return $barcodes;
    }
}

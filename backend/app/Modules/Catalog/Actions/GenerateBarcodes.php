<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Enums\BarcodeSource;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\BarcodeRace;
use App\Modules\Catalog\Support\NextBarcode;
use App\Shared\Http\ApiError;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Gives the shop's own barcode to every variant without one, of one product or of all. Archived variants and products
 * are left alone.
 */
final class GenerateBarcodes
{
    public function __construct(
        private readonly NextBarcode $nextBarcode,
        private readonly RecordAudit $audit,
    ) {}

    /** @return int how many got one */
    public function handle(?string $productId): int
    {
        return BarcodeRace::retry(fn (): int => DB::transaction(fn (): int => $this->generate($productId), attempts: 3));
    }

    private function generate(?string $productId): int
    {
        $product = $productId === null ? null : Product::query()->lockForUpdate()->findOrFail($productId);

        if ($product !== null && $product->archived_at !== null) {
            ApiError::make('product_id', 'product_archived');
        }

        $variants = ProductVariant::query()
            ->whereNull('barcode')
            ->whereNull('archived_at')
            ->when(
                $product,
                fn (Builder $query, Product $product) => $query->where('product_id', $product->id),
                fn (Builder $query) => $query->whereHas('product', fn (Builder $products) => $products->whereNull('archived_at')),
            )
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        $count = $variants->count();
        $barcodes = $this->nextBarcode->block($count);

        foreach ($variants->values() as $i => $variant) {
            $variant->update(['barcode' => $barcodes[$i], 'barcode_source' => BarcodeSource::Generated]);
        }

        if ($count > 0) {
            $this->audit->handle(new AuditEntry(
                event: 'barcodes.generated',
                subject: $product,
                subjectLabel: $product?->name,
                data: ['count' => $count],
            ));
        }

        return $count;
    }
}

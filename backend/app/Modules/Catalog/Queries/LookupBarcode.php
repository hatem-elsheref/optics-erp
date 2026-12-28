<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\StockTable;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\Ean13;
use Illuminate\Support\Facades\DB;

/**
 * The one variant a scanned or typed barcode names, archived ones too, and how many the current branch holds (none
 * without a branch, or before there are stock levels).
 */
final class LookupBarcode
{
    public function __construct(
        private readonly CurrentBranch $branch,
        private readonly StockTable $stockTable,
    ) {}

    /** @return array{variant: ProductVariant, quantity_here: int}|null null when no variant has it */
    public function handle(string $raw): ?array
    {
        $barcode = Ean13::normalise($raw);
        $variant = $barcode === null
            ? null
            : ProductVariant::query()->with('product.brand:id,name')->where('barcode', $barcode)->first();

        if ($variant === null) {
            return null;
        }

        $quantity = 0;

        if ($this->branch->has() && $this->stockTable->exists()) {
            // A raw query: it narrows to the branch itself.
            $quantity = (int) DB::table('stock_levels')
                ->where('branch_id', $this->branch->id())
                ->where('variant_id', $variant->id)
                ->sum('quantity');
        }

        return ['variant' => $variant, 'quantity_here' => $quantity];
    }
}

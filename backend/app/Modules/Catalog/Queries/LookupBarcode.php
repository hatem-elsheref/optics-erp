<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\Ean13;
use Illuminate\Support\Facades\DB;

/**
 * The one variant a scanned or typed barcode names, archived ones too, how many the current branch holds and on which
 * shelf (none and null without a branch).
 */
final class LookupBarcode
{
    public function __construct(private readonly CurrentBranch $branch) {}

    /** @return array{variant: ProductVariant, quantity_here: int, location_here: string|null}|null null when no variant has it */
    public function handle(string $raw): ?array
    {
        $barcode = Ean13::normalise($raw);
        $variant = $barcode === null
            ? null
            : ProductVariant::query()->with('product.brand:id,name')->where('barcode', $barcode)->first();

        if ($variant === null) {
            return null;
        }

        $level = null;

        if ($this->branch->has()) {
            // A raw query: it narrows to the branch itself. One level per branch and variant (the key).
            $level = DB::table('stock_levels')
                ->where('branch_id', $this->branch->id())
                ->where('variant_id', $variant->id)
                ->first(['quantity', 'location']);
        }

        return [
            'variant' => $variant,
            'quantity_here' => (int) ($level->quantity ?? 0),
            'location_here' => $level->location ?? null,
        ];
    }
}

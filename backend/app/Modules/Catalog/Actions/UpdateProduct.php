<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\ProductData;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Support\ProductAudit;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Changes the fields sent. Once a product has variants its kind stays, and it cannot become ordered (`prohibited`).
 * A change of kind drops what only the old kind had. Whoever adds variants must lock the product row first, as here.
 */
final class UpdateProduct
{
    public function __construct(
        private readonly AddDefaultVariant $defaultVariant,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Product $product, ProductData $data): Product
    {
        return DB::transaction(function () use ($product, $data): Product {
            // Read again under lock, so "before" in the trail is what this write replaces.
            $product = Product::query()->lockForUpdate()->findOrFail($product->id);
            $before = ProductAudit::values($product);
            $hasVariants = $product->variants()->lockForUpdate()->exists();
            $product->fill($data->values);
            $kindChanged = $product->isDirty('kind');

            if ($hasVariants && $kindChanged) {
                ApiError::make('kind', 'prohibited');
            }

            if ($hasVariants && $product->isDirty('stock_mode') && $product->stock_mode === StockMode::Ordered) {
                ApiError::make('stock_mode', 'prohibited');
            }

            if ($kindChanged) {
                $this->dropOtherKinds($product);
            }

            $product->save();
            $after = ProductAudit::values($product);
            $changed = array_values(array_filter(ProductData::FIELDS, fn (string $field) => $before[$field] !== $after[$field]));

            if ($changed !== []) {
                $this->audit->handle(new AuditEntry(
                    event: 'product.updated',
                    subject: $product,
                    subjectLabel: $product->name,
                    data: [
                        'before' => array_intersect_key($before, array_flip($changed)),
                        'after' => array_intersect_key($after, array_flip($changed)),
                    ],
                ));
            }

            if ($kindChanged) {
                $this->defaultVariant->handle($product);
            }

            return $product;
        }, attempts: 3);
    }

    private function dropOtherKinds(Product $product): void
    {
        foreach (array_diff(ProductData::kindFields(), ProductData::fieldsOf($product->kind)) as $field) {
            $product->setAttribute($field, null);
        }

        if ($product->kind !== ProductKind::SpectacleLens) {
            $product->stock_mode = StockMode::Stocked;
        }
    }
}

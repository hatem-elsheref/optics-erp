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
use App\Modules\Catalog\Support\RequireBrandForKind;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Changes the fields sent. Once a product has variants its kind stays, and it cannot become ordered (`prohibited`).
 * Fields of other kinds are dropped. Whoever adds variants must lock the product row first, as here.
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

            $this->refuseOtherKinds($product, $data);
            $product->clearOtherKinds();
            RequireBrandForKind::check($product);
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

    /** The request judged these against the kind it saw; the locked row has the last word. */
    private function refuseOtherKinds(Product $product, ProductData $data): void
    {
        foreach (array_diff(ProductData::kindFields(), ProductData::fieldsOf($product->kind)) as $field) {
            if (! in_array($data->values[$field] ?? null, [null, []], true)) {
                ApiError::make($field, 'prohibited');
            }
        }

        $ordered = ($data->values['stock_mode'] ?? null) === StockMode::Ordered->value;

        if ($ordered && $product->kind !== ProductKind::SpectacleLens) {
            ApiError::make('stock_mode', 'in');
        }
    }
}

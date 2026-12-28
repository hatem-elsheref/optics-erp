<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\NewVariantsData;
use App\Modules\Catalog\Enums\BarcodeSource;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\BarcodeRace;
use App\Modules\Catalog\Support\NextBarcode;
use App\Modules\Catalog\Support\NextSku;
use App\Modules\Catalog\Support\VariantSignature;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Adds variants, all or none, each with a barcode: the supplier's, else one of the shop's. A list refuses a variant the
 * product already has (`variant_duplicate`); a generated grid passes over it and counts it. Holds the product row lock,
 * which everything that depends on a product having variants relies on.
 */
final class AddVariants
{
    public const MAX_NEW = 1000;

    public function __construct(
        private readonly NextSku $nextSku,
        private readonly NextBarcode $nextBarcode,
        private readonly RecordAudit $audit,
    ) {}

    /** @return array{created: list<ProductVariant>, skipped: int} */
    public function handle(Product $product, NewVariantsData $data): array
    {
        return BarcodeRace::retry(fn (): array => DB::transaction(fn (): array => $this->add($product->id, $data), attempts: 3));
    }

    /** @return array{created: list<ProductVariant>, skipped: int} */
    private function add(string $productId, NewVariantsData $new): array
    {
        $product = Product::query()->lockForUpdate()->findOrFail($productId);
        $this->refuse($product, $new->kind);

        $taken = $product->variants()->pluck('signature')->flip()->all();
        $adding = [];
        $barcodes = [];
        $skipped = 0;

        foreach ($new->variants as $i => $data) {
            $signature = VariantSignature::for($new->kind, $data->values);

            if (isset($taken[$signature])) {
                if (! $new->fromGrid) {
                    ApiError::make("variants.{$i}", 'variant_duplicate');
                }

                $skipped++;

                continue;
            }

            $barcode = $data->values['barcode'] ?? null;

            if ($barcode !== null) {
                if (isset($barcodes[$barcode]) || ProductVariant::query()->where('barcode', $barcode)->exists()) {
                    ApiError::make("variants.{$i}.barcode", 'barcode_taken');
                }

                $barcodes[$barcode] = true;
            }

            $taken[$signature] = true;
            $adding[] = [...$data->values, 'signature' => $signature];
        }

        if (count($adding) > self::MAX_NEW) {
            ApiError::make($new->fromGrid ? 'grid' : 'variants', 'grid_too_large', ['max' => self::MAX_NEW]);
        }

        $created = [];

        foreach ($adding as $values) {
            $source = isset($values['barcode']) ? BarcodeSource::Supplier : BarcodeSource::Generated;
            $variant = $product->variants()->create([
                ...$values,
                'sku' => $this->nextSku->handle(),
                'barcode' => $values['barcode'] ?? $this->nextBarcode->handle($barcodes),
                'barcode_source' => $source,
            ]);
            $created[] = $variant->setRelation('product', $product);

            if (! $new->fromGrid) {
                $this->audit->handle(new AuditEntry(
                    event: 'variant.created',
                    subject: $variant,
                    subjectLabel: $product->name,
                    data: [
                        'sku' => $variant->sku, 'product_id' => $product->id, 'barcode' => $variant->barcode, 'price' => $variant->price,
                    ],
                ));
            }
        }

        if ($new->fromGrid && $created !== []) {
            $this->audit->handle(new AuditEntry(
                event: 'variants.generated',
                subject: $product,
                subjectLabel: $product->name,
                data: ['count' => count($created)],
            ));
        }

        return ['created' => $created, 'skipped' => $skipped];
    }

    private function refuse(Product $product, ProductKind $kind): void
    {
        // Changed while the request was being validated: what was checked no longer fits.
        if ($product->kind !== $kind) {
            ApiError::make('product', 'try_again', status: 409);
        }

        if ($product->archived_at !== null) {
            ApiError::make('product', 'product_archived');
        }

        if (! $product->isStocked()) {
            ApiError::make('product', 'product_ordered_no_stock');
        }
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\NewVariantsData;
use App\Modules\Catalog\Data\VariantData;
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

    private const CHUNK = 500;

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
        $used = $this->used($new->variants);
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
                if (isset($barcodes[$barcode]) || isset($used[$barcode])) {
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

        $created = $this->insert($product, $adding, $barcodes);

        if ($created !== []) {
            $this->audit->handle(new AuditEntry(
                event: 'variants.generated',
                subject: $product,
                subjectLabel: $product->name,
                data: ['count' => count($created)],
            ));
        }

        return ['created' => $created, 'skipped' => $skipped];
    }

    /**
     * Which of the supplied barcodes a variant of any product already has, read at once.
     *
     * @param  list<VariantData>  $variants
     * @return array<string, mixed> them, as keys
     */
    private function used(array $variants): array
    {
        $supplied = array_filter(array_map(static fn (VariantData $data) => $data->values['barcode'] ?? null, $variants));

        if ($supplied === []) {
            return [];
        }

        return ProductVariant::query()->whereIn('barcode', array_values($supplied))->pluck('barcode')->flip()->all();
    }

    /**
     * Numbers are taken in one block and rows written many at a time: a full grid costs a handful of queries.
     *
     * @param  list<array<string, mixed>>  $adding
     * @param  array<string, mixed>  $supplied  barcodes among them, as keys
     * @return list<ProductVariant>
     */
    private function insert(Product $product, array $adding, array $supplied): array
    {
        if ($adding === []) {
            return [];
        }

        $skus = $this->nextSku->block(count($adding));
        $missing = count($adding) - count($supplied);
        $generated = $missing === 0 ? [] : $this->nextBarcode->block($missing, $supplied);
        // Rows written together must name the same columns.
        $blank = array_fill_keys((new ProductVariant)->getFillable(), null);
        $created = [];
        $next = 0;

        foreach ($adding as $i => $values) {
            $barcode = $values['barcode'] ?? null;
            $variant = new ProductVariant([
                ...$blank,
                ...$values,
                'product_id' => $product->id,
                'sku' => $skus[$i],
                'barcode' => $barcode ?? $generated[$next++],
                'barcode_source' => $barcode === null ? BarcodeSource::Generated : BarcodeSource::Supplier,
            ]);
            $variant->setAttribute('id', $variant->newUniqueId());
            $variant->updateTimestamps();
            $created[] = $variant;
        }

        foreach (array_chunk($created, self::CHUNK) as $chunk) {
            ProductVariant::query()->insert(array_map(static fn (ProductVariant $variant) => $variant->getAttributes(), $chunk));
        }

        foreach ($created as $variant) {
            $variant->exists = true;
            $variant->syncOriginal()->setRelation('product', $product);
        }

        return $created;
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

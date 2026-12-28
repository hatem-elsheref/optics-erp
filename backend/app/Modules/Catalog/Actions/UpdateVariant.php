<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\VariantData;
use App\Modules\Catalog\Enums\BarcodeSource;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\BarcodeRace;
use App\Modules\Catalog\Support\VariantSignature;
use App\Shared\Http\ApiError;
use BackedEnum;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Changes the fields sent. A change of colour, size or size label must not make it another variant of the product
 * (`variant_duplicate`); a barcode typed in is a supplier's. Archiving is recorded as its own event. On an archived
 * product only archiving is taken (`product_archived`).
 */
final class UpdateVariant
{
    private const AUDITED = ['price', 'reorder_point', 'barcode', 'barcode_source', ...VariantData::EDITABLE];

    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(ProductVariant $variant, VariantData $data): ProductVariant
    {
        return BarcodeRace::retry(fn (): ProductVariant => DB::transaction(
            fn (): ProductVariant => $this->update($variant, $data),
            attempts: 3,
        ));
    }

    private function update(ProductVariant $variant, VariantData $data): ProductVariant
    {
        // The product first, as whoever adds variants: two writes cannot end up with one signature.
        $product = Product::query()->lockForUpdate()->findOrFail($variant->product_id);
        $variant = ProductVariant::query()->lockForUpdate()->findOrFail($variant->id)->setRelation('product', $product);
        // Nothing of an archived product changes; a variant of it can still be archived.
        if ($product->archived_at !== null && $data->values !== ['archived' => true]) {
            ApiError::make('product', 'product_archived');
        }

        $before = $this->values($variant);
        $wasArchived = $variant->archived_at !== null;

        $variant->fill(array_diff_key($data->values, ['archived' => null, 'barcode' => null]));

        if (array_key_exists('barcode', $data->values)) {
            $this->barcode($variant, $data->values['barcode']);
        }

        if ($variant->isDirty(VariantData::EDITABLE)) {
            $this->sign($product, $variant);
        }

        $archived = $data->values['archived'] ?? $wasArchived;

        if ($archived !== $wasArchived) {
            $variant->archived_at = $archived ? CarbonImmutable::now() : null;
        }

        $variant->save();
        $this->record($product, $variant, $before, $wasArchived);

        return $variant;
    }

    private function barcode(ProductVariant $variant, ?string $barcode): void
    {
        if ($barcode === $variant->barcode) {
            return;
        }

        if ($barcode !== null && ProductVariant::query()->where('barcode', $barcode)->exists()) {
            ApiError::make('barcode', 'barcode_taken');
        }

        $variant->barcode = $barcode;
        $variant->barcode_source = $barcode === null ? null : BarcodeSource::Supplier;
    }

    private function sign(Product $product, ProductVariant $variant): void
    {
        $frame = in_array($product->kind, [ProductKind::Frame, ProductKind::Sunglasses], true);

        if ($frame && $variant->color_name === null && $variant->color_code === null && $variant->eye_size === null) {
            ApiError::make('color_name', 'required');
        }

        $variant->signature = VariantSignature::for($product->kind, $variant->only(VariantData::EDITABLE));

        if ($variant->isDirty('signature')
            && $product->variants()->whereKeyNot($variant->id)->where('signature', $variant->signature)->exists()) {
            ApiError::make('variant', 'variant_duplicate');
        }
    }

    /** @param  array<string, mixed>  $before */
    private function record(Product $product, ProductVariant $variant, array $before, bool $wasArchived): void
    {
        $after = $this->values($variant);
        $changed = array_flip(array_filter(self::AUDITED, fn (string $field) => $before[$field] !== $after[$field]));
        $before = array_intersect_key($before, $changed);
        $after = array_intersect_key($after, $changed);
        $isArchived = $variant->archived_at !== null;

        if ($wasArchived && ! $isArchived) {
            $before['archived'] = true;
            $after['archived'] = false;
        }

        if ($after !== []) {
            $this->audit->handle(new AuditEntry(
                event: 'variant.updated',
                subject: $variant,
                subjectLabel: $product->name,
                data: ['sku' => $variant->sku, 'before' => $before, 'after' => $after],
            ));
        }

        if ($isArchived && ! $wasArchived) {
            $this->audit->handle(new AuditEntry(
                event: 'variant.archived',
                subject: $variant,
                subjectLabel: $product->name,
                data: ['sku' => $variant->sku],
            ));
        }
    }

    /** @return array<string, mixed> */
    private function values(ProductVariant $variant): array
    {
        $values = [];

        foreach (self::AUDITED as $field) {
            $value = $variant->getAttribute($field);
            $values[$field] = $value instanceof BackedEnum ? $value->value : $value;
        }

        return $values;
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Support\VariantSignature;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * A solution or accessory is one thing until told otherwise: without a variant it could not be stocked. Other kinds get
 * none. The product must not yet have variants; called inside the transaction that saves it, so the two stand or fall
 * together.
 */
final class AddDefaultVariant
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Product $product): void
    {
        if (! in_array($product->kind, [ProductKind::Solution, ProductKind::Accessory], true)) {
            return;
        }

        DB::transaction(function () use ($product): void {
            // One SKU sequence for the shop's whole life: always the same year.
            $sku = DocumentNumber::variant($this->numbers->handle('variant', CarbonImmutable::create(2000), shopWide: true));
            $variant = $product->variants()->create(['sku' => $sku, 'signature' => VariantSignature::for($product->kind, [])]);

            $this->audit->handle(new AuditEntry(
                event: 'variant.created',
                subject: $variant,
                subjectLabel: $product->name,
                data: ['sku' => $sku, 'product_id' => $product->id],
            ));
        });
    }
}

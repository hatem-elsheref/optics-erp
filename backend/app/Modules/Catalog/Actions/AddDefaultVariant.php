<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Support\NextSku;
use App\Modules\Catalog\Support\VariantSignature;
use Illuminate\Support\Facades\DB;

/**
 * A solution or accessory is one thing until told otherwise: without a variant it could not be stocked. Other kinds get
 * none. The product must not yet have variants; called inside the transaction that saves it, so the two stand or fall
 * together.
 */
final class AddDefaultVariant
{
    public function __construct(
        private readonly NextSku $nextSku,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Product $product): void
    {
        if (! in_array($product->kind, [ProductKind::Solution, ProductKind::Accessory], true)) {
            return;
        }

        DB::transaction(function () use ($product): void {
            $sku = $this->nextSku->handle();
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

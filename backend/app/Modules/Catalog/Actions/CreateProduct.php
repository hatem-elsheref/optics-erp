<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\ProductData;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Support\ProductAudit;
use App\Modules\Catalog\Support\RequireBrandForKind;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** A new product, numbered in the shop-wide sequence of the Cairo year. */
final class CreateProduct
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly AddDefaultVariant $defaultVariant,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(ProductData $data): Product
    {
        return DB::transaction(function () use ($data): Product {
            $today = CarbonImmutable::now('Africa/Cairo');
            // Built inside: a retried attempt must insert afresh.
            $product = new Product($data->values);
            $product->clearOtherKinds();
            RequireBrandForKind::check($product);
            $product->code = DocumentNumber::product($today->year, $this->numbers->handle('product', $today, shopWide: true));
            $product->save();

            $this->audit->handle(new AuditEntry(
                event: 'product.created',
                subject: $product,
                subjectLabel: $product->name,
                data: ['code' => $product->code, ...ProductAudit::values($product)],
            ));

            $this->defaultVariant->handle($product);

            return $product;
        }, attempts: 3);
    }
}

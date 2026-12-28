<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Models\Product;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Hides a product from the list; nothing is deleted. Archiving an archived one changes and records nothing. */
final class ArchiveProduct
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Product $product): Product
    {
        return DB::transaction(function () use ($product): Product {
            $product = Product::query()->lockForUpdate()->findOrFail($product->id);

            if ($product->archived_at !== null) {
                return $product;
            }

            $product->update(['archived_at' => CarbonImmutable::now()]);

            $this->audit->handle(new AuditEntry(event: 'product.archived', subject: $product, subjectLabel: $product->name));

            return $product;
        }, attempts: 3);
    }
}

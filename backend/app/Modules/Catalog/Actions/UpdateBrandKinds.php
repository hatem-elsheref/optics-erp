<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\BrandData;
use App\Modules\Catalog\Data\BrandKindsData;
use App\Modules\Catalog\Models\Brand;
use Illuminate\Support\Facades\DB;

/**
 * Replaces the kinds a brand is for. Products that already carry it keep it until their brand or kind changes. Holds
 * the brand row, which a product save reads with a shared lock, so neither judges the kinds the other is changing.
 */
final class UpdateBrandKinds
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Brand $brand, BrandKindsData $data): Brand
    {
        $after = BrandData::values($data->kinds);

        return DB::transaction(function () use ($brand, $after): Brand {
            $brand = Brand::query()->withKinds()->lockForUpdate()->findOrFail($brand->id);
            $before = $brand->kinds();

            if ($before === $after) {
                return $brand;
            }

            DB::table('brand_kinds')->where('brand_id', $brand->id)->delete();
            DB::table('brand_kinds')->insert(array_map(fn (string $kind) => ['brand_id' => $brand->id, 'kind' => $kind], $after));
            $brand->kinds_list = implode(',', $after);

            $this->audit->handle(new AuditEntry(
                event: 'brand.updated',
                subject: $brand,
                subjectLabel: $brand->name,
                data: ['before' => ['kinds' => $before], 'after' => ['kinds' => $after]],
            ));

            return $brand;
        }, attempts: 3);
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Data\BrandData;
use App\Modules\Catalog\Models\Brand;
use App\Shared\Http\ApiError;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/** A new brand with its kinds. Two people adding the same one at once: the second gets `unique`, as the request would say. */
final class CreateBrand
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(BrandData $data): Brand
    {
        $kinds = BrandData::values($data->kinds);

        try {
            return DB::transaction(function () use ($data, $kinds): Brand {
                $brand = Brand::query()->create(['name' => $data->name]);
                DB::table('brand_kinds')->insert(array_map(fn (string $kind) => ['brand_id' => $brand->id, 'kind' => $kind], $kinds));
                $brand->kinds_list = implode(',', $kinds);

                $this->audit->handle(new AuditEntry(
                    event: 'brand.created',
                    subject: $brand,
                    subjectLabel: $brand->name,
                    data: ['kinds' => $kinds],
                ));

                return $brand;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            ApiError::make('name', 'unique');
        }
    }
}

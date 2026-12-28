<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Models\Brand;
use App\Shared\Http\ApiError;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/** A new brand. Two people adding the same one at once: the second gets `unique`, as the request would say. */
final class CreateBrand
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(string $name): Brand
    {
        try {
            return DB::transaction(function () use ($name): Brand {
                $brand = Brand::query()->create(['name' => $name]);

                $this->audit->handle(new AuditEntry(event: 'brand.created', subject: $brand, subjectLabel: $brand->name));

                return $brand;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            ApiError::make('name', 'unique');
        }
    }
}

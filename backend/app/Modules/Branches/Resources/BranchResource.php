<?php

declare(strict_types=1);

namespace App\Modules\Branches\Resources;

use App\Modules\Branches\Models\Branch;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read Branch $resource */
final class BranchResource extends JsonResource
{
    /** @return array{id: string, code: string, name: string, phone: string|null, address: string|null, is_active: bool, kind: string} */
    public function toArray(Request $request): array
    {
        $branch = $this->resource;

        return [
            'id' => $branch->id,
            'code' => $branch->code,
            'name' => $branch->name,
            'phone' => $branch->phone,
            'address' => $branch->address,
            'is_active' => $branch->is_active,
            'kind' => $branch->kind->value,
        ];
    }
}

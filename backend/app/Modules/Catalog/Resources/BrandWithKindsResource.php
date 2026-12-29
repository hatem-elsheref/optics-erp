<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Resources;

use App\Modules\Catalog\Models\Brand;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A brand as its own endpoints give it: with the product kinds it is for (read by `withKinds()`). A product's brand
 * stays the lean BrandResource.
 *
 * @property-read Brand $resource
 */
final class BrandWithKindsResource extends JsonResource
{
    /** @return array{id: string, name: string, kinds: list<string>} */
    public function toArray(Request $request): array
    {
        return ['id' => $this->resource->id, 'name' => $this->resource->name, 'kinds' => $this->resource->kinds()];
    }
}

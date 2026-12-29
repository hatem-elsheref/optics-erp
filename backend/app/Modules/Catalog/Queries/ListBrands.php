<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Brand;
use App\Shared\Database\Like;
use App\Shared\Text\ArabicSearch;
use Illuminate\Database\Eloquent\Collection;

/** Every brand not archived, by name, with its kinds, in one query: the whole list, for a picker. */
final class ListBrands
{
    /** @return Collection<int, Brand> */
    public function handle(?string $search, ?ProductKind $kind = null): Collection
    {
        $brands = Brand::query()->select('brands.id', 'brands.name')->withKinds()->whereNull('archived_at');
        $search = ArabicSearch::normalise($search ?? '');

        if ($search !== '') {
            $brands->where('name_search', 'like', Like::contains($search));
        }

        if ($kind !== null) {
            $brands->whereExists(fn ($query) => $query->selectRaw('1')->from('brand_kinds')
                ->whereColumn('brand_kinds.brand_id', 'brands.id')->where('brand_kinds.kind', $kind->value));
        }

        return $brands->orderBy('name')->orderBy('id')->get();
    }
}

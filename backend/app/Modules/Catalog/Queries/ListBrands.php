<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Models\Brand;
use App\Shared\Database\Like;
use App\Shared\Text\ArabicSearch;
use Illuminate\Database\Eloquent\Collection;

/** Every brand not archived, by name: the whole list, for a picker. */
final class ListBrands
{
    /** @return Collection<int, Brand> */
    public function handle(?string $search): Collection
    {
        $brands = Brand::query()->whereNull('archived_at');
        $search = ArabicSearch::normalise($search ?? '');

        if ($search !== '') {
            $brands->where('name_search', 'like', Like::contains($search));
        }

        return $brands->orderBy('name')->orderBy('id')->get();
    }
}

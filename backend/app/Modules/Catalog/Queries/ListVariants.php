<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Support\Collection;

/** The variants of these ids, archived ones too, in the order asked for; an id that names none is skipped. */
final class ListVariants
{
    /**
     * @param  list<string>  $ids
     * @return Collection<int, ProductVariant>
     */
    public function handle(array $ids): Collection
    {
        $found = ProductVariant::query()->with('product.brand:id,name')->whereKey($ids)->get()->keyBy('id');

        return collect($ids)->unique()->map(fn (string $id) => $found->get($id))->filter()->values();
    }
}

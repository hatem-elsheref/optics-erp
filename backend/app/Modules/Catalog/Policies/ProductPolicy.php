<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Catalog\Models\Product;

/** The catalog, brands included, belongs to the whole shop: whoever may see or manage it does so in every branch. */
final class ProductPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('products.view');
    }

    public function view(User $user, Product $product): bool
    {
        return $user->hasPermission('products.view');
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('products.manage');
    }

    public function update(User $user, Product $product): bool
    {
        return $user->hasPermission('products.manage');
    }

    /** Also restoring. */
    public function archive(User $user, Product $product): bool
    {
        return $user->hasPermission('products.manage');
    }
}

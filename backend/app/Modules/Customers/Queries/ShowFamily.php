<?php

declare(strict_types=1);

namespace App\Modules\Customers\Queries;

use App\Modules\Customers\Models\Family;

/** A family with its members in the order they joined the shop. */
final class ShowFamily
{
    public function handle(Family $family): Family
    {
        return $family->load(['members' => fn ($query) => $query->orderBy('created_at')->orderBy('id')]);
    }
}

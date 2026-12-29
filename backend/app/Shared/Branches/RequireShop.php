<?php

declare(strict_types=1);

namespace App\Shared\Branches;

use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;

/**
 * For writes a warehouse does not take (prescriptions, and sales later): refuses them while the current branch is one.
 * Customers are the shop's, not a branch's, so writing them is not guarded.
 */
final class RequireShop
{
    public function __construct(private readonly CurrentBranch $branch) {}

    /** @throws ApiError `branch_not_shop` */
    public function check(): void
    {
        if ($this->branch->get()->isWarehouse()) {
            ApiError::make('branch', 'branch_not_shop');
        }
    }
}

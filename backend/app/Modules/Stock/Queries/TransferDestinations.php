<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Database\Eloquent\Collection;

/**
 * Where the current branch may send goods: every active branch of the shop but itself, whether or not the sender works
 * there (the destination receives; spec §17.3). By name, then id.
 */
final class TransferDestinations
{
    public function __construct(private readonly CurrentBranch $branch) {}

    /** @return Collection<int, Branch> */
    public function handle(): Collection
    {
        return Branch::query()
            ->where('is_active', true)
            ->whereKeyNot($this->branch->id())
            ->orderBy('name')->orderBy('id')
            ->get(['id', 'code', 'name', 'kind']);
    }
}

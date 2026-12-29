<?php

declare(strict_types=1);

namespace App\Modules\Cash\Queries;

use App\Modules\Cash\Models\CashShift;
use App\Shared\Branching\CurrentBranch;

/** The current branch's open shift, whoever holds it (anyone on duty must know the drawer is taken), or null. */
final class CurrentShift
{
    public function __construct(private readonly CurrentBranch $branch) {}

    public function handle(): ?CashShift
    {
        return CashShift::query()->where('open_branch', $this->branch->id())->with(ShiftReach::PEOPLE)->first();
    }
}

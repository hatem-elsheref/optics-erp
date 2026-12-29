<?php

declare(strict_types=1);

namespace App\Modules\Cash\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Models\CashShift;
use Illuminate\Database\Eloquent\Builder;

/** Which shifts of the branch a person may read: all with `cash.view_all`, else only those they held. */
final class ShiftReach
{
    /** What every shift answer shows beside its own columns. */
    public const PEOPLE = ['branch:id,name,code', 'holder:id,name', 'closer:id,name'];

    /**
     * @param  Builder<CashShift>  $query
     * @return Builder<CashShift>
     */
    public static function of(Builder $query, User $viewer): Builder
    {
        return $viewer->hasPermission('cash.view_all') ? $query : $query->where('holder_id', $viewer->id);
    }
}

<?php

declare(strict_types=1);

namespace App\Shared\Branching;

use App\Modules\Branches\Models\Branch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * For every model with a branch_id column: queries see the current branch only, rows are created in it
 * and stay there.
 * The filter and the checks are Eloquent's: DB::table(), insert()/upsert() and the "quietly" methods skip them, and a
 * bulk query update() is filtered but may still set branch_id.
 */
trait BelongsToBranch
{
    public static function bootBelongsToBranch(): void
    {
        static::addGlobalScope(new BranchScope);

        static::creating(static function (Model $model): void {
            $current = app(CurrentBranch::class)->id();
            $given = $model->getAttribute('branch_id');

            if ($given === null || $given === '') {
                $model->setAttribute('branch_id', $current);
            } elseif ($given !== $current) {
                throw new LogicException('Cannot create a '.$model::class.' for a branch other than the current one.');
            }
        });

        static::updating(static function (Model $model): void {
            if ($model->isDirty('branch_id')) {
                throw new LogicException('Cannot move a '.$model::class.' to another branch.');
            }
        });
    }

    /**
     * Only for Queries that checked a permission such as reports.all_branches.
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    public function scopeAcrossBranches(Builder $query): Builder
    {
        return $query->withoutGlobalScope(BranchScope::class);
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}

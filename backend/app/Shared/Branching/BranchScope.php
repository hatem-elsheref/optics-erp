<?php

declare(strict_types=1);

namespace App\Shared\Branching;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

/** @implements Scope<Model> */
final class BranchScope implements Scope
{
    /**
     * @param  Builder<covariant Model>  $builder
     *
     * @throws MissingBranchContext
     */
    public function apply(Builder $builder, Model $model): void
    {
        $builder->where($model->qualifyColumn('branch_id'), app(CurrentBranch::class)->id());
    }
}

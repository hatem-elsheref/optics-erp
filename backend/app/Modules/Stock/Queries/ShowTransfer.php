<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Stock\Models\StockTransfer;
use Illuminate\Database\Eloquent\Builder;

/** One transfer with its lines, when the viewer may work in either of its branches; 404 for any other. */
final class ShowTransfer
{
    public function handle(string $id, User $viewer): StockTransfer
    {
        $branches = $viewer->allowedBranchIds();

        return StockTransfer::query()
            ->where(fn (Builder $q) => $q->whereIn('from_branch_id', $branches)->orWhereIn('to_branch_id', $branches))
            ->with([
                'fromBranch:id,name,code', 'toBranch:id,name,code',
                'sender:id,name', 'receiver:id,name', 'canceller:id,name',
                'lines.variant.product',
            ])
            ->findOrFail($id);
    }
}

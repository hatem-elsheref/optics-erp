<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use App\Modules\Suppliers\Support\LinkedReturn;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;

/**
 * One receipt with its lines, from any branch: a supplier's account is the shop's (spec §15.1), so whoever may read it
 * opens any receipt on it. Writes still find receipts in the current branch only. Each line also gets
 * `returned_quantity` (units sent back by linked returns, one grouped read, posted receipts only) and `location_here` (its shelf in the
 * current branch, null without one or without a branch; one read).
 */
final class ShowReceipt
{
    public function __construct(private readonly CurrentBranch $branch) {}

    public function handle(string $id): GoodsReceipt
    {
        $receipt = GoodsReceipt::query()->acrossBranches()
            ->with(['supplier:id,code,name', 'branch:id,name,code', 'user:id,name', 'poster:id,name', 'voider:id,name'])
            ->with('lines.variant.product')
            ->findOrFail($id);

        // Only a posted receipt can have returns: a draft has none yet, a void one was refused while it had any.
        $back = $receipt->status === ReceiptStatus::Posted ? LinkedReturn::quantitiesBack($receipt->id) : [];
        $shelves = $this->branch->has()
            ? DB::table('stock_levels')->where('branch_id', $this->branch->id())
                ->whereIn('variant_id', $receipt->lines->pluck('variant_id')->unique()->values()->all())
                ->whereNotNull('location')->pluck('location', 'variant_id')->all()
            : [];

        /** @var GoodsReceiptLine $line */
        foreach ($receipt->lines as $line) {
            $line->setAttribute('returned_quantity', $back[$line->id] ?? 0);
            $line->setAttribute('location_here', $shelves[$line->variant_id] ?? null);
        }

        return $receipt;
    }
}

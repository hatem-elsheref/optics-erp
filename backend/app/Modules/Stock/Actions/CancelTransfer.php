<?php

declare(strict_types=1);

namespace App\Modules\Stock\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Auth\Models\User;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Stock\StockRefusal;
use App\Modules\Stock\Support\Transfers;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;

/**
 * Cancels a transfer the current branch sent (any other: 404) while it is still on the way: a `transfer_cancel` per
 * line puts the goods back at the cost they left at, weighed into the source's average (archived items included).
 * Lock order: the transfer row (`not_in_transit` once received or cancelled), then the source's products and levels.
 */
final class CancelTransfer
{
    public function __construct(
        private readonly CurrentBranch $branch,
        private readonly MoveStock $moveStock,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(string $id, User $actor): StockTransfer
    {
        try {
            return DB::transaction(fn (): StockTransfer => $this->cancel($id, $actor), attempts: 3);
        } catch (StockRefusal $refusal) {
            throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
        }
    }

    private function cancel(string $id, User $actor): StockTransfer
    {
        $branchId = $this->branch->id();
        $transfer = Transfers::lockInTransit($id, 'from_branch_id', $branchId);
        $lines = $transfer->lines()->get();

        $this->moveStock->handle($branchId, Transfers::moves($transfer, $lines, MovementType::TransferCancel));

        $transfer->forceFill(['status' => TransferStatus::Cancelled, 'cancelled_by' => $actor->id, 'cancelled_at' => now()])->save();

        $this->audit->handle(Transfers::audit(
            'cancelled',
            $transfer,
            ['to_branch_id' => $transfer->to_branch_id],
            $lines->count(),
            (int) $lines->sum('quantity'),
        ));

        return $transfer;
    }
}

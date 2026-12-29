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
 * Receives a transfer sent to the current branch (any other: 404), all of it: a `transfer_in` per line at the cost it
 * was sent at, weighed into the destination's average. An archived item still arrives: it already belongs to the shop.
 * A shortage or breakage is an adjustment afterwards. Lock order: the transfer row (`not_in_transit` unless it is
 * still `sent`), then the destination's products and levels (MoveStock). It locks no level of the source.
 */
final class ReceiveTransfer
{
    public function __construct(
        private readonly CurrentBranch $branch,
        private readonly MoveStock $moveStock,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(string $id, User $actor): StockTransfer
    {
        try {
            return DB::transaction(fn (): StockTransfer => $this->receive($id, $actor), attempts: 3);
        } catch (StockRefusal $refusal) {
            throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
        }
    }

    private function receive(string $id, User $actor): StockTransfer
    {
        $branchId = $this->branch->id();
        $transfer = Transfers::lockInTransit($id, 'to_branch_id', $branchId);
        $lines = $transfer->lines()->get();

        $this->moveStock->handle($branchId, Transfers::moves($transfer, $lines, MovementType::TransferIn));

        $transfer->forceFill(['status' => TransferStatus::Received, 'received_by' => $actor->id, 'received_at' => now()])->save();

        $this->audit->handle(Transfers::audit(
            'received',
            $transfer,
            ['from_branch_id' => $transfer->from_branch_id],
            $lines->count(),
            (int) $lines->sum('quantity'),
        ));

        return $transfer;
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Stock\Support;

use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Stock\Models\StockTransferLine;
use App\Shared\Http\ApiError;
use Illuminate\Database\Eloquent\Collection;

/** What sending, receiving and cancelling a transfer share. */
final class Transfers
{
    /**
     * The transfer, locked, as seen from one of its sides (`from_branch_id` or `to_branch_id` = the current branch):
     * any other is 404. The first lock a receipt or a cancel takes, so the second of two waits here and then finds it
     * no longer on the way (`not_in_transit`).
     */
    public static function lockInTransit(string $id, string $side, string $branchId): StockTransfer
    {
        $transfer = StockTransfer::query()->where($side, $branchId)->lockForUpdate()->findOrFail($id);

        if ($transfer->status !== TransferStatus::Sent) {
            ApiError::make('transfer', 'not_in_transit');
        }

        return $transfer;
    }

    /**
     * One move per line, in order, at the cost each line was sent at.
     *
     * @param  Collection<int, StockTransferLine>  $lines
     * @return list<Move>
     */
    public static function moves(StockTransfer $transfer, Collection $lines, MovementType $type): array
    {
        return $lines->values()->map(fn (StockTransferLine $line): Move => new Move(
            variantId: $line->variant_id,
            type: $type,
            quantity: $line->quantity,
            unitCost: $line->unit_cost,
            sourceType: $transfer->getMorphClass(),
            sourceId: $transfer->id,
            note: $transfer->note,
        ))->all();
    }

    /**
     * `stock.transfer_<step>`, seen from both branches.
     *
     * @param  array<string, string>  $other  the other branch, as `from_branch_id` or `to_branch_id`
     */
    public static function audit(string $step, StockTransfer $transfer, array $other, int $lines, int $quantity): AuditEntry
    {
        return new AuditEntry(
            event: 'stock.transfer_'.$step,
            subject: $transfer,
            subjectLabel: $transfer->number,
            data: ['number' => $transfer->number, ...$other, 'lines' => $lines, 'quantity' => $quantity],
            branchIds: [$transfer->from_branch_id, $transfer->to_branch_id],
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Stock\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Data\TransferData;
use App\Modules\Stock\Data\TransferLineData;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Stock\Models\StockTransferLine;
use App\Modules\Stock\StockRefusal;
use App\Modules\Stock\Support\Transfers;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\ClientRef;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Sends goods from the current branch to another active one, all or nothing: a `transfer_out` per line at the source's
 * average, which each line keeps as its cost (refused below zero with `stock_insufficient` on `lines.<i>.quantity`).
 * Numbered in the source's sequence of the sending day's year in Cairo. Lock order: the sequence, the new transfer row,
 * then the source's products and levels (MoveStock). It locks no level of the destination.
 *
 * With a `client_ref` already recorded it sends nothing and answers with that transfer (`ClientRef`: same source,
 * destination and sender, else `unique` on `client_ref`).
 */
final class SendTransfer
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly MoveStock $moveStock,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(TransferData $data, User $actor): StockTransfer
    {
        return ClientRef::once(
            $data->clientRef,
            StockTransfer::class,
            fn (StockTransfer $earlier): bool => $earlier->from_branch_id === $this->branch->id()
                && $earlier->to_branch_id === $data->toBranchId && $earlier->sent_by === $actor->id,
            function () use ($data, $actor): StockTransfer {
                try {
                    return DB::transaction(fn (): StockTransfer => $this->send($data, $actor), attempts: 3);
                } catch (StockRefusal $refusal) {
                    throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
                }
            },
        );
    }

    private function send(TransferData $data, User $actor): StockTransfer
    {
        $from = $this->branch->get();

        if ($data->toBranchId === $from->id) {
            ApiError::make('to_branch_id', 'same_branch');
        }

        if (! Branch::query()->whereKey($data->toBranchId)->where('is_active', true)->exists()) {
            ApiError::make('to_branch_id', 'branch_inactive');
        }

        $now = CarbonImmutable::now();
        $day = $now->setTimezone('Africa/Cairo');

        $transfer = (new StockTransfer)->forceFill([
            'number' => DocumentNumber::transfer($from->code, $day->year, $this->numbers->handle('transfer', $day)),
            'from_branch_id' => $from->id,
            'to_branch_id' => $data->toBranchId,
            'status' => TransferStatus::Sent,
            'note' => $data->note,
            'sent_by' => $actor->id,
            'sent_at' => $now,
            'client_ref' => $data->clientRef,
        ]);
        $transfer->save();

        $movements = $this->moveStock->handle($from->id, array_map(fn (TransferLineData $line): Move => new Move(
            variantId: $line->variantId,
            type: MovementType::TransferOut,
            quantity: $line->quantity,
            unitCost: null,
            sourceType: $transfer->getMorphClass(),
            sourceId: $transfer->id,
            note: $data->note,
        ), $data->lines));

        // After the moves: each line carries the average MoveStock found under the lock.
        $this->insertLines($transfer, $movements);

        $quantity = array_sum(array_map(fn (TransferLineData $line): int => $line->quantity, $data->lines));
        $other = ['to_branch_id' => $transfer->to_branch_id];
        $this->audit->handle(Transfers::audit('sent', $transfer, $other, count($data->lines), $quantity));

        return $transfer;
    }

    /**
     * All at once, one line per movement in the same order (ids made in order, the order they are read back in).
     *
     * @param  list<StockMovement>  $movements
     */
    private function insertLines(StockTransfer $transfer, array $movements): void
    {
        $rows = array_map(static function (StockMovement $movement) use ($transfer): array {
            $line = new StockTransferLine;

            return $line->forceFill([
                'id' => $line->newUniqueId(),
                'stock_transfer_id' => $transfer->id,
                'variant_id' => $movement->variant_id,
                'quantity' => -$movement->quantity,
                'unit_cost' => $movement->unit_cost,
            ])->getAttributes();
        }, $movements);

        foreach (array_chunk($rows, 1000) as $chunk) {
            StockTransferLine::query()->insert($chunk);
        }
    }
}

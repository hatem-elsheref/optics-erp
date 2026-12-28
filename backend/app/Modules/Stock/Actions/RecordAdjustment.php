<?php

declare(strict_types=1);

namespace App\Modules\Stock\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Stock\Data\AdjustmentData;
use App\Modules\Stock\Data\AdjustmentLineData;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockAdjustmentLine;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\StockRefusal;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Illuminate\Support\Facades\DB;

/**
 * Records an adjustment in the current branch and moves the stock at once, all or nothing. Numbered in that branch's
 * sequence of the document date's year. A move refused (`stock_insufficient`, `variant_archived`, `cost_required`, …) is
 * answered on its line.
 */
final class RecordAdjustment
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly MoveStock $moveStock,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(AdjustmentData $data, User $actor): StockAdjustment
    {
        try {
            return DB::transaction(fn (): StockAdjustment => $this->record($data, $actor), attempts: 3);
        } catch (StockRefusal $refusal) {
            // One move per line, in the same order.
            throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
        }
    }

    private function record(AdjustmentData $data, User $actor): StockAdjustment
    {
        $branch = $this->branch->get();
        $year = $data->adjustedOn->year;

        $adjustment = StockAdjustment::query()->create([
            'number' => DocumentNumber::adjustment($branch->code, $year, $this->numbers->handle('adjustment', $data->adjustedOn)),
            'reason' => $data->reason,
            'adjusted_on' => $data->adjustedOn->toDateString(),
            'note' => $data->note,
            'user_id' => $actor->id,
        ]);

        $movements = $this->moveStock->handle($branch->id, array_map(fn (AdjustmentLineData $line): Move => new Move(
            variantId: $line->variantId,
            type: $data->reason->movementType($line->quantity),
            quantity: abs($line->quantity),
            unitCost: $line->unitCost,
            sourceType: $adjustment->getMorphClass(),
            sourceId: $adjustment->id,
            note: $data->note,
        ), $data->lines));

        // After the moves: an inbound line without a cost came in at the average found under the lock.
        $this->insertLines($adjustment, $movements);

        $this->audit->handle(new AuditEntry(
            event: 'stock.adjusted',
            subject: $adjustment,
            subjectLabel: $adjustment->number,
            data: ['number' => $adjustment->number, 'reason' => $data->reason->value, 'lines' => count($data->lines)],
        ));

        return $adjustment;
    }

    /**
     * All at once, one line per movement in the same order, so the level rows are not held for a query per line.
     *
     * @param  list<StockMovement>  $movements
     */
    private function insertLines(StockAdjustment $adjustment, array $movements): void
    {
        $rows = array_map(static function (StockMovement $movement) use ($adjustment): array {
            $line = new StockAdjustmentLine;

            // Ids made in order, which is the order the lines are read back in.
            return $line->forceFill([
                'id' => $line->newUniqueId(),
                'adjustment_id' => $adjustment->id,
                'variant_id' => $movement->variant_id,
                'quantity' => $movement->quantity,
                'unit_cost' => $movement->quantity > 0 ? $movement->unit_cost : null,
            ])->getAttributes();
        }, $movements);

        foreach (array_chunk($rows, 1000) as $chunk) {
            StockAdjustmentLine::query()->insert($chunk);
        }
    }
}

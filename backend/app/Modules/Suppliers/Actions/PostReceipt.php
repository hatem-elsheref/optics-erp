<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\StockRefusal;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Support\DraftReceipts;
use App\Modules\Suppliers\Support\LastPrices;
use App\Modules\Suppliers\Support\NetCost;
use App\Modules\Suppliers\Support\ReceiptMoves;
use App\Modules\Suppliers\Support\SpreadDiscount;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Posts a draft receipt of the current branch, all or nothing: a number `GRN-<BRANCH>-<year of received_on>-…`,
 * `receipt` movements per line at its cost after the header discount (SpreadDiscount, ReceiptMoves: worth exactly
 * subtotal − discount), a `receipt` ledger entry for the total (none for a free receipt), the last price per variant
 * for this supplier, then any payment not yet allocated is put against it (AllocatePayments). Refusals: `not_draft`,
 * `supplier_archived` (field `supplier_id`), and MoveStock's on the line (`lines.<i>.variant_id|quantity`).
 *
 * Locks, in the order of backend CLAUDE.md: the branch's sequence, the supplier, this receipt (it is the supplier's,
 * and every other writer of it holds the supplier first or locks nothing else), products and levels (MoveStock), then
 * the supplier's receipts for allocations.
 */
final class PostReceipt
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly MoveStock $moveStock,
        private readonly PostSupplierEntry $post,
        private readonly AllocatePayments $allocate,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(string $id, User $actor): GoodsReceipt
    {
        // Read first, for the sequence's year and the supplier to lock; checked again under the locks.
        $seen = GoodsReceipt::query()->findOrFail($id);
        DraftReceipts::mustBeDraft($seen);

        try {
            return DB::transaction(fn (): GoodsReceipt => $this->post($seen, $actor), attempts: 3);
        } catch (StockRefusal $refusal) {
            // Moves name their line (ReceiptMoves).
            throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
        }
    }

    private function post(GoodsReceipt $seen, User $actor): GoodsReceipt
    {
        $on = CarbonImmutable::parse($seen->received_on->toDateString(), 'Africa/Cairo');
        $number = $this->numbers->handle('receipt', $on);
        $supplier = Supplier::lockForPosting($seen->supplier_id);
        $receipt = DraftReceipts::lock($seen->id);

        // Edited between the first read and the locks: what was locked may not be what it needs.
        if ($receipt->supplier_id !== $seen->supplier_id || $receipt->received_on->year !== $on->year) {
            ApiError::make('receipt', 'try_again', status: 409);
        }

        if ($supplier->archived_at !== null) {
            ApiError::make('supplier_id', 'supplier_archived');
        }

        // A locking read: the lines as committed now, not as this transaction may have seen them before the lock.
        $lines = GoodsReceiptLine::query()->where('goods_receipt_id', $receipt->id)->orderBy('id')->lockForUpdate()->get();
        $costs = SpreadDiscount::lines(
            $lines->map(fn (GoodsReceiptLine $line): array => ['qty' => $line->quantity, 'unit_cost' => $line->unit_cost])->all(),
            $receipt->discount,
        );

        $this->moveStock->handle($receipt->branch_id, ReceiptMoves::of($receipt, $lines, $costs, MovementType::Receipt));

        $this->setNetCosts($receipt, $lines, $costs);

        $receipt->forceFill([
            'number' => DocumentNumber::receipt($this->branch->get()->code, $on->year, $number),
            'status' => ReceiptStatus::Posted,
            'posted_by' => $actor->id,
            'posted_at' => now(),
        ])->save();

        if (BigDecimal::of($receipt->total)->isPositive()) {
            $this->post->handle(
                $supplier, LedgerType::Receipt, $receipt->total, $on, $receipt->branch_id, $receipt->getMorphClass(), $receipt->id,
            );
        }

        LastPrices::record($supplier->id, $lines, $on);
        $this->allocate->toReceipts($supplier);

        $this->audit->handle(new AuditEntry(
            event: 'receipt.posted',
            subject: $receipt,
            subjectLabel: $receipt->number,
            amountMinor: BigDecimal::of($receipt->total)->multipliedBy(100)->toInt(),
            data: ['number' => $receipt->number, 'supplier_id' => $supplier->id, 'total' => $receipt->total, 'lines' => $lines->count()],
        ));

        return $receipt;
    }

    /**
     * One update for every line, while the receipt is still a draft locked here (GoodsReceiptLine).
     *
     * @param  Collection<int, GoodsReceiptLine>  $lines
     * @param  list<NetCost>  $costs
     */
    private function setNetCosts(GoodsReceipt $receipt, Collection $lines, array $costs): void
    {
        $units = [];
        $odds = [];
        $bindings = ['unit' => [], 'odd' => []];

        foreach ($lines->values() as $i => $line) {
            $units[] = 'when ? then ?';
            $odds[] = 'when ? then ?';
            array_push($bindings['unit'], $line->id, $costs[$i]->unit);
            array_push($bindings['odd'], $line->id, $costs[$i]->odd);
        }

        DB::update(
            'update goods_receipt_lines set net_unit_cost = case id '.implode(' ', $units).' end, '
                .'net_odd_unit_cost = case id '.implode(' ', $odds).' end where goods_receipt_id = ?',
            [...$bindings['unit'], ...$bindings['odd'], $receipt->id],
        );
    }
}

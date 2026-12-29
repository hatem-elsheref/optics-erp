<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\StockRefusal;
use App\Modules\Suppliers\Data\ReturnData;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierReturn;
use App\Modules\Suppliers\Models\SupplierReturnLine;
use App\Modules\Suppliers\Support\Allocations;
use App\Modules\Suppliers\Support\LinkedReturn;
use App\Modules\Suppliers\Support\ReturnPart;
use App\Modules\Suppliers\Support\UnlinkedReturn;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\ClientRef;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Sends goods back to a supplier from the current branch, all or nothing (spec §7.9, §15.3): a number
 * `SR-<BRANCH>-<year of returned_on>-…`, `supplier_return` movements at the goods' own cost (refused below zero:
 * `stock_insufficient` on `lines.<i>.quantity`), and a `return` ledger entry of −total (none when it is worth nothing).
 *
 * Linked to a posted receipt of this supplier and branch (else `exists`; void: `already_void`): units at the receipt's
 * cost (LinkedReturn), at most what is left of them (`return_exceeds_receipt`), dated no earlier than the receipt
 * (`return_before_receipt`); the receipt's `returned` grows, and what it then has paid beyond what it owes goes back to its
 * payments and on to other receipts (AllocatePayments).
 * Unlinked: at the cost entered or the branch's average (UnlinkedReturn), plus the tax entered.
 *
 * Locks (backend CLAUDE.md): the branch's sequence, the supplier, the receipt, products and levels (MoveStock), then
 * the supplier's receipts for allocations.
 *
 * With a `client_ref` already recorded it records nothing and answers with that return (`ClientRef`: same supplier,
 * branch and person, else `unique` on `client_ref`).
 */
final class RecordSupplierReturn
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly MoveStock $moveStock,
        private readonly PostSupplierEntry $post,
        private readonly AllocatePayments $allocate,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(ReturnData $data, User $actor): SupplierReturn
    {
        return ClientRef::once(
            $data->clientRef,
            SupplierReturn::class,
            fn (SupplierReturn $earlier): bool => $earlier->supplier_id === $data->supplierId
                && $earlier->branch_id === $this->branch->id() && $earlier->user_id === $actor->id,
            function () use ($data, $actor): SupplierReturn {
                try {
                    return DB::transaction(fn (): SupplierReturn => $this->record($data, $actor), attempts: 3);
                } catch (StockRefusal $refusal) {
                    throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
                }
            },
        );
    }

    private function record(ReturnData $data, User $actor): SupplierReturn
    {
        $on = CarbonImmutable::parse($data->returnedOn->toDateString(), 'Africa/Cairo');
        $number = $this->numbers->handle('supplier_return', $on);
        $supplier = Supplier::lockForPosting($data->supplierId);
        $receipt = $data->receiptId === null ? null : $this->lockReceipt($data->receiptId, $supplier, $on);

        $return = new SupplierReturn;
        $return->id = $return->newUniqueId();

        if ($receipt !== null) {
            $linked = LinkedReturn::of($receipt);
            $parts = $linked->parts($data->lines);
            $moves = array_merge(...array_map(fn (ReturnPart $p): array => $p->moves($return->id), $parts));
            $this->moveStock->handle($this->branch->id(), $moves);
            $total = $linked->total($parts);
        } else {
            $parts = UnlinkedReturn::parts($this->moveStock, $this->branch->id(), $return->id, $data->lines);
            $total = UnlinkedReturn::total($parts, $data->tax ?? '0');
        }

        $return->forceFill([
            'number' => DocumentNumber::supplierReturn($this->branch->get()->code, $on->year, $number),
            'supplier_id' => $supplier->id,
            'goods_receipt_id' => $receipt?->id,
            'returned_on' => $on->toDateString(),
            'reason' => $data->reason,
            'value' => (string) array_reduce(
                $parts, fn (BigDecimal $sum, ReturnPart $p): BigDecimal => $sum->plus($p->value), BigDecimal::zero(),
            )->toScale(4),
            'tax' => $receipt === null ? (string) BigDecimal::of($data->tax ?? '0')->toScale(2) : null,
            'total' => $total,
            'user_id' => $actor->id,
            'client_ref' => $data->clientRef,
        ])->save();
        $this->insertLines($return, $parts);

        if (BigDecimal::of($total)->isPositive()) {
            $this->post->handle($supplier, LedgerType::Return, '-'.$total, $on, $return->branch_id, $return->getMorphClass(), $return->id);
        }

        if ($receipt !== null) {
            DB::table('goods_receipts')->where('id', $receipt->id)->update(['returned' => DB::raw('returned + '.$total)]);

            if (Allocations::releaseExcess($receipt->id)->isPositive()) {
                $this->allocate->toReceipts($supplier);
            }
        }

        $this->audit->handle(new AuditEntry(
            event: 'supplier_return.created',
            subject: $return,
            subjectLabel: $return->number,
            amountMinor: BigDecimal::of($total)->multipliedBy(100)->toInt(),
            data: ['number' => $return->number, 'supplier_id' => $supplier->id, 'goods_receipt_id' => $receipt?->id,
                'total' => $total, 'lines' => count($data->lines)],
        ));

        return $return;
    }

    /**
     * A posted receipt of this supplier in the current branch, its row locked until the transaction ends; goods cannot
     * go back before they came (`return_before_receipt` on `returned_on`, `params.date` = the receipt's date).
     */
    private function lockReceipt(string $id, Supplier $supplier, CarbonImmutable $on): GoodsReceipt
    {
        $receipt = GoodsReceipt::query()->lockForUpdate()->find(strtolower($id));

        if ($receipt === null || $receipt->supplier_id !== $supplier->id || $receipt->status === ReceiptStatus::Draft) {
            ApiError::make('goods_receipt_id', 'exists');
        }

        if ($receipt->status === ReceiptStatus::Void) {
            ApiError::make('goods_receipt_id', 'already_void');
        }

        if ($on->toDateString() < $receipt->received_on->toDateString()) {
            ApiError::make('returned_on', 'return_before_receipt', ['date' => $receipt->received_on->toDateString()]);
        }

        return $receipt;
    }

    /** @param  list<ReturnPart>  $parts */
    private function insertLines(SupplierReturn $return, array $parts): void
    {
        $rows = array_map(static function (ReturnPart $part) use ($return): array {
            $line = new SupplierReturnLine;

            return $line->forceFill([
                'id' => $line->newUniqueId(),
                'supplier_return_id' => $return->id,
                'goods_receipt_line_id' => $part->receiptLineId,
                'variant_id' => $part->variantId,
                'quantity' => $part->quantity,
                'unit_cost' => $part->unitCost,
                'odd_unit_cost' => $part->oddUnitCost,
                'value' => $part->value,
            ])->getAttributes();
        }, $parts);

        foreach (array_chunk($rows, 1000) as $chunk) {
            SupplierReturnLine::query()->insert($chunk);
        }
    }
}

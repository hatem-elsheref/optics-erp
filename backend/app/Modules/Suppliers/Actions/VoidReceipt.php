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
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Voids a posted receipt of the current branch, all or nothing: a `receipt_void` movement per line at the cost it came
 * in at (refused with `stock_insufficient` on `lines.<i>.quantity` once some of it has left: a supplier return is the
 * way then), a `receipt_void` ledger entry for −total dated today, its variants' last prices worked out again (LastPrices), its
 * payment allocations released (the payments keep their amounts, unallocated) and then put against the supplier's other
 * receipts. `not_draft`, `already_void`, and
 * `receipt_has_returns` once a supplier return is linked to it (spec §15.5: return the rest instead).
 */
final class VoidReceipt
{
    public function __construct(
        private readonly MoveStock $moveStock,
        private readonly PostSupplierEntry $post,
        private readonly AllocatePayments $allocate,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(string $id, string $reason, User $actor): GoodsReceipt
    {
        $seen = GoodsReceipt::query()->findOrFail($id);
        DraftReceipts::mustBePosted($seen);

        try {
            return DB::transaction(fn (): GoodsReceipt => $this->void($seen, $reason, $actor), attempts: 3);
        } catch (StockRefusal $refusal) {
            throw $refusal->forField("lines.{$refusal->move}.{$refusal->field}");
        }
    }

    private function void(GoodsReceipt $seen, string $reason, User $actor): GoodsReceipt
    {
        // A posted receipt's supplier never changes, so the one read first is the one to lock.
        $supplier = Supplier::lockForPosting($seen->supplier_id);
        $receipt = GoodsReceipt::query()->lockForUpdate()->findOrFail($seen->id);
        DraftReceipts::mustBePosted($receipt);

        // Returns lock this receipt before linking to it, so none can arrive after this check.
        if (DB::table('supplier_returns')->where('goods_receipt_id', $receipt->id)->exists()) {
            ApiError::make('receipt', 'receipt_has_returns');
        }

        $lines = $receipt->lines()->get();
        $costs = $lines->map(fn (GoodsReceiptLine $line): NetCost => $line->netCost())->values()->all();
        $this->moveStock->handle($receipt->branch_id, ReceiptMoves::of($receipt, $lines, $costs, MovementType::ReceiptVoid, $reason));

        $today = CarbonImmutable::now('Africa/Cairo')->startOfDay();

        if (BigDecimal::of($receipt->total)->isPositive()) {
            $this->post->handle(
                $supplier,
                LedgerType::ReceiptVoid,
                '-'.$receipt->total,
                $today,
                $receipt->branch_id,
                $receipt->getMorphClass(),
                $receipt->id,
            );
        }

        // Released to their payments, which stay as they are, now unallocated.
        $allocations = DB::table('supplier_payment_allocations')->where('goods_receipt_id', $receipt->id);
        $released = (string) (clone $allocations)->lockForUpdate()->sum('amount');
        $allocations->delete();

        $receipt->forceFill([
            'status' => ReceiptStatus::Void,
            'paid' => '0.00',
            'voided_by' => $actor->id,
            'voided_at' => now(),
            'void_reason' => $reason,
        ])->save();

        LastPrices::recompute($supplier->id, $lines);
        $this->allocate->toReceipts($supplier);

        $this->audit->handle(new AuditEntry(
            event: 'receipt.voided',
            subject: $receipt,
            subjectLabel: $receipt->number,
            amountMinor: BigDecimal::of($receipt->total)->multipliedBy(100)->toInt(),
            data: ['number' => $receipt->number, 'supplier_id' => $supplier->id, 'total' => $receipt->total,
                'released' => (string) BigDecimal::of($released)->toScale(2)],
            reason: $reason,
        ));

        return $receipt;
    }
}

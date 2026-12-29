<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Data\ReceiptData;
use App\Modules\Suppliers\Data\ReceiptLineData;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Support\DraftReceipts;
use App\Modules\Suppliers\Support\SpreadDiscount;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;

/**
 * Saves a draft receipt in the current branch: a new one, or the whole of an existing draft (lines replaced). No stock
 * and no ledger effect. Totals: subtotal = Σ line totals, total = subtotal − discount (at most the subtotal, `max`) +
 * tax. The supplier must not be archived (`supplier_archived`).
 */
final class SaveReceiptDraft
{
    /** What `DECIMAL(14,2)` holds. */
    private const MAX_MONEY = '999999999999.99';

    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(ReceiptData $data, User $actor, ?string $draftId = null): GoodsReceipt
    {
        return DB::transaction(function () use ($data, $actor, $draftId): GoodsReceipt {
            $receipt = $draftId === null ? new GoodsReceipt(['user_id' => $actor->id]) : DraftReceipts::lock($draftId);
            $supplier = Supplier::query()->findOrFail($data->supplierId);

            if ($supplier->archived_at !== null) {
                ApiError::make('supplier_id', 'supplier_archived');
            }

            $receipt->fill([
                'supplier_id' => $supplier->id,
                'supplier_invoice_no' => $data->supplierInvoiceNo,
                'supplier_invoice_date' => $data->supplierInvoiceDate?->toDateString(),
                'received_on' => $data->receivedOn->toDateString(),
                'status' => ReceiptStatus::Draft,
                'note' => $data->note,
                ...$this->totals($data),
            ])->save();

            $this->replaceLines($receipt, $data->lines);

            $this->audit->handle(new AuditEntry(
                event: $draftId === null ? 'receipt.created' : 'receipt.updated',
                subject: $receipt,
                subjectLabel: $supplier->name,
                data: ['supplier_id' => $supplier->id, 'total' => $receipt->total, 'lines' => count($data->lines)],
            ));

            return $receipt;
        }, attempts: 3);
    }

    /** @return array{subtotal: string, discount: string, tax: string, total: string} */
    private function totals(ReceiptData $data): array
    {
        $subtotal = SpreadDiscount::subtotal(array_map(
            static fn (ReceiptLineData $line): array => ['qty' => $line->quantity, 'unit_cost' => $line->unitCost],
            $data->lines,
        ));

        if (BigDecimal::of($data->discount)->isGreaterThan($subtotal)) {
            ApiError::make('discount', 'max', ['max' => $subtotal]);
        }

        $total = BigDecimal::of($subtotal)->minus($data->discount)->plus($data->tax)->toScale(2);

        if ($total->isGreaterThan(self::MAX_MONEY) || BigDecimal::of($subtotal)->isGreaterThan(self::MAX_MONEY)) {
            ApiError::make('lines', 'max', ['max' => self::MAX_MONEY]);
        }

        return [
            'subtotal' => $subtotal,
            'discount' => (string) BigDecimal::of($data->discount)->toScale(2),
            'tax' => (string) BigDecimal::of($data->tax)->toScale(2),
            'total' => (string) $total,
        ];
    }

    /**
     * The draft's lines become these, in this order, in one insert.
     *
     * @param  list<ReceiptLineData>  $lines
     */
    private function replaceLines(GoodsReceipt $receipt, array $lines): void
    {
        // A draft locked in this transaction (DraftReceipts::lock) or just made: its lines are not yet a record.
        DB::table('goods_receipt_lines')->where('goods_receipt_id', $receipt->id)->delete();

        $rows = array_map(static function (ReceiptLineData $line) use ($receipt): array {
            $row = new GoodsReceiptLine;

            // Ids made in order, which is the order the lines are read back in.
            return $row->forceFill([
                'id' => $row->newUniqueId(),
                'goods_receipt_id' => $receipt->id,
                'variant_id' => strtolower($line->variantId),
                'quantity' => $line->quantity,
                'unit_cost' => $line->unitCost,
                'line_total' => SpreadDiscount::lineTotal($line->quantity, $line->unitCost),
            ])->getAttributes();
        }, $lines);

        GoodsReceiptLine::query()->insert($rows);
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Suppliers\Support\DraftReceipts;
use Illuminate\Support\Facades\DB;

/** Deletes a draft receipt of the current branch with its lines; a posted or void one is `not_draft`. */
final class DeleteReceiptDraft
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(string $id): void
    {
        DB::transaction(function () use ($id): void {
            $receipt = DraftReceipts::lock($id);
            $receipt->load('supplier:id,name');

            // A draft's lines are not yet a record (GoodsReceiptLine).
            DB::table('goods_receipt_lines')->where('goods_receipt_id', $receipt->id)->delete();
            $receipt->delete();

            $this->audit->handle(new AuditEntry(
                event: 'receipt.deleted',
                subject: $receipt,
                subjectLabel: $receipt->supplier->name,
                data: ['supplier_id' => $receipt->supplier_id, 'total' => $receipt->total],
            ));
        }, attempts: 3);
    }
}

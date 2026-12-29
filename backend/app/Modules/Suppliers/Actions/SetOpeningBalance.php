<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Suppliers\Data\OpeningBalanceData;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * What was owed before the shop kept the account here: once per supplier (`opening_already_set`), before or after other
 * entries, dated by the user. A ledger entry of the whole shop (no branch).
 */
final class SetOpeningBalance
{
    public function __construct(
        private readonly PostSupplierEntry $post,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Supplier $supplier, OpeningBalanceData $data): Supplier
    {
        return DB::transaction(function () use ($supplier, $data): Supplier {
            $supplier = Supplier::lockForPosting($supplier->id);

            if ($supplier->opening_balance_set) {
                ApiError::make('amount', 'opening_already_set');
            }

            $entry = $this->post->handle($supplier, LedgerType::Opening, $data->amount, $data->occurredOn, null, 'supplier', $supplier->id);
            $supplier->forceFill(['opening_balance_set' => true])->save();

            $this->audit->handle(new AuditEntry(
                event: 'supplier.opening_set',
                subject: $supplier,
                subjectLabel: $supplier->name,
                data: ['amount' => $entry->amount, 'occurred_on' => $entry->occurred_on->toDateString()],
            ));

            return $supplier;
        }, attempts: 3);
    }
}

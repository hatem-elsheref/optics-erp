<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Hides a supplier from the list; nothing is deleted, and a balance stays owed (the SPA warns). Archiving an archived
 * supplier changes and records nothing.
 */
final class ArchiveSupplier
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Supplier $supplier): Supplier
    {
        return DB::transaction(function () use ($supplier): Supplier {
            $supplier = Supplier::query()->lockForUpdate()->findOrFail($supplier->id);

            if ($supplier->archived_at !== null) {
                return $supplier;
            }

            $supplier->update(['archived_at' => CarbonImmutable::now()]);

            $this->audit->handle(new AuditEntry(
                event: 'supplier.archived',
                subject: $supplier,
                subjectLabel: $supplier->name,
                data: ['balance' => $supplier->balance],
            ));

            return $supplier;
        }, attempts: 3);
    }
}

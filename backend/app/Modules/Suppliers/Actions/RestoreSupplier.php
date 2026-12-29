<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Suppliers\Models\Supplier;
use Illuminate\Support\Facades\DB;

/** Brings an archived supplier back. Restoring one that is not archived changes and records nothing. */
final class RestoreSupplier
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Supplier $supplier): Supplier
    {
        return DB::transaction(function () use ($supplier): Supplier {
            $supplier = Supplier::query()->lockForUpdate()->findOrFail($supplier->id);

            if ($supplier->archived_at === null) {
                return $supplier;
            }

            $supplier->update(['archived_at' => null]);

            $this->audit->handle(new AuditEntry(event: 'supplier.restored', subject: $supplier, subjectLabel: $supplier->name));

            return $supplier;
        }, attempts: 3);
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Suppliers\Data\SupplierData;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Support\SupplierAudit;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Creates a supplier (code `S-000001`, one sequence for the shop's life) or changes the fields sent. A phone typed
 * another way but the same number changes and records nothing.
 */
final class SaveSupplier
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(SupplierData $data, ?Supplier $supplier = null): Supplier
    {
        return $supplier === null ? $this->create($data) : $this->update($supplier, $data);
    }

    private function create(SupplierData $data): Supplier
    {
        // Built inside: a retried attempt must insert afresh, not update the row the failed one rolled back.
        return DB::transaction(function () use ($data): Supplier {
            $supplier = new Supplier($data->attributes());
            // Sequences are kept per year: always the same one, so the code never starts again.
            $supplier->code = DocumentNumber::supplier($this->numbers->handle('supplier', CarbonImmutable::create(2000), shopWide: true));
            $supplier->save();

            $this->audit->handle(new AuditEntry(
                event: 'supplier.created',
                subject: $supplier,
                subjectLabel: $supplier->name,
                data: SupplierAudit::values($supplier, SupplierAudit::FIELDS),
            ));

            return $supplier;
        }, attempts: 3);
    }

    private function update(Supplier $supplier, SupplierData $data): Supplier
    {
        return DB::transaction(function () use ($supplier, $data): Supplier {
            // Read again under lock, so "before" in the trail is what this write replaces.
            $supplier = Supplier::query()->lockForUpdate()->findOrFail($supplier->id);
            $before = $supplier->getRawOriginal();
            $supplier->fill($data->attributes())->save();
            $changed = array_values(array_intersect(SupplierAudit::FIELDS, array_keys($supplier->getChanges())));

            if ($changed !== []) {
                $this->audit->handle(new AuditEntry(
                    event: 'supplier.updated',
                    subject: $supplier,
                    subjectLabel: $supplier->name,
                    data: [
                        'before' => SupplierAudit::values($supplier, $changed, $before),
                        'after' => SupplierAudit::values($supplier, $changed),
                    ],
                ));
            }

            return $supplier;
        }, attempts: 3);
    }
}

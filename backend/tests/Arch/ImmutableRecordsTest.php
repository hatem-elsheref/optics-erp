<?php

declare(strict_types=1);

use App\Modules\Cash\Models\CashMovement;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionLine;
use App\Modules\Sales\Models\CustomerLedgerEntry;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockAdjustmentLine;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\Models\StockTransferLine;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use App\Modules\Suppliers\Models\SupplierReturn;
use App\Modules\Suppliers\Models\SupplierReturnLine;
use App\Shared\Database\Immutable;

// Records that must never change once written share one guard, so none of them can drift from it.
test('documents, ledgers and movements that never change: Immutable', function () {
    expect(class_uses_recursive(Prescription::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(PrescriptionLine::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(StockMovement::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(StockAdjustment::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(StockAdjustmentLine::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(StockTransferLine::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(SupplierLedgerEntry::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(GoodsReceiptLine::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(SupplierReturn::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(SupplierReturnLine::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(CashMovement::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(CustomerLedgerEntry::class))->toContain(Immutable::class);
});

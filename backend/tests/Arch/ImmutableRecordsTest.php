<?php

declare(strict_types=1);

use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionLine;
use App\Modules\Stock\Models\StockMovement;
use App\Shared\Database\Immutable;

// Records that must never change once written share one guard, so none of them can drift from it.
test('prescriptions, their lines and stock movements use the Immutable guard', function () {
    expect(class_uses_recursive(Prescription::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(PrescriptionLine::class))->toContain(Immutable::class)
        ->and(class_uses_recursive(StockMovement::class))->toContain(Immutable::class);
});

<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/**
 * A customer's documents and prescription photos, newest first; neither removed ones nor the prescription form's
 * pending uploads.
 */
final class CustomerAttachments
{
    /** @return LengthAwarePaginator<int, PrescriptionAttachment> */
    public function handle(Customer $customer, ?string $prescriptionId, int $perPage): LengthAwarePaginator
    {
        return PrescriptionAttachment::query()
            ->where('customer_id', $customer->id)
            ->where('pending', false)
            ->standing()
            ->when($prescriptionId !== null, fn ($query) => $query->where('prescription_id', $prescriptionId))
            ->with('uploader:id,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Data\AttachmentData;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Prescriptions\Support\AttachmentFiles;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * An upload for the route's customer (multipart): `file` (JPEG, PNG, WebP, HEIC or PDF by its content, ≤ 8 MB), and
 * either `prescription_id` (one of this customer's) or `pending: true` (sent from the prescription form, linked when
 * it is saved), or neither (a customer document).
 */
final class StoreAttachmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', PrescriptionAttachment::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        /** @var Customer $customer */
        $customer = $this->route('customer');

        return [
            'file' => ['required', 'file', 'max:'.AttachmentFiles::MAX_KB, 'mimetypes:'.implode(',', AttachmentFiles::MIMES)],
            'pending' => ['nullable', 'boolean'],
            'prescription_id' => [
                'nullable', 'string', 'prohibited_if_accepted:pending',
                Rule::exists('prescriptions', 'id')->where('customer_id', $customer->id),
            ],
        ];
    }

    public function attachmentData(): AttachmentData
    {
        return new AttachmentData(
            file: $this->file('file'),
            prescriptionId: $this->validated('prescription_id'),
            pending: $this->boolean('pending'),
        );
    }
}

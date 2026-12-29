<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Data\AttachmentData;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Prescriptions\Support\AttachmentFiles;
use App\Shared\Branches\RequireShop;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Cleans an upload (AttachmentFiles), stores it on the tenant's private disk under a generated name, and records it
 * for the customer: on one of their prescriptions (at most 5 standing: `too_many_attachments`), as pending for the
 * prescription form, or as a customer document. Archived customers get none (`customer_archived`).
 *
 * The file is written before the transaction (slow work outside the locks) and deleted again if the row is not.
 * The customer row is locked first, as in every write of a customer's prescriptions, so two uploads cannot both pass
 * the cap.
 */
final class StoreAttachment
{
    public function __construct(
        private readonly AttachmentFiles $files,
        private readonly RecordAudit $audit,
        private readonly RequireShop $shop,
    ) {}

    public function handle(Customer $customer, AttachmentData $data, User $actor): PrescriptionAttachment
    {
        // A warehouse examines nobody; a customer's own document is not a prescription's photo.
        if ($data->pending || $data->prescriptionId !== null) {
            $this->shop->check();
        }

        $file = $this->files->prepare($data->file);
        $disk = Storage::disk(PrescriptionAttachment::DISK);
        $path = 'attachments/'.$customer->id.'/'.Str::ulid()->toBase32().'.'.$file->extension;

        if (! $disk->put($path, $file->contents)) {
            throw new RuntimeException('The attachment could not be stored.');
        }

        try {
            return DB::transaction(function () use ($customer, $data, $actor, $file, $path): PrescriptionAttachment {
                $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);

                if ($customer->archived_at !== null) {
                    ApiError::make('customer', 'customer_archived');
                }

                if ($data->prescriptionId !== null && PrescriptionAttachment::query()->standing()
                    ->where('prescription_id', $data->prescriptionId)
                    ->count() >= PrescriptionAttachment::MAX_PER_PRESCRIPTION) {
                    ApiError::make('prescription_id', 'too_many_attachments', ['max' => PrescriptionAttachment::MAX_PER_PRESCRIPTION]);
                }

                $attachment = new PrescriptionAttachment;
                $attachment->customer_id = $customer->id;
                $attachment->prescription_id = $data->prescriptionId;
                $attachment->pending = $data->pending;
                $attachment->path = $path;
                $attachment->original_name = $file->name;
                $attachment->mime = $file->mime;
                $attachment->size = strlen($file->contents);
                $attachment->uploaded_by = $actor->id;
                $attachment->save();

                $this->audit->handle(new AuditEntry(
                    event: 'attachment.uploaded',
                    subject: $attachment,
                    subjectLabel: $attachment->original_name,
                    data: [
                        'customer_id' => $customer->id,
                        'customer_code' => $customer->code,
                        'prescription_id' => $attachment->prescription_id,
                        'original_name' => $attachment->original_name,
                        'mime' => $attachment->mime,
                        'size' => $attachment->size,
                        'pending' => $attachment->pending,
                    ],
                ));

                return $attachment;
            }, attempts: 3);
        } catch (Throwable $e) {
            $disk->delete($path);

            throw $e;
        }
    }
}

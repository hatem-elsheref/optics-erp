<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Data\PrescriptionData;
use App\Modules\Prescriptions\Models\Prescription;
use App\Shared\Branches\RequireShop;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Records a prescription in the current branch, numbered in that branch's sequence of the Cairo year it is recorded in
 * (not the exam's), and moves the customer's next exam if it became their latest. An archived customer gets no new
 * prescription (`customer_archived`). With `$corrects` it replaces that prescription, which may be corrected only once
 * (`already_corrected`); that is allowed for an archived customer too. The form's pending uploads named in the data
 * are linked to it (LinkAttachments). A warehouse records none (RequireShop).
 *
 * Every write of a customer's prescriptions locks the customer row first, so the correction check and the recall read
 * what the others committed.
 */
final class RecordPrescription
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly RefreshCustomerRecall $recall,
        private readonly RecordAudit $audit,
        private readonly LinkAttachments $attachments,
        private readonly RequireShop $shop,
    ) {}

    public function handle(Customer $customer, PrescriptionData $data, User $actor, ?Prescription $corrects = null): Prescription
    {
        $this->shop->check();

        // Everything is built inside: a retried attempt must insert afresh, not update rows the failed one rolled back.
        return DB::transaction(function () use ($customer, $data, $actor, $corrects): Prescription {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);

            if ($corrects === null && $customer->archived_at !== null) {
                ApiError::make('customer', 'customer_archived');
            }

            if ($corrects !== null && Prescription::query()->where('corrects_id', $corrects->id)->exists()) {
                ApiError::make('prescription', 'already_corrected');
            }

            $now = CarbonImmutable::now('Africa/Cairo');
            $branch = $this->branch->get();

            $prescription = new Prescription($data->attributes());
            $prescription->customer_id = $customer->id;
            $prescription->branch_id = $branch->id;
            $prescription->recorded_by = $actor->id;
            $prescription->corrects_id = $corrects?->id;
            $prescription->number = DocumentNumber::prescription($branch->code, $now->year, $this->numbers->handle('prescription', $now));
            $prescription->save();

            foreach ($data->lines as $line) {
                $prescription->lines()->create($line->attributes());
            }

            $this->attachments->handle($customer, $prescription, $data);

            $this->recall->handle($customer);

            $this->audit->handle(new AuditEntry(
                event: $corrects === null ? 'prescription.created' : 'prescription.corrected',
                subject: $prescription,
                subjectLabel: $prescription->number,
                data: [
                    'number' => $prescription->number,
                    'customer_id' => $customer->id,
                    'customer_code' => $customer->code,
                    'source' => $data->source->value,
                    'examined_on' => $data->examinedOn->toDateString(),
                    ...($corrects === null ? [] : ['corrects' => $corrects->number, 'corrects_id' => $corrects->id]),
                ],
            ));

            return $prescription;
        }, attempts: 3);
    }
}

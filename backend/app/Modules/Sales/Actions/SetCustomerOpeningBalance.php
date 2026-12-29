<?php

declare(strict_types=1);

namespace App\Modules\Sales\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Data\CustomerOpeningData;
use App\Modules\Sales\Enums\CustomerLedgerType;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * What a customer owed before the shop kept the account here: once per customer (`opening_already_set`), before or after
 * other entries, dated by the user. A ledger entry of the whole shop (no branch).
 */
final class SetCustomerOpeningBalance
{
    public function __construct(
        private readonly PostCustomerEntry $post,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Customer $customer, CustomerOpeningData $data): Customer
    {
        return DB::transaction(function () use ($customer, $data): Customer {
            $customer = Customer::lockForPosting($customer->id);

            if ($customer->opening_balance_set) {
                ApiError::make('amount', 'opening_already_set');
            }

            $entry = $this->post->handle(
                $customer, CustomerLedgerType::Opening, $data->amount, $data->occurredOn, null, 'customer', $customer->id,
            );
            Customer::query()->whereKey($customer->id)->toBase()->update(['opening_balance_set' => true]);
            $customer->forceFill(['opening_balance_set' => true])->syncOriginalAttribute('opening_balance_set');

            $this->audit->handle(new AuditEntry(
                event: 'customer.opening_set',
                subject: $customer,
                subjectLabel: $customer->name,
                data: ['amount' => $entry->amount, 'occurred_on' => $entry->occurred_on->toDateString()],
            ));

            return $customer;
        }, attempts: 3);
    }
}

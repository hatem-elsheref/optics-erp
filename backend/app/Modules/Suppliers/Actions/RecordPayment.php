<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Data\Allocation;
use App\Modules\Suppliers\Data\PaymentData;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Enums\PaymentState;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\ClientRef;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Records a payment to a supplier in the current branch, all or nothing (spec §7.10, §16.3): a number
 * `SP-<BRANCH>-<year of paid_on>-…`, a `payment` ledger entry of −amount dated `paid_on` (it may pass the balance: an
 * advance, a credit with the supplier), then allocations: without picked ones, everything unallocated goes to the
 * oldest receipts with something left; with them, exactly those (AllocatePayments refuses `exists` and
 * `allocation_exceeds`), funded only by this payment (Σ ≤ amount is checked first, so always covered), and the rest
 * stays unallocated until a receipt is posted; an empty list records an advance with nothing allocated.
 *
 * Locks: the branch's `payment` sequence, the supplier, then its receipts (AllocatePayments).
 *
 * With a `client_ref` already recorded it records nothing and answers with that payment (`ClientRef`: same supplier,
 * branch and person, else `unique` on `client_ref`).
 */
final class RecordPayment
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly PostSupplierEntry $post,
        private readonly AllocatePayments $allocate,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(PaymentData $data, User $actor): SupplierPayment
    {
        $this->mustCoverPicked($data);

        return ClientRef::once(
            $data->clientRef,
            SupplierPayment::class,
            fn (SupplierPayment $earlier): bool => $earlier->supplier_id === $data->supplierId
                && $earlier->branch_id === $this->branch->id() && $earlier->user_id === $actor->id,
            fn (): SupplierPayment => $this->record($data, $actor),
        );
    }

    private function record(PaymentData $data, User $actor): SupplierPayment
    {
        return DB::transaction(function () use ($data, $actor): SupplierPayment {
            $on = CarbonImmutable::parse($data->paidOn->toDateString(), 'Africa/Cairo');
            $number = $this->numbers->handle('payment', $on);
            $supplier = Supplier::lockForPosting($data->supplierId);
            $amount = (string) BigDecimal::of($data->amount)->toScale(2);

            $payment = (new SupplierPayment)->forceFill([
                'number' => DocumentNumber::payment($this->branch->get()->code, $on->year, $number),
                'supplier_id' => $supplier->id,
                'amount' => $amount,
                'method' => $data->method,
                'reference' => $data->reference,
                'cheque_no' => $data->chequeNo,
                'cheque_due_on' => $data->chequeDueOn?->toDateString(),
                'paid_on' => $on->toDateString(),
                'note' => $data->note,
                'status' => PaymentState::Posted,
                'user_id' => $actor->id,
                'client_ref' => $data->clientRef,
            ]);
            $payment->save();

            $this->post->handle(
                $supplier, LedgerType::Payment, '-'.$amount, $on, $payment->branch_id, $payment->getMorphClass(), $payment->id,
            );
            $this->allocate->toReceipts($supplier, $data->allocations, $payment->id);

            $this->audit->handle(new AuditEntry(
                event: 'supplier_payment.created',
                subject: $payment,
                subjectLabel: $payment->number,
                amountMinor: BigDecimal::of($amount)->multipliedBy(100)->toInt(),
                data: ['number' => $payment->number, 'supplier_id' => $supplier->id, 'amount' => $amount,
                    'method' => $data->method->value, 'picked' => $data->allocations !== null],
            ));

            return $payment;
        }, attempts: 3);
    }

    /** Picked allocations add up to at most the payment (`allocation_exceeds` on `allocations`, `params.left`). */
    private function mustCoverPicked(PaymentData $data): void
    {
        $picked = array_reduce(
            $data->allocations ?? [],
            static fn (BigDecimal $sum, Allocation $allocation): BigDecimal => $sum->plus($allocation->amount),
            BigDecimal::zero(),
        );
        $amount = BigDecimal::of($data->amount)->toScale(2);

        if ($picked->isGreaterThan($amount)) {
            ApiError::make('allocations', 'allocation_exceeds', ['left' => (string) $amount]);
        }
    }
}

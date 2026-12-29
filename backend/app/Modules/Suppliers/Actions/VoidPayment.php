<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Enums\PaymentState;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Modules\Suppliers\Support\Allocations;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Voids a payment of the current branch (else 404), all or nothing: its allocations removed (its receipts owe that
 * again), a `payment_void` ledger entry of +amount dated today in Cairo, its void fields set, then whatever other
 * payments left unallocated is put against the receipts now open (AllocatePayments). `already_void` (field `payment`).
 *
 * Locks: the supplier, the payment, its receipts in id order, then the supplier's receipts (AllocatePayments).
 */
final class VoidPayment
{
    public function __construct(
        private readonly PostSupplierEntry $post,
        private readonly AllocatePayments $allocate,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(string $id, string $reason, User $actor): SupplierPayment
    {
        // Read first for the supplier to lock (it never changes); its state is checked again under the locks.
        $seen = SupplierPayment::query()->findOrFail($id);
        self::mustBePosted($seen);

        return DB::transaction(function () use ($seen, $reason, $actor): SupplierPayment {
            $supplier = Supplier::lockForPosting($seen->supplier_id);
            $payment = SupplierPayment::query()->lockForUpdate()->findOrFail($seen->id);
            self::mustBePosted($payment);

            $released = Allocations::removePayment($payment->id);
            $this->post->handle(
                $supplier,
                LedgerType::PaymentVoid,
                $payment->amount,
                CarbonImmutable::now('Africa/Cairo')->startOfDay(),
                $payment->branch_id,
                $payment->getMorphClass(),
                $payment->id,
            );

            $payment->forceFill([
                'status' => PaymentState::Void,
                'voided_by' => $actor->id,
                'voided_at' => now(),
                'void_reason' => $reason,
            ])->save();

            $this->allocate->toReceipts($supplier);

            $this->audit->handle(new AuditEntry(
                event: 'supplier_payment.voided',
                subject: $payment,
                subjectLabel: $payment->number,
                amountMinor: BigDecimal::of($payment->amount)->multipliedBy(100)->toInt(),
                data: ['number' => $payment->number, 'supplier_id' => $supplier->id, 'amount' => $payment->amount,
                    'released' => (string) $released->toScale(2)],
                reason: $reason,
            ));

            return $payment;
        }, attempts: 3);
    }

    private static function mustBePosted(SupplierPayment $payment): void
    {
        if ($payment->status === PaymentState::Void) {
            ApiError::make('payment', 'already_void');
        }
    }
}

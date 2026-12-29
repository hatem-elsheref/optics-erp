<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Modules\Suppliers\Models\SupplierPaymentAllocation;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A supplier payment: money owed, shown with `suppliers.view`. Needs `supplier`, `branch` and the `allocated` sum
 * (ListPayments, ShowPayment); `allocations` only when loaded (ShowPayment).
 *
 * @property-read SupplierPayment $resource
 */
final class PaymentResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $payment = $this->resource;

        return [
            'id' => $payment->id,
            'number' => $payment->number,
            'status' => $payment->status->value,
            'supplier' => ['id' => $payment->supplier->id, 'code' => $payment->supplier->code, 'name' => $payment->supplier->name],
            'branch' => ['id' => $payment->branch->id, 'name' => $payment->branch->name, 'code' => $payment->branch->code],
            'amount' => $payment->amount,
            'allocated' => (string) BigDecimal::of((string) ($payment->getAttribute('allocated') ?? '0'))->toScale(2),
            'method' => $payment->method->value,
            'reference' => $payment->reference,
            'cheque_no' => $payment->cheque_no,
            'cheque_due_on' => $payment->cheque_due_on?->toDateString(),
            'paid_on' => $payment->paid_on->toDateString(),
            'note' => $payment->note,
            'voided_at' => $payment->voided_at?->toIso8601String(),
            'void_reason' => $payment->void_reason,
            'created_at' => $payment->created_at->toIso8601String(),
            ...($payment->relationLoaded('allocations') ? [
                'user' => self::person($payment->user),
                'voided_by' => self::person($payment->voider),
                'allocations' => $payment->allocations->map(fn (SupplierPaymentAllocation $allocation): array => [
                    'receipt' => [
                        'id' => $allocation->receipt->id,
                        'number' => $allocation->receipt->number,
                        'received_on' => $allocation->receipt->received_on->toDateString(),
                    ],
                    'amount' => $allocation->amount,
                ])->values()->all(),
            ] : []),
        ];
    }

    /** @return array{id: string, name: string}|null */
    private static function person(?User $user): ?array
    {
        return $user === null ? null : ['id' => $user->id, 'name' => $user->name];
    }
}

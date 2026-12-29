<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Models\StockTransfer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the transfers list. Needs what ListTransfers loads: both branches, the sender, `lines_count` and
 * `lines_sum_quantity`. No costs.
 *
 * @property-read StockTransfer $resource
 */
final class TransferListResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $transfer = $this->resource;

        return [
            ...self::header($transfer),
            'lines_count' => (int) $transfer->getAttribute('lines_count'),
            'quantity' => (int) $transfer->getAttribute('lines_sum_quantity'),
        ];
    }

    /** @return array<string, mixed> what the list and the show page share */
    public static function header(StockTransfer $transfer): array
    {
        $branch = fn (Branch $b): array => ['id' => $b->id, 'name' => $b->name, 'code' => $b->code];

        return [
            'id' => $transfer->id,
            'number' => $transfer->number,
            'status' => $transfer->status->value,
            'from_branch' => $branch($transfer->fromBranch),
            'to_branch' => $branch($transfer->toBranch),
            'note' => $transfer->note,
            'sent_by' => self::person($transfer->sender),
            'sent_at' => $transfer->sent_at->toIso8601String(),
            'received_at' => $transfer->received_at?->toIso8601String(),
            'cancelled_at' => $transfer->cancelled_at?->toIso8601String(),
        ];
    }

    /** @return array{id: string, name: string}|null */
    public static function person(?User $user): ?array
    {
        return $user === null ? null : ['id' => $user->id, 'name' => $user->name];
    }
}

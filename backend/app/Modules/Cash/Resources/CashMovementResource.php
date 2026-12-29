<?php

declare(strict_types=1);

namespace App\Modules\Cash\Resources;

use App\Modules\Cash\Models\CashMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Cash into (+) or out of (−) a drawer. `user` when loaded; `source` is the document that moved it (null for an
 * expense or a hand-over).
 *
 * @property-read CashMovement $resource
 */
final class CashMovementResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $movement = $this->resource;
        $user = $movement->relationLoaded('user') ? $movement->user : null;

        return [
            'id' => $movement->id,
            'shift_id' => $movement->shift_id,
            'type' => $movement->type->value,
            'amount' => $movement->amount,
            'reason' => $movement->reason,
            'source' => $movement->source_type === null ? null : ['type' => $movement->source_type, 'id' => $movement->source_id],
            'user' => $user === null ? null : ['id' => $user->id, 'name' => $user->name],
            'created_at' => $movement->created_at->toIso8601String(),
        ];
    }
}

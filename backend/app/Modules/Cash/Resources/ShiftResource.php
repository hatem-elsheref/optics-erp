<?php

declare(strict_types=1);

namespace App\Modules\Cash\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Models\CashMovement;
use App\Modules\Cash\Models\CashShift;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A shift. Needs `branch`, `holder` and `closer` (ShiftReach::PEOPLE). The drawer's money (float, expected, count) is
 * shown to its holder and to `cash.view_all` only: another cashier sees that the drawer is taken and by whom (keys
 * absent). With `movements` loaded (ShowShift) it is the report: `totals` per type, then each movement.
 *
 * @property-read CashShift $resource
 */
final class ShiftResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $shift = $this->resource;
        /** @var User $viewer */
        $viewer = $request->user();
        $money = $shift->holder_id === $viewer->id || $viewer->hasPermission('cash.view_all');

        return [
            'id' => $shift->id,
            'number' => $shift->number,
            'status' => $shift->status->value,
            'branch' => ['id' => $shift->branch->id, 'name' => $shift->branch->name, 'code' => $shift->branch->code],
            'holder' => ['id' => $shift->holder->id, 'name' => $shift->holder->name],
            'opened_at' => $shift->opened_at->toIso8601String(),
            'closed_by' => $shift->closer === null ? null : ['id' => $shift->closer->id, 'name' => $shift->closer->name],
            'closed_at' => $shift->closed_at?->toIso8601String(),
            'close_note' => $shift->close_note,
            ...($money ? [
                'opening_float' => $shift->opening_float,
                'expected_cash' => $shift->expected_cash,
                'counted_cash' => $shift->counted_cash,
                'difference' => $shift->difference,
            ] : []),
            ...($money && $shift->relationLoaded('movements') ? [
                'totals' => self::totals($shift),
                'movements' => CashMovementResource::collection($shift->movements)->resolve($request),
            ] : []),
        ];
    }

    /** @return array<string, string> type => signed sum, in the order the types first moved */
    private static function totals(CashShift $shift): array
    {
        $sums = [];

        foreach ($shift->movements as $movement) {
            /** @var CashMovement $movement */
            $type = $movement->type->value;
            $sums[$type] = ($sums[$type] ?? BigDecimal::zero())->plus($movement->amount);
        }

        return array_map(static fn (BigDecimal $sum): string => (string) $sum->toScale(2), $sums);
    }
}

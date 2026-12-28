<?php

declare(strict_types=1);

namespace App\Modules\Stock\Enums;

/** Why stock was adjusted by hand. */
enum AdjustmentReason: string
{
    case Opening = 'opening';
    case CountCorrection = 'count_correction';
    case Damaged = 'damaged';
    case Lost = 'lost';
    case Found = 'found';
    case Other = 'other';

    /** Only brings stock in, and says what it cost: a positive quantity and a `unit_cost` on every line. */
    public function isCosted(): bool
    {
        return $this === self::Opening || $this === self::Found;
    }

    /** Only takes stock out: the quantity is how many went. */
    public function isLoss(): bool
    {
        return $this === self::Damaged || $this === self::Lost;
    }

    /** @param  int  $quantity  signed: negative goes out */
    public function movementType(int $quantity): MovementType
    {
        return match ($this) {
            self::Opening => MovementType::Opening,
            self::Damaged => MovementType::Damaged,
            default => $quantity > 0 ? MovementType::AdjustmentIn : MovementType::AdjustmentOut,
        };
    }
}

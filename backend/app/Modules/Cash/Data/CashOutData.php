<?php

declare(strict_types=1);

namespace App\Modules\Cash\Data;

use App\Modules\Cash\Enums\CashMovementType;

/** Cash taken out of the drawer by hand: an expense or a hand-over, `amount` above zero (at most 2 places), a reason. */
final readonly class CashOutData
{
    public function __construct(
        public CashMovementType $type,
        public string $amount,
        public string $reason,
        /** The form's ULID, lower case (`ClientRef`); null when not sent. */
        public ?string $clientRef = null,
    ) {}
}

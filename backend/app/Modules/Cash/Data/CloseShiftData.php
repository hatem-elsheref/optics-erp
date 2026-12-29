<?php

declare(strict_types=1);

namespace App\Modules\Cash\Data;

/** The count at the close: the cash found in the drawer (0 or more, at most 2 places) and an optional note. */
final readonly class CloseShiftData
{
    public function __construct(
        public string $countedCash,
        public ?string $closeNote,
    ) {}
}

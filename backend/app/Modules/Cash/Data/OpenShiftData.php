<?php

declare(strict_types=1);

namespace App\Modules\Cash\Data;

/** A shift to open: the float counted into the drawer (0 or more, at most 2 places). */
final readonly class OpenShiftData
{
    public function __construct(
        public string $openingFloat,
        /** The form's ULID, lower case (`ClientRef`); null when not sent. */
        public ?string $clientRef = null,
    ) {}
}

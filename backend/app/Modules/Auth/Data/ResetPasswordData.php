<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** A password set for someone by whoever manages staff. */
final readonly class ResetPasswordData
{
    /** @param  string|null  $keepSessionId  the caller's own session, which survives when they reset themselves */
    public function __construct(
        public string $password,
        public ?string $keepSessionId = null,
    ) {}
}

<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** A password set for someone by whoever manages staff. */
final readonly class ResetPasswordData
{
    public function __construct(
        public string $password,
    ) {}
}

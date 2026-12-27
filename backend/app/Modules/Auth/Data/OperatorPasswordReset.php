<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** A new password for whoever signs in with this login, set from outside the shop. */
final readonly class OperatorPasswordReset
{
    public function __construct(
        public string $login,
        public string $password,
    ) {}
}

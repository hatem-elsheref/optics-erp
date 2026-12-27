<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** "I forgot my password", as typed on the sign-in screen. */
final readonly class PasswordRequestData
{
    public function __construct(
        public string $login,
        public ?string $ip,
        public ?string $userAgent,
    ) {}
}

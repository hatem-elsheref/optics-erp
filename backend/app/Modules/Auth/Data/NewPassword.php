<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

final readonly class NewPassword
{
    public function __construct(
        public string $password,
        public ?string $keepSessionId = null,
        public bool $keepRemembered = false,
    ) {}
}

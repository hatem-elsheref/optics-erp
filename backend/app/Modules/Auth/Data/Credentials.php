<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

final readonly class Credentials
{
    public function __construct(
        public string $login,
        public string $password,
        public string $ip,
        public bool $remember = false,
    ) {}
}

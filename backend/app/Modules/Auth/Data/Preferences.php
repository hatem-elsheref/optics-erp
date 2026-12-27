<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

final readonly class Preferences
{
    public function __construct(
        public string $locale,
    ) {}
}

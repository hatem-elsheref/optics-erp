<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

/** A supplier's account over a range: what was owed before it began and what is owed at its end. */
final readonly class Statement
{
    public function __construct(
        public string $opening,
        public string $closing,
    ) {}
}

<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

/** Document dates (`Y-m-d`, business days), both ends included; null is open. */
final readonly class DateRange
{
    public function __construct(
        public ?string $from = null,
        public ?string $to = null,
    ) {}
}

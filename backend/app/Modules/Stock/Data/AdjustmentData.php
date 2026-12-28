<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

use App\Modules\Stock\Enums\AdjustmentReason;
use Carbon\CarbonImmutable;

/** An adjustment to record in the current branch. */
final readonly class AdjustmentData
{
    /**
     * @param  CarbonImmutable  $adjustedOn  the day in Africa/Cairo
     * @param  list<AdjustmentLineData>  $lines
     */
    public function __construct(
        public AdjustmentReason $reason,
        public CarbonImmutable $adjustedOn,
        public ?string $note,
        public array $lines,
    ) {}
}

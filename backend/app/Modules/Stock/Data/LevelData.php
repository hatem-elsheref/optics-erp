<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

/** A branch's shelf and reorder point as sent: only the fields named in `$present` change, null clears one. */
final readonly class LevelData
{
    /** @param  list<string>  $present  which of `location` and `reorder_point` were sent */
    public function __construct(
        public ?string $location,
        public ?int $reorderPoint,
        public array $present,
    ) {}

    /** @return array{location?: string|null, reorder_point?: int|null} what to write, by column */
    public function sent(): array
    {
        return array_intersect_key(
            ['location' => $this->location, 'reorder_point' => $this->reorderPoint],
            array_flip($this->present),
        );
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Branches\Data;

/** What the branch list is narrowed to (null leaves that side open), and its order. */
final readonly class BranchFilters
{
    public function __construct(
        public ?string $search = null,
        public ?bool $isActive = null,
        public string $sort = 'code',
    ) {}
}

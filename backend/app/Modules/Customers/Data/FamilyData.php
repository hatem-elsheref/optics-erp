<?php

declare(strict_types=1);

namespace App\Modules\Customers\Data;

/** A family's own fields as sent; only those in `provided` change. */
final readonly class FamilyData
{
    public const FIELDS = ['name', 'holder_id'];

    /** @param  list<string>  $provided  of FIELDS */
    public function __construct(
        public array $provided = [],
        public ?string $name = null,
        public ?string $holderId = null,
    ) {}

    public function has(string $field): bool
    {
        return in_array($field, $this->provided, true);
    }
}

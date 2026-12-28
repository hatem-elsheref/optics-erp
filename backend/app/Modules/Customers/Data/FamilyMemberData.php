<?php

declare(strict_types=1);

namespace App\Modules\Customers\Data;

use App\Modules\Customers\Enums\Relationship;

/**
 * Who joins a family and as what: an existing customer (`customerId`, taken from another family only with `move`), or a
 * new one (`customer`).
 */
final readonly class FamilyMemberData
{
    public function __construct(
        public Relationship $relationship,
        public ?string $customerId = null,
        public bool $move = false,
        public ?CustomerData $customer = null,
    ) {}
}

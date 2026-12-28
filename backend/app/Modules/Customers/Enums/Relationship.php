<?php

declare(strict_types=1);

namespace App\Modules\Customers\Enums;

/** What a family member is to the family's holder. */
enum Relationship: string
{
    case Holder = 'holder';
    case Spouse = 'spouse';
    case Child = 'child';
    case Parent = 'parent';
    case Sibling = 'sibling';
    case Other = 'other';
}

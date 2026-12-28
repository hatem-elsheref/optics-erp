<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Frame and sunglasses material. */
enum Material: string
{
    case Acetate = 'acetate';
    case Tr90 = 'tr90';
    case Titanium = 'titanium';
    case Metal = 'metal';
    case Plastic = 'plastic';
    case Other = 'other';
}

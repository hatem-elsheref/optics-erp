<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Refractive index of a spectacle lens, written as sold. */
enum LensIndex: string
{
    case Index150 = '1.50';
    case Index153 = '1.53';
    case Index156 = '1.56';
    case Index159 = '1.59';
    case Index160 = '1.60';
    case Index167 = '1.67';
    case Index174 = '1.74';
}

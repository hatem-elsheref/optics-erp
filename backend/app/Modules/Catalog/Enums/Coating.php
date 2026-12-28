<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Spectacle lens coatings and treatments. */
enum Coating: string
{
    case Ar = 'ar';
    case BlueCut = 'blue_cut';
    case Photochromic = 'photochromic';
    case Polarized = 'polarized';
    case HardCoat = 'hard_coat';
    case Uv = 'uv';
    case Tint = 'tint';
}

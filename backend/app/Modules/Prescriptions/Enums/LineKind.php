<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Enums;

/** Glasses or contact lenses: each has its own fields on a line. */
enum LineKind: string
{
    case Spectacle = 'spectacle';
    case Contact = 'contact';
}

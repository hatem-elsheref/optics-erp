<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Enums;

/** What a prescription is for. Declared in the order they are stored and shown. */
enum Purpose: string
{
    case Distance = 'distance';
    case Near = 'near';
    case Intermediate = 'intermediate';
    case Progressive = 'progressive';
    case Contact = 'contact';

    /** Needs a spectacle line (every purpose but contact lenses). */
    public function isSpectacle(): bool
    {
        return $this !== self::Contact;
    }

    /** A reading addition makes sense for it. */
    public function allowsAdd(): bool
    {
        return in_array($this, [self::Near, self::Intermediate, self::Progressive], true);
    }
}

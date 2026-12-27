<?php

declare(strict_types=1);

namespace App\Shared\Database;

/** A LIKE pattern finding the text anywhere, its wildcards taken as written. */
final class Like
{
    public static function contains(string $text): string
    {
        return '%'.addcslashes($text, '%_\\').'%';
    }
}

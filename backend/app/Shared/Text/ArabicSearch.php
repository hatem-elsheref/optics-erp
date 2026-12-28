<?php

declare(strict_types=1);

namespace App\Shared\Text;

/** The form of a name that is stored for searching and compared with what is typed: apply it to both. */
final class ArabicSearch
{
    private const FOLD = ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ة' => 'ه', 'ى' => 'ي', 'ؤ' => 'و', 'ئ' => 'ي'];

    public static function normalise(string $text): string
    {
        // Tatweel and harakat only change how a word looks.
        $text = (string) preg_replace('/[\x{0640}\x{064B}-\x{0652}]/u', '', $text);
        $text = mb_strtolower(strtr($text, self::FOLD));

        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }
}

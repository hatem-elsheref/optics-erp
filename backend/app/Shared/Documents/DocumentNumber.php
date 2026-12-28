<?php

declare(strict_types=1);

namespace App\Shared\Documents;

/** How an allocated sequence number is written on a document. Six digits, more once the sequence outgrows them. */
final class DocumentNumber
{
    public static function customer(int $year, int $n): string
    {
        return sprintf('C-%d-%06d', $year, $n);
    }

    public static function prescription(string $branchCode, int $year, int $n): string
    {
        return sprintf('RX-%s-%d-%06d', mb_strtoupper($branchCode), $year, $n);
    }
}

<?php

declare(strict_types=1);

namespace App\Shared\Documents;

/** How an allocated sequence number is written on a document. Padded with zeros, longer once the sequence outgrows that. */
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

    public static function product(int $year, int $n): string
    {
        return sprintf('P-%d-%06d', $year, $n);
    }

    /** A variant's SKU: one sequence for the shop's whole life, so no year. */
    public static function variant(int $n): string
    {
        return sprintf('V-%07d', $n);
    }

    public static function adjustment(string $branchCode, int $year, int $n): string
    {
        return sprintf('ADJ-%s-%d-%06d', mb_strtoupper($branchCode), $year, $n);
    }
}

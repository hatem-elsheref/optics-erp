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

    /** A supplier's code: one sequence for the shop's whole life, so no year. */
    public static function supplier(int $n): string
    {
        return sprintf('S-%06d', $n);
    }

    /** A goods receipt, numbered when it is posted (a draft has none). */
    public static function receipt(string $branchCode, int $year, int $n): string
    {
        return sprintf('GRN-%s-%d-%06d', mb_strtoupper($branchCode), $year, $n);
    }

    public static function supplierReturn(string $branchCode, int $year, int $n): string
    {
        return sprintf('SR-%s-%d-%06d', mb_strtoupper($branchCode), $year, $n);
    }

    public static function payment(string $branchCode, int $year, int $n): string
    {
        return sprintf('SP-%s-%d-%06d', mb_strtoupper($branchCode), $year, $n);
    }

    /** A transfer, under the code of the branch that sends it. */
    public static function transfer(string $fromBranchCode, int $year, int $n): string
    {
        return sprintf('TR-%s-%d-%06d', mb_strtoupper($fromBranchCode), $year, $n);
    }

    /** A cash drawer shift, numbered when it opens. */
    public static function shift(string $branchCode, int $year, int $n): string
    {
        return sprintf('SH-%s-%d-%06d', mb_strtoupper($branchCode), $year, $n);
    }
}

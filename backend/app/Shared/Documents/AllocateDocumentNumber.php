<?php

declare(strict_types=1);

namespace App\Shared\Documents;

use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use LogicException;

/**
 * The next number of a document type, per current branch (or for the whole shop) and year. Call it inside the
 * transaction that saves the document: the sequence stays locked until that transaction ends, and a rollback gives the
 * number back.
 */
final class AllocateDocumentNumber
{
    /** Stands in for the branch of a shop-wide sequence: the column is part of the primary key, so it cannot be null. */
    private const SHOP_WIDE = '00000000000000000000000000';

    public function __construct(private readonly CurrentBranch $branch) {}

    /**
     * @param  CarbonImmutable  $on  the document's date, already in the time zone whose year counts
     * @param  bool  $shopWide  one sequence for all branches; needs no current branch
     */
    public function handle(string $type, CarbonImmutable $on, bool $shopWide = false): int
    {
        return $this->reserve($type, $on, $shopWide, 1);
    }

    /**
     * Takes `count` numbers in a row at once and returns the first. As `handle()`, inside the writing transaction.
     */
    public function reserve(string $type, CarbonImmutable $on, bool $shopWide, int $count): int
    {
        if ($count < 1) {
            throw new InvalidArgumentException("Cannot reserve {$count} numbers.");
        }

        if (DB::transactionLevel() === 0) {
            throw new LogicException('AllocateDocumentNumber must run inside a transaction.');
        }

        $key = ['branch_id' => $shopWide ? self::SHOP_WIDE : $this->branch->id(), 'type' => $type, 'year' => $on->year];

        // Creates a missing row and locks it either way. Selecting a missing row FOR UPDATE first would let two
        // first callers both take a gap lock and deadlock on the insert.
        DB::table('document_sequences')->upsert(
            [[...$key, 'next_number' => 1]],
            array_keys($key),
            ['next_number' => DB::raw('document_sequences.next_number')],
        );

        $number = (int) DB::table('document_sequences')->where($key)->lockForUpdate()->value('next_number');

        DB::table('document_sequences')->where($key)->increment('next_number', $count);

        return $number;
    }
}

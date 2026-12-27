<?php

declare(strict_types=1);

namespace App\Shared\Documents;

use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * The next number of a document type, per current branch and year. Call it inside the transaction that saves the
 * document: the sequence stays locked until that transaction ends, and a rollback gives the number back.
 */
final class AllocateDocumentNumber
{
    public function __construct(private readonly CurrentBranch $branch) {}

    /** @param  CarbonImmutable  $on  the document's date, already in the time zone whose year counts */
    public function handle(string $type, CarbonImmutable $on): int
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('AllocateDocumentNumber must run inside a transaction.');
        }

        $key = ['branch_id' => $this->branch->id(), 'type' => $type, 'year' => $on->year];

        // Creates a missing row and locks it either way. Selecting a missing row FOR UPDATE first would let two
        // first callers both take a gap lock and deadlock on the insert.
        DB::table('document_sequences')->upsert(
            [[...$key, 'next_number' => 1]],
            array_keys($key),
            ['next_number' => DB::raw('document_sequences.next_number')],
        );

        $number = (int) DB::table('document_sequences')->where($key)->lockForUpdate()->value('next_number');

        DB::table('document_sequences')->where($key)->increment('next_number');

        return $number;
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use App\Modules\Suppliers\Queries\SupplierStatement;
use App\Modules\Suppliers\Requests\StatementRequest;
use App\Modules\Suppliers\Resources\StatementCsv;
use App\Modules\Suppliers\Resources\StatementLineResource;
use App\Shared\Http\CsvDownload;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class SupplierStatementController extends Controller
{
    public function index(StatementRequest $request, Supplier $supplier, SupplierStatement $statements): JsonResponse
    {
        // One snapshot: the balances and the lines agree even while the account is being written.
        return $supplier->getConnection()->transaction(function () use ($request, $supplier, $statements): JsonResponse {
            $range = $request->range();
            $statement = $statements->balances($supplier->refresh(), $range);
            $page = $statements->page(
                $supplier,
                $range,
                $statement->opening,
                (int) $request->validated('page', 1),
                (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
            );

            return PageList::response($page, StatementLineResource::class, [
                'opening_balance' => $statement->opening,
                'closing_balance' => $statement->closing,
            ]);
        });
    }

    /** The same lines as a file, oldest first and cut at CsvDownload::MAX_ROWS; no audit event. */
    public function export(StatementRequest $request, Supplier $supplier, SupplierStatement $statements): StreamedResponse
    {
        $range = $request->range();
        $csv = new StatementCsv($request->user()->locale);

        // One snapshot, read before the file is sent: the opening line and the rows below it agree.
        $rows = $supplier->getConnection()->transaction(function () use ($range, $supplier, $statements, $csv): array {
            $opening = $statements->balances($supplier, $range)->opening;
            $lines = $statements->lines($supplier, $range, $opening, 0, CsvDownload::MAX_ROWS)->get()
                ->map(fn (SupplierLedgerEntry $entry): array => $csv->row($entry))->values()->all();

            return $range->from === null ? $lines : [$csv->broughtForward($range->from, $opening), ...$lines];
        });

        return CsvDownload::rows('statement-'.$supplier->code, $csv->headers(), $rows);
    }
}

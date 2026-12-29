<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Models\Supplier;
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
        $opening = $statements->balances($supplier, $range)->opening;
        $csv = new StatementCsv($request->user()->locale);

        return CsvDownload::of(
            'statement-'.$supplier->code,
            $csv->headers(),
            $statements->lines($supplier, $range, $opening, 0, CsvDownload::MAX_ROWS),
            $csv->row(...),
            $range->from === null ? [] : [$csv->broughtForward($range->from, $opening)],
            // In one read: the running balance would be worked out again for every chunk.
            CsvDownload::MAX_ROWS,
        );
    }
}

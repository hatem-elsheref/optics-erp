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
        $statement = $statements->read(
            $supplier,
            $request->range(),
            (int) $request->validated('page', 1),
            (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
        );

        return PageList::response($statement->lines, StatementLineResource::class, [
            'opening_balance' => $statement->balances->opening,
            'closing_balance' => $statement->balances->closing,
        ]);
    }

    /** The same lines as a file, oldest first and cut at CsvDownload::MAX_ROWS; no audit event. */
    public function export(StatementRequest $request, Supplier $supplier, SupplierStatement $statements): StreamedResponse
    {
        $csv = new StatementCsv($request->user()->locale);

        return CsvDownload::rows('statement-'.$supplier->code, $csv->headers(), $statements->file($supplier, $request->range(), $csv));
    }
}

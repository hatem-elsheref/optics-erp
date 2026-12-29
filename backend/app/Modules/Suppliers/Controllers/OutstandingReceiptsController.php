<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Queries\OutstandingReceipts;
use App\Modules\Suppliers\Requests\ViewSupplierDocumentRequest;
use App\Modules\Suppliers\Resources\ReceiptListResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class OutstandingReceiptsController extends Controller
{
    public function index(ViewSupplierDocumentRequest $request, Supplier $supplier, OutstandingReceipts $outstanding): JsonResponse
    {
        $page = $outstanding->handle($supplier, (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, ReceiptListResource::class, ['left' => $outstanding->left($supplier)]);
    }
}

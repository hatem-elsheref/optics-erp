<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Actions\DeleteReceiptDraft;
use App\Modules\Suppliers\Actions\SaveReceiptDraft;
use App\Modules\Suppliers\Queries\ListReceipts;
use App\Modules\Suppliers\Queries\ShowReceipt;
use App\Modules\Suppliers\Requests\ListReceiptsRequest;
use App\Modules\Suppliers\Requests\ManageReceiptRequest;
use App\Modules\Suppliers\Requests\StoreReceiptRequest;
use App\Modules\Suppliers\Requests\ViewReceiptRequest;
use App\Modules\Suppliers\Resources\ReceiptListResource;
use App\Modules\Suppliers\Resources\ReceiptResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class ReceiptController extends Controller
{
    public function index(ListReceiptsRequest $request, ListReceipts $list): JsonResponse
    {
        $page = $list->handle($request->filters(), $request->user(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, ReceiptListResource::class);
    }

    public function show(ViewReceiptRequest $request, string $receipt, ShowReceipt $show): JsonResponse
    {
        return response()->json(['data' => new ReceiptResource($show->handle($receipt))]);
    }

    public function store(StoreReceiptRequest $request, SaveReceiptDraft $save, ShowReceipt $show): JsonResponse
    {
        $receipt = $save->handle($request->receiptData(), $request->user());

        return response()->json(['data' => new ReceiptResource($show->handle($receipt->id))], 201);
    }

    public function update(StoreReceiptRequest $request, string $receipt, SaveReceiptDraft $save, ShowReceipt $show): JsonResponse
    {
        $saved = $save->handle($request->receiptData(), $request->user(), $receipt);

        return response()->json(['data' => new ReceiptResource($show->handle($saved->id))]);
    }

    public function destroy(ManageReceiptRequest $request, string $receipt, DeleteReceiptDraft $delete): JsonResponse
    {
        $delete->handle($receipt);

        return response()->json(['data' => null]);
    }
}

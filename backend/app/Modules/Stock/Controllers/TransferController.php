<?php

declare(strict_types=1);

namespace App\Modules\Stock\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Actions\CancelTransfer;
use App\Modules\Stock\Actions\ReceiveTransfer;
use App\Modules\Stock\Actions\SendTransfer;
use App\Modules\Stock\Queries\ListTransfers;
use App\Modules\Stock\Queries\ShowTransfer;
use App\Modules\Stock\Queries\TransferDestinations;
use App\Modules\Stock\Requests\ListTransfersRequest;
use App\Modules\Stock\Requests\StoreTransferRequest;
use App\Modules\Stock\Requests\TransferDestinationsRequest;
use App\Modules\Stock\Requests\TransferStepRequest;
use App\Modules\Stock\Requests\ViewTransferRequest;
use App\Modules\Stock\Resources\TransferListResource;
use App\Modules\Stock\Resources\TransferResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class TransferController extends Controller
{
    public function index(ListTransfersRequest $request, ListTransfers $transfers): JsonResponse
    {
        $perPage = (int) $request->validated('per_page', PageList::DEFAULT_SIZE);
        $page = $transfers->handle($request->direction(), $request->status(), $perPage);

        return PageList::response($page, TransferListResource::class);
    }

    public function show(ViewTransferRequest $request, string $transfer, ShowTransfer $showTransfer): JsonResponse
    {
        return response()->json(['data' => new TransferResource($showTransfer->handle($transfer, $request->user()))]);
    }

    /** Active branches of the shop but the current one: `{id, code, name, kind}`. */
    public function destinations(TransferDestinationsRequest $request, TransferDestinations $destinations): JsonResponse
    {
        return response()->json(['data' => $destinations->handle()->map(fn (Branch $branch): array => [
            'id' => $branch->id,
            'code' => $branch->code,
            'name' => $branch->name,
            'kind' => $branch->kind->value,
        ])->values()->all()]);
    }

    public function store(StoreTransferRequest $request, SendTransfer $send, ShowTransfer $showTransfer): JsonResponse
    {
        $transfer = $send->handle($request->transferData(), $request->user());

        // 200 for a retry answered with the transfer its ref already recorded.
        return response()->json(
            ['data' => new TransferResource($showTransfer->handle($transfer->id, $request->user()))],
            $transfer->wasRecentlyCreated ? 201 : 200,
        );
    }

    public function receive(
        TransferStepRequest $request,
        string $transfer,
        ReceiveTransfer $receive,
        ShowTransfer $showTransfer,
    ): JsonResponse {
        $received = $receive->handle($transfer, $request->user());

        return response()->json(['data' => new TransferResource($showTransfer->handle($received->id, $request->user()))]);
    }

    public function cancel(
        TransferStepRequest $request,
        string $transfer,
        CancelTransfer $cancel,
        ShowTransfer $showTransfer,
    ): JsonResponse {
        $cancelled = $cancel->handle($transfer, $request->user());

        return response()->json(['data' => new TransferResource($showTransfer->handle($cancelled->id, $request->user()))]);
    }
}

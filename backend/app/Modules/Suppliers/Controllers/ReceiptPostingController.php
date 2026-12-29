<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Actions\PostReceipt;
use App\Modules\Suppliers\Actions\VoidReceipt;
use App\Modules\Suppliers\Queries\ShowReceipt;
use App\Modules\Suppliers\Requests\ManageReceiptRequest;
use App\Modules\Suppliers\Requests\VoidReceiptRequest;
use App\Modules\Suppliers\Resources\ReceiptResource;
use Illuminate\Http\JsonResponse;

final class ReceiptPostingController extends Controller
{
    public function post(ManageReceiptRequest $request, string $receipt, PostReceipt $post, ShowReceipt $show): JsonResponse
    {
        $posted = $post->handle($receipt, $request->user());

        return response()->json(['data' => new ReceiptResource($show->handle($posted->id))]);
    }

    public function void(VoidReceiptRequest $request, string $receipt, VoidReceipt $void, ShowReceipt $show): JsonResponse
    {
        $voided = $void->handle($receipt, $request->reason(), $request->user());

        return response()->json(['data' => new ReceiptResource($show->handle($voided->id))]);
    }
}

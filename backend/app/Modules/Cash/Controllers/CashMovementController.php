<?php

declare(strict_types=1);

namespace App\Modules\Cash\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Cash\Actions\RecordCashOut;
use App\Modules\Cash\Requests\CashOutRequest;
use App\Modules\Cash\Resources\CashMovementResource;
use Illuminate\Http\JsonResponse;

final class CashMovementController extends Controller
{
    public function store(CashOutRequest $request, RecordCashOut $record): JsonResponse
    {
        $movement = $record->handle($request->cashOutData(), $request->user())->loadMissing('user:id,name');

        // 200 for a retry answered with the movement its ref already recorded.
        return response()->json(['data' => new CashMovementResource($movement)], $movement->wasRecentlyCreated ? 201 : 200);
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Cash\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Cash\Actions\CloseShift;
use App\Modules\Cash\Actions\OpenShift;
use App\Modules\Cash\Queries\CurrentShift;
use App\Modules\Cash\Queries\ListShifts;
use App\Modules\Cash\Queries\ShowShift;
use App\Modules\Cash\Requests\CloseShiftRequest;
use App\Modules\Cash\Requests\OpenShiftRequest;
use App\Modules\Cash\Requests\ViewShiftsRequest;
use App\Modules\Cash\Resources\ShiftResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class ShiftController extends Controller
{
    public function index(ViewShiftsRequest $request, ListShifts $list): JsonResponse
    {
        return PageList::response($list->handle($request->user(), $request->status(), $request->perPage()), ShiftResource::class);
    }

    public function current(ViewShiftsRequest $request, CurrentShift $current): JsonResponse
    {
        $shift = $current->handle();

        return response()->json(['data' => $shift === null ? null : new ShiftResource($shift)]);
    }

    public function show(ViewShiftsRequest $request, string $shift, ShowShift $show): JsonResponse
    {
        return response()->json(['data' => new ShiftResource($show->handle($shift, $request->user()))]);
    }

    public function store(OpenShiftRequest $request, OpenShift $open, ShowShift $show): JsonResponse
    {
        $shift = $open->handle($request->shiftData(), $request->user());

        // 200 for a retry answered with the shift its ref already opened.
        return response()->json(
            ['data' => new ShiftResource($show->handle($shift->id, $request->user()))],
            $shift->wasRecentlyCreated ? 201 : 200,
        );
    }

    public function close(CloseShiftRequest $request, string $shift, CloseShift $close, ShowShift $show): JsonResponse
    {
        $closed = $close->handle($shift, $request->closeData(), $request->user());

        return response()->json(['data' => new ShiftResource($show->handle($closed->id, $request->user()))]);
    }
}

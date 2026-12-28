<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Prescriptions\Queries\ComparePrescriptions;
use App\Modules\Prescriptions\Requests\CompareRequest;
use App\Modules\Prescriptions\Resources\PrescriptionListResource;
use Illuminate\Http\JsonResponse;

final class CompareController extends Controller
{
    public function __invoke(CompareRequest $request, ComparePrescriptions $compare): JsonResponse
    {
        $result = $compare->handle($request->validated('a'), $request->validated('b'));

        return response()->json(['data' => [
            'a' => new PrescriptionListResource($result['a']),
            'b' => new PrescriptionListResource($result['b']),
            'deltas' => $result['deltas'],
        ]]);
    }
}

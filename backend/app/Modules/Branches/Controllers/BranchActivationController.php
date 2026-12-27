<?php

declare(strict_types=1);

namespace App\Modules\Branches\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branches\Actions\SetBranchActive;
use App\Modules\Branches\Models\Branch;
use App\Modules\Branches\Requests\ToggleBranchRequest;
use App\Modules\Branches\Resources\BranchResource;
use Illuminate\Http\JsonResponse;

final class BranchActivationController extends Controller
{
    public function activate(ToggleBranchRequest $request, Branch $branch, SetBranchActive $setActive): JsonResponse
    {
        return response()->json(['data' => new BranchResource($setActive->handle($branch, true))]);
    }

    public function deactivate(ToggleBranchRequest $request, Branch $branch, SetBranchActive $setActive): JsonResponse
    {
        return response()->json(['data' => new BranchResource($setActive->handle($branch, false))]);
    }
}

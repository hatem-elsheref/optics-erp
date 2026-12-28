<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Models\User;
use App\Modules\Prescriptions\Queries\ListExaminers;
use App\Modules\Prescriptions\Requests\ListExaminersRequest;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Http\JsonResponse;

final class ExaminerController extends Controller
{
    public function __invoke(ListExaminersRequest $request, ListExaminers $listExaminers, CurrentBranch $branch): JsonResponse
    {
        $examiners = $listExaminers->handle($branch->id())
            ->map(fn (User $user): array => ['id' => $user->id, 'name' => $user->name])
            ->all();

        return response()->json(['data' => $examiners]);
    }
}

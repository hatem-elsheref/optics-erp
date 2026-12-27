<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\SetUserActive;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Requests\ToggleUserRequest;
use App\Modules\Auth\Resources\UserResource;
use Illuminate\Http\JsonResponse;

final class UserActivationController extends Controller
{
    public function activate(ToggleUserRequest $request, User $user, SetUserActive $setUserActive): JsonResponse
    {
        return response()->json(['data' => new UserResource($setUserActive->handle($user, true, $request->user()))]);
    }

    public function deactivate(ToggleUserRequest $request, User $user, SetUserActive $setUserActive): JsonResponse
    {
        return response()->json(['data' => new UserResource($setUserActive->handle($user, false, $request->user()))]);
    }
}

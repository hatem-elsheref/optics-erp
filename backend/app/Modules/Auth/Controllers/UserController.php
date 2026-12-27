<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\SaveUser;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListUsers;
use App\Modules\Auth\Requests\ListUsersRequest;
use App\Modules\Auth\Requests\StoreUserRequest;
use App\Modules\Auth\Requests\UpdateUserRequest;
use App\Modules\Auth\Requests\ViewUserRequest;
use App\Modules\Auth\Resources\UserResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class UserController extends Controller
{
    public function index(ListUsersRequest $request, ListUsers $listUsers): JsonResponse
    {
        $page = $listUsers->handle($request->user(), $request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, UserResource::class);
    }

    public function show(ViewUserRequest $request, User $user): JsonResponse
    {
        return response()->json(['data' => new UserResource($user)]);
    }

    public function store(StoreUserRequest $request, SaveUser $saveUser): JsonResponse
    {
        $user = $saveUser->handle($request->userData(), $request->user());

        return response()->json(['data' => new UserResource($user)], 201);
    }

    public function update(UpdateUserRequest $request, User $user, SaveUser $saveUser): JsonResponse
    {
        $user = $saveUser->handle($request->userData(), $request->user(), $user);

        return response()->json(['data' => new UserResource($user)]);
    }
}

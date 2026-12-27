<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\DismissPasswordRequest;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Queries\ListPasswordRequests;
use App\Modules\Auth\Requests\DismissPasswordRequestRequest;
use App\Modules\Auth\Requests\ListPasswordRequestsRequest;
use App\Modules\Auth\Resources\PasswordRequestResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

final class PasswordRequestController extends Controller
{
    public function index(ListPasswordRequestsRequest $request, ListPasswordRequests $listRequests): JsonResponse
    {
        $page = $listRequests->handle($request->user(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, PasswordRequestResource::class);
    }

    public function dismiss(
        DismissPasswordRequestRequest $request,
        PasswordResetRequest $passwordRequest,
        DismissPasswordRequest $dismiss,
    ): Response {
        $dismiss->handle($passwordRequest, $request->user());

        return response()->noContent();
    }
}

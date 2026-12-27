<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\AuthenticateUser;
use App\Modules\Auth\Requests\LoginRequest;
use App\Modules\Auth\Resources\MeResource;
use Illuminate\Http\JsonResponse;

final class LoginController extends Controller
{
    public function __invoke(LoginRequest $request, AuthenticateUser $authenticate): JsonResponse
    {
        return response()->json(['data' => new MeResource($authenticate->handle($request->credentials()))]);
    }
}

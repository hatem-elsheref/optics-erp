<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\RequestPasswordReset;
use App\Modules\Auth\Requests\ForgotPasswordRequest;
use Illuminate\Http\JsonResponse;

final class ForgotPasswordController extends Controller
{
    /** The same answer whether or not anyone signs in with that login. */
    public function __invoke(ForgotPasswordRequest $request, RequestPasswordReset $requestReset): JsonResponse
    {
        $requestReset->handle($request->passwordRequest());

        return response()->json(['data' => null], 202);
    }
}

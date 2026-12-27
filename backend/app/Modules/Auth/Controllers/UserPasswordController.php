<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\ResetUserPassword;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Requests\ResetUserPasswordRequest;
use Illuminate\Http\Response;

final class UserPasswordController extends Controller
{
    public function __invoke(ResetUserPasswordRequest $request, User $user, ResetUserPassword $resetPassword): Response
    {
        $resetPassword->handle($user, $request->passwordData(), $request->user());

        return response()->noContent();
    }
}

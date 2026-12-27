<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\ChangeOwnPassword;
use App\Modules\Auth\Requests\ChangeOwnPasswordRequest;
use Illuminate\Http\Response;

final class PasswordController extends Controller
{
    public function __invoke(ChangeOwnPasswordRequest $request, ChangeOwnPassword $changePassword): Response
    {
        $changePassword->handle($request->user(), $request->newPassword());

        return response()->noContent();
    }
}

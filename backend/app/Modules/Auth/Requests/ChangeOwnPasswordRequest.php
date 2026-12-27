<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\NewPassword;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Auth;

final class ChangeOwnPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string', 'current_password'],
            'password' => ['required', 'string', 'min:8', 'max:255', 'confirmed'],
        ];
    }

    public function newPassword(): NewPassword
    {
        return new NewPassword(
            $this->validated('password'),
            $this->hasSession() ? $this->session()->getId() : null,
            $this->hasSession() && $this->cookie(Auth::guard('web')->getRecallerName()) !== null,
        );
    }
}

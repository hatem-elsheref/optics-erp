<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\PasswordRequestData;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

final class ForgotPasswordRequest extends FormRequest
{
    /** Like signing in: only the SPA on this host, which has a session and a CSRF token. */
    public function authorize(): bool
    {
        return $this->hasSession();
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            // A phone number in any local or international form, or a username.
            'login' => ['required', 'string', 'max:255'],
        ];
    }

    public function passwordRequest(): PasswordRequestData
    {
        return new PasswordRequestData(Str::trim($this->validated('login')), $this->ip(), $this->userAgent());
    }
}

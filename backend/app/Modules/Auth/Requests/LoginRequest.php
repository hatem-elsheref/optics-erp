<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\Credentials;
use Illuminate\Foundation\Http\FormRequest;

final class LoginRequest extends FormRequest
{
    /** Signing in makes a session, which only the SPA on this host has. */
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
            'password' => ['required', 'string', 'max:255'],
            'remember' => ['boolean'],
        ];
    }

    public function credentials(): Credentials
    {
        return new Credentials(
            $this->validated('login'),
            $this->validated('password'),
            (string) $this->ip(),
            $this->boolean('remember'),
        );
    }
}

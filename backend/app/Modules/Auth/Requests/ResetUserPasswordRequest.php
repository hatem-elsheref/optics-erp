<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\ResetPasswordData;
use App\Modules\Auth\Support\PasswordRules;
use Illuminate\Foundation\Http\FormRequest;

final class ResetUserPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('user'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'password' => PasswordRules::for($this->route('user')),
        ];
    }

    public function passwordData(): ResetPasswordData
    {
        return new ResetPasswordData($this->validated('password'));
    }
}

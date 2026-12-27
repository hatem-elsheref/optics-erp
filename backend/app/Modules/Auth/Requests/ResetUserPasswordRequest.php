<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\ResetPasswordData;
use App\Modules\Auth\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class ResetUserPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('user'));
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'password' => ['required', 'string', 'min:8', 'max:255'],
        ];
    }

    public function passwordData(): ResetPasswordData
    {
        $target = $this->route('user');
        $self = $target instanceof User && $target->is($this->user());

        return new ResetPasswordData($this->validated('password'), $self && $this->hasSession() ? $this->session()->getId() : null);
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Models\User;
use App\Modules\Auth\Requests\Concerns\ValidatesUserInput;
use App\Modules\Auth\Support\PasswordRules;
use Illuminate\Foundation\Http\FormRequest;

final class StoreUserRequest extends FormRequest
{
    use ValidatesUserInput {
        rules as userRules;
    }

    public function authorize(): bool
    {
        return $this->user()->can('create', User::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        // The person is not there yet: the password is compared with the login being typed.
        $login = array_filter($this->only(['phone', 'username']), is_string(...));

        return $this->userRules() + ['password' => PasswordRules::for(new User($login))];
    }
}

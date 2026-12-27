<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Requests\Concerns\ValidatesUserInput;
use Illuminate\Foundation\Http\FormRequest;

/** A full replace of everything but the password, which has its own request. */
final class UpdateUserRequest extends FormRequest
{
    use ValidatesUserInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('user'));
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Requests\Concerns\ValidatesRoleInput;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateRoleRequest extends FormRequest
{
    use ValidatesRoleInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('role'));
    }
}

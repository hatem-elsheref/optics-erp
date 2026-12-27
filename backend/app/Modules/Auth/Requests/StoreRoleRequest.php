<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Requests\Concerns\ValidatesRoleInput;
use Illuminate\Foundation\Http\FormRequest;

final class StoreRoleRequest extends FormRequest
{
    use ValidatesRoleInput;

    public function authorize(): bool
    {
        return $this->user()->can('create', Role::class);
    }
}

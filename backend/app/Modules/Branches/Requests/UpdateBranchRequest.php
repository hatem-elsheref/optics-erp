<?php

declare(strict_types=1);

namespace App\Modules\Branches\Requests;

use App\Modules\Branches\Requests\Concerns\ValidatesBranchInput;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateBranchRequest extends FormRequest
{
    use ValidatesBranchInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('branch'));
    }
}

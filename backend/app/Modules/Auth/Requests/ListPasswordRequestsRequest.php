<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Models\PasswordResetRequest;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

final class ListPasswordRequestsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', PasswordResetRequest::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return PageList::rules();
    }
}

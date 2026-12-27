<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

final class DismissPasswordRequestRequest extends FormRequest
{
    /** The policy's own answer, so a request for someone out of reach is a 404 and not a 403. */
    public function authorize(): Response
    {
        return Gate::inspect('dismiss', $this->route('passwordRequest'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Branches\Requests\Concerns;

use App\Modules\Branches\Data\BranchData;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** What a branch may hold, the same for creating and replacing one. */
trait ValidatesBranchInput
{
    /** Stored uppercase, so it is checked uppercase. */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('code'))) {
            $this->merge(['code' => Str::upper($this->input('code'))]);
        }
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $branch = $this->route('branch');

        return [
            // Goes into document numbers: letters, digits, dashes and underscores.
            'code' => ['required', 'string', 'max:16', 'alpha_dash:ascii', Rule::unique(Branch::class, 'code')->ignore($branch)],
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function branchData(): BranchData
    {
        return new BranchData(
            $this->validated('code'),
            $this->validated('name'),
            $this->validated('phone'),
            $this->validated('address'),
        );
    }
}

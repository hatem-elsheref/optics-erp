<?php

declare(strict_types=1);

namespace App\Modules\Branches\Requests\Concerns;

use App\Modules\Branches\Data\BranchData;
use App\Modules\Branches\Enums\BranchKind;
use App\Modules\Branches\Models\Branch;
use App\Modules\Branches\Support\BranchRules;
use Illuminate\Validation\Rule;

/** What a branch may hold, the same for creating and replacing one. */
trait ValidatesBranchInput
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('code'))) {
            $this->merge(['code' => BranchRules::normaliseCode($this->input('code'))]);
        }
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $branch = $this->route('branch');

        return [
            'code' => [...BranchRules::code(), Rule::unique(Branch::class, 'code')->ignore($branch)],
            'name' => BranchRules::name(),
            'kind' => ['sometimes', 'required', Rule::in(array_column(BranchKind::cases(), 'value'))],
            'phone' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:255'],
        ];
    }

    public function branchData(): BranchData
    {
        $kind = $this->validated('kind');

        return new BranchData(
            $this->validated('code'),
            $this->validated('name'),
            $this->validated('phone'),
            $this->validated('address'),
            $kind === null ? null : BranchKind::from($kind),
        );
    }
}

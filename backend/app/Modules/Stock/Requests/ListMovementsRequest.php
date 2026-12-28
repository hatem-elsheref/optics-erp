<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Models\StockLevel;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

final class ListMovementsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', StockLevel::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'string'],
            ...PageList::rules(),
        ];
    }

    /** The branch asked about, else the current one; whether the viewer may read it is the Query's to check. */
    public function branchId(): string
    {
        $branch = app(CurrentBranch::class);
        $asked = $this->validated('branch_id');

        if ($asked !== null) {
            return strtolower($asked);
        }

        return $branch->has() ? $branch->id() : ApiError::make('branch', 'branch_required');
    }
}

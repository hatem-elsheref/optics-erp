<?php

declare(strict_types=1);

namespace App\Modules\Branches\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Branches\Data\BranchData;
use App\Modules\Branches\Models\Branch;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

final class UpdateBranch
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Branch $branch, BranchData $data): Branch
    {
        return DB::transaction(function () use ($branch, $data): Branch {
            // Read again under lock, so "before" in the trail is what this write replaces.
            $branch = Branch::query()->lockForUpdate()->findOrFail($branch->id);
            $branch->fill($data->attributes());
            $changed = array_keys($branch->getDirty());

            if ($changed === []) {
                return $branch;
            }

            // Issued document numbers carry the code.
            if (in_array('code', $changed, true) && DB::table('document_sequences')->where('branch_id', $branch->id)->exists()) {
                ApiError::make('code', 'code_locked');
            }

            $before = array_intersect_key($branch->getRawOriginal(), array_flip($changed));
            $branch->save();

            $this->audit->handle(new AuditEntry(
                event: 'branch.updated',
                subject: $branch,
                subjectLabel: $branch->name,
                data: ['before' => $before, 'after' => $branch->only($changed)],
            ));

            return $branch;
        }, attempts: 3);
    }
}

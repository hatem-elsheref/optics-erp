<?php

declare(strict_types=1);

namespace App\Modules\Branches\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;

/** Opens or closes a branch. Asking for the state it is already in changes and records nothing. */
final class SetBranchActive
{
    public function __construct(
        private readonly GuardBranchLimit $limit,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Branch $branch, bool $active): Branch
    {
        return DB::transaction(function () use ($branch, $active): Branch {
            $branch = Branch::query()->lockForUpdate()->findOrFail($branch->id);

            if ($branch->is_active === $active) {
                return $branch;
            }

            if ($active) {
                $this->limit->handle();
            }

            $branch->update(['is_active' => $active]);

            $this->audit->handle(new AuditEntry(
                event: $active ? 'branch.activated' : 'branch.deactivated',
                subject: $branch,
                subjectLabel: $branch->name,
            ));

            return $branch;
        }, attempts: 3);
    }
}

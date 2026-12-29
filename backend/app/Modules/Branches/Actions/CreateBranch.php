<?php

declare(strict_types=1);

namespace App\Modules\Branches\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Branches\Data\BranchData;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;

final class CreateBranch
{
    public function __construct(
        private readonly GuardBranchLimit $limit,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(BranchData $data): Branch
    {
        // Retried: two creations at once deadlock on the limit's lock, and the second then counts the first.
        return DB::transaction(function () use ($data): Branch {
            $this->limit->handle();

            $branch = Branch::query()->create($data->attributes());

            $this->audit->handle(new AuditEntry(
                event: 'branch.created',
                subject: $branch,
                subjectLabel: $branch->name,
                data: $branch->only(['code', 'name', 'phone', 'address', 'kind']),
            ));

            return $branch;
        }, attempts: 3);
    }
}

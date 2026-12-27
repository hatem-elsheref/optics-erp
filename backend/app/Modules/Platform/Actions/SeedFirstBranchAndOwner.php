<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Auth\Actions\CreateOwner;
use App\Modules\Auth\Data\OwnerData;
use App\Modules\Branches\Actions\CreateBranch;
use App\Modules\Branches\Data\BranchData;
use App\Modules\Platform\Data\OnboardingData;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\DB;

/** Runs inside the tenant: the first branch and the owner, both or neither, logged as done by "platform". */
final class SeedFirstBranchAndOwner
{
    public function __construct(
        private readonly CreateBranch $createBranch,
        private readonly CreateOwner $createOwner,
    ) {}

    public function handle(OnboardingData $data, string $password): void
    {
        Context::scope(function () use ($data, $password): void {
            DB::transaction(function () use ($data, $password): void {
                // A shop made by hand may already have the branch.
                $branchId = DB::table('branches')->where('code', $data->branchCode)->value('id')
                    ?? $this->createBranch->handle(new BranchData($data->branchCode, $data->branchName))->id;

                $this->createOwner->handle(new OwnerData(
                    $data->ownerName,
                    $data->ownerPhone,
                    $data->ownerUsername,
                    $password,
                    $branchId,
                ));
            });
        }, hidden: [RecordAudit::ACTOR_NAME => 'platform']);
    }
}

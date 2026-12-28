<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Data\OwnerData;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Creates a shop's first owner, when there is nobody yet to act as: onboarding only. Staff added by people go
 * through SaveUser, which guards what the actor may give.
 */
final class CreateOwner
{
    public function __construct(
        private readonly GuardUserLimit $limit,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(OwnerData $data): void
    {
        DB::transaction(function () use ($data): void {
            $this->limit->handle();

            $role = Role::query()->where('slug', 'owner')->firstOrFail();
            $user = User::query()->create([
                'name' => $data->name,
                'phone' => $data->phone,
                'username' => $data->username,
                'password' => $data->password,
                'role_id' => $role->id,
            ]);
            $user->branches()->attach($data->branchId);

            $this->audit->handle(new AuditEntry(
                event: 'user.created',
                severity: Severity::Notice,
                subject: $user,
                subjectLabel: $user->name,
                data: [
                    'name' => $user->name,
                    'phone' => $user->phone,
                    'username' => $user->username,
                    'role_id' => $role->id,
                    'role' => $role->name,
                    'role_slug' => $role->slug,
                    'branch_ids' => [$data->branchId],
                    'permissions_grant' => [],
                    'permissions_deny' => [],
                ],
                branchIds: [$data->branchId],
            ));
        });
    }
}

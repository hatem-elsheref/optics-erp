<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;

// The guard on the dashboard's cost: every block read, with more than one row behind each, and no query per row.
it('reads the whole dashboard of a full-permission reader in no more queries than this', function () {
    $branches = Branch::factory()->count(3)->create();
    $owner = User::factory()->create(['role_id' => Role::factory()->create([
        'permissions' => ['users.manage', 'branches.manage', 'branches.all', 'audit.view', 'products.view', 'stock.transfer'],
    ])->id]);
    $staff = User::factory()->count(3)->create();
    $staff->each(fn (User $user) => $user->branches()->attach($branches->modelKeys()));
    $staff->each(fn (User $user) => PasswordResetRequest::query()->create([
        'user_id' => $user->id, 'status' => PasswordRequestStatus::Pending,
    ]));
    User::factory()->count(2)->create();

    foreach (['auth.login', 'auth.login_failed'] as $event) {
        AuditEvent::query()->create([
            'occurred_at' => now()->utc(), 'event' => $event, 'severity' => Severity::Info,
            'branch_id' => $branches->first()->id, 'subject_type' => 'user', 'subject_id' => $staff->first()->id,
        ]);
    }

    DB::connection('tenant')->enableQueryLog();
    $data = $this->actingAs($owner, 'sanctum')
        ->getJson($this->tenantUrl('/api/dashboard'), ['X-Branch-Id' => $branches->first()->id])
        ->assertOk()
        ->json('data');
    $queries = DB::connection('tenant')->getQueryLog();
    DB::connection('tenant')->disableQueryLog();

    expect(array_keys($data))->toBe([
        'tenant', 'staff', 'branches', 'activity', 'today', 'password_requests', 'branches_today', 'unassigned_users',
        'low_stock_by_branch', 'low_stock', 'transfers_incoming_by_branch', 'transfers_incoming', 'attention',
    ])->and(count($queries))->toBeLessThanOrEqual(26);
});

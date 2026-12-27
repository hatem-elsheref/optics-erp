<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Support\Facades\Route;
use Tests\Support\Fixtures\BranchOwnedThing;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    // Stand-ins for a branch-scoped route group; the first real one comes with phase 1.
    Route::middleware(['api', 'tenant', 'auth:sanctum', 'branch'])->prefix('api/_test')->group(function (): void {
        Route::get('branch', fn () => ['data' => app(CurrentBranch::class)->id()]);
        Route::get('things/{thing}', fn (BranchOwnedThing $thing) => ['data' => $thing->id]);
        Route::get('boom', fn () => abort(404));
        Route::post('branch', fn () => ['data' => 'written']);
        Route::post('things/{thing}', fn (BranchOwnedThing $thing) => ['data' => $thing->id]);
    });

    $role = Role::factory()->create(['permissions' => []]);
    $this->user = User::factory()->create(['username' => 'sara', 'password' => 'secret-pass', 'role_id' => $role->id]);
    $this->mine = Branch::factory()->create();
    $this->other = Branch::factory()->create();
    $this->user->branches()->attach($this->mine->id);

    $this->visit = fn (?string $branchId, string $path = '/api/_test/branch') => $this->actingAs($this->user, 'sanctum')
        ->getJson($this->tenantUrl($path), $branchId === null ? [] : ['X-Branch-Id' => $branchId]);
});

it('requires the X-Branch-Id header', function (?string $header) {
    ($this->visit)($header)->assertStatus(422)->assertJsonPath('errors.branch.0.code', 'branch_required');
})->with(['missing' => [null], 'empty' => ['']]);

it('rejects an unknown or deactivated branch', function (Closure $id) {
    ($this->visit)($id->call($this))->assertStatus(422)->assertJsonPath('errors.branch.0.code', 'branch_unknown');
})->with([
    'unknown' => [fn () => '01ARZ3NDEKTSV4RRFFQ69G5FAV'],
    'deactivated' => [function () {
        $this->mine->update(['is_active' => false]);

        return $this->mine->id;
    }],
]);

it('forbids a branch the user may not reach', function () {
    ($this->visit)($this->other->id)->assertStatus(403)->assertJsonPath('errors.branch.0.code', 'branch_forbidden');
});

it('lets a user with branches.all into any active branch', function () {
    $this->user->update(['permissions_grant' => ['branches.all']]);

    ($this->visit)($this->other->id)->assertOk()->assertJsonPath('data', $this->other->id);
});

it('forbids a branch removed from the user while their session is open', function () {
    $browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
    $visit = fn () => $browser->send('GET', '/api/_test/branch', server: ['HTTP_X_BRANCH_ID' => $this->mine->id]);
    $browser->send('POST', '/api/auth/login', ['login' => 'sara', 'password' => 'secret-pass'])->assertOk();
    $visit()->assertOk();

    $this->user->branches()->detach($this->mine->id);

    $visit()->assertStatus(403)->assertJsonPath('errors.branch.0.code', 'branch_forbidden');
});

it('sets the current branch for the request', function () {
    ($this->visit)($this->mine->id)->assertOk()->assertJsonPath('data', $this->mine->id);
});

it('clears the current branch after the response', function (string $path) {
    ($this->visit)($this->mine->id, $path);

    expect(app(CurrentBranch::class)->has())->toBeFalse();
})->with(['answered' => ['/api/_test/branch'], 'failed' => ['/api/_test/boom']]);

it('authenticates before it looks at the branch', function () {
    $this->getJson($this->tenantUrl('/api/_test/branch'))->assertStatus(401)->assertJsonPath('errors.auth.0.code', 'unauthenticated');
});

it('resolves the branch before route models are bound', function () {
    $current = app(CurrentBranch::class);
    $things = [];

    foreach (['mine' => $this->mine, 'other' => $this->other] as $key => $branch) {
        $current->set($branch);
        $things[$key] = BranchOwnedThing::create(['name' => $key]);
    }

    $current->clear();

    ($this->visit)($this->mine->id, "/api/_test/things/{$things['mine']->id}")->assertOk()->assertJsonPath('data', $things['mine']->id);
    ($this->visit)($this->mine->id, "/api/_test/things/{$things['other']->id}")
        ->assertNotFound()
        ->assertJsonPath('errors.resource.0.code', 'not_found');
});

it('refuses a write on a suspended tenant before looking at the branch or the bound model', function (string $path) {
    // The tenant record is central, so the wrapping tenant transaction does not roll this back.
    $original = Tenant::findOrFail('test')->only(['status', 'trial_ends_at']);

    try {
        Tenant::findOrFail('test')->update(['status' => TenantStatus::Suspended]);
        TenantProfile::forget('test');

        $this->actingAs($this->user, 'sanctum')
            ->postJson($this->tenantUrl($path))
            ->assertStatus(402)
            ->assertJsonPath('errors.tenant.0.code', 'tenant_suspended');
    } finally {
        Tenant::findOrFail('test')->update($original);
        TenantProfile::forget('test');
    }
})->with([
    'no branch header' => ['/api/_test/branch'],
    'missing bound model' => ['/api/_test/things/01ARZ3NDEKTSV4RRFFQ69G5FAV'],
]);

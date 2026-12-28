<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Actions\AddFamilyMember;
use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Data\FamilyMemberData;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Tests\Support\WithoutTenantTransaction;

// A retry happens only in a real outermost transaction: no wrapping transaction, so the rows written here are deleted
// by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'FRETRY']);
    $this->actor = User::factory()->create();
    app(CurrentBranch::class)->set($this->branch);
    $this->holder = Customer::factory()->create([
        'name' => 'Hassan', 'mobile' => '01011112222', 'created_by' => $this->actor->id, 'created_branch_id' => $this->branch->id,
    ]);
});

afterEach(function () {
    $ids = Customer::query()->where('created_by', $this->actor->id)->pluck('id');
    $families = Customer::query()->whereKey($ids)->whereNotNull('family_id')->pluck('family_id')->unique();
    AuditEvent::query()->whereIn('subject_id', [...$ids, ...$families])->delete();
    Customer::query()->whereKey($ids)->update(['family_id' => null]);
    Family::query()->whereKey($families)->update(['holder_customer_id' => null]);
    Family::query()->whereKey($families)->delete();
    Customer::query()->whereKey($ids)->delete();
    DB::table('document_sequences')->where('branch_id', str_repeat('0', 26))->delete();
    $role = $this->actor->role_id;
    $this->actor->delete();
    DB::table('roles')->where('id', $role)->delete();
    $this->branch->delete();
});

it('makes one family and one member when the transaction is retried after a deadlock', function () {
    $attempts = 0;
    Event::listen('eloquent.created: '.Customer::class, function () use (&$attempts): void {
        if (++$attempts === 1) {
            throw new QueryException('tenant', 'insert into customers', [], new PDOException('Deadlock found when trying to get lock'));
        }
    });

    $memberId = app(AddFamilyMember::class)->handle(
        $this->holder,
        new FamilyMemberData(Relationship::Child, customer: new CustomerData(name: 'Laila')),
        $this->actor,
    );

    $family = Family::query()->where('holder_customer_id', $this->holder->id)->sole();
    expect($attempts)->toBe(2)
        ->and($this->holder->family_id)->toBe($family->id)
        ->and(Customer::query()->findOrFail($memberId)->name)->toBe('Laila')
        ->and($family->members()->pluck('name')->sort()->values()->all())->toBe(['Hassan', 'Laila'])
        ->and(AuditEvent::query()->where('subject_id', $family->id)->where('event', 'family.member_added')->count())->toBe(1);
});

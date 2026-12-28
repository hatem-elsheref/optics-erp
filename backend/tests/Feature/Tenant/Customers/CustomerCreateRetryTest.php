<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Actions\CreateCustomer;
use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Models\Customer;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Tests\Support\WithoutTenantTransaction;

// A retry happens only in a real outermost transaction: no wrapping transaction, so the rows written here are deleted
// by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'RETRY']);
    $this->actor = User::factory()->create();
    app(CurrentBranch::class)->set($this->branch);
});

afterEach(function () {
    $ids = Customer::query()->where('created_by', $this->actor->id)->pluck('id');
    AuditEvent::query()->whereIn('subject_id', $ids)->delete();
    Customer::query()->whereKey($ids)->delete();
    DB::table('document_sequences')->where('branch_id', str_repeat('0', 26))->delete();
    $role = $this->actor->role_id;
    $this->actor->delete();
    DB::table('roles')->where('id', $role)->delete();
    $this->branch->delete();
});

it('stores the customer once when the transaction is retried after a deadlock', function () {
    $attempts = 0;
    Event::listen('eloquent.created: '.Customer::class, function () use (&$attempts): void {
        if (++$attempts === 1) {
            throw new QueryException('tenant', 'insert into customers', [], new PDOException('Deadlock found when trying to get lock'));
        }
    });

    $customer = app(CreateCustomer::class)->handle(new CustomerData(name: 'Ahmed', mobile: '01012345678'), $this->actor);

    $stored = Customer::query()->where('created_by', $this->actor->id)->get();
    expect($attempts)->toBe(2)
        ->and($stored)->toHaveCount(1)
        ->and($stored->first()->id)->toBe($customer->id)
        ->and($stored->first()->code)->toBe($customer->code)
        ->and(AuditEvent::query()->where('subject_id', $customer->id)->where('event', 'customer.created')->count())->toBe(1);
});

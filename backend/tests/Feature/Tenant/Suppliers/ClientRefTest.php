<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Shared\Documents\ClientRef;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

// A retry of the same payment, return or transfer (same `client_ref`) records it once and answers with it (200).

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->other = Branch::factory()->create(['code' => 'NASR']);
    $this->clerk = stockClerk(['suppliers.view', 'purchases.manage', 'products.view', 'supplier_payments.create',
        'stock.transfer', 'costs.view'], [$this->branch, $this->other]);
    $this->actingAs($this->clerk, 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
    stockUp($this->branch, $this->a, 10, '10');
    stockUp($this->other, $this->a, 10, '10');
    $this->ref = strtolower((string) Str::ulid());
});

afterEach(function () {
    expectStockConsistent();
    expectLedgerConsistent();
    expectAllocationsConsistent();
});

/** @param  array<string, mixed>  $data */
function paymentFrom(Branch $branch, array $data): TestResponse
{
    return test()->withHeader('X-Branch-Id', $branch->id)->postJson(test()->tenantUrl('/api/supplier-payments'), $data);
}

it('records a payment once for two tries with the same ref, and answers the second with it', function () {
    $body = paymentBody($this->supplier, '40.00', ['client_ref' => strtoupper($this->ref)]);

    $first = paymentWrite('POST', '', $body)->assertCreated();
    $second = paymentWrite('POST', '', $body)->assertOk()->assertJsonPath('data.number', 'SP-MAADI-2027-000001');

    expect($second->json('data.id'))->toBe($first->json('data.id'))
        ->and(SupplierPayment::query()->acrossBranches()->count())->toBe(1)
        ->and(DB::table('supplier_ledger')->where('type', 'payment')->count())->toBe(1)
        ->and($this->supplier->fresh()->balance)->toBe('-40.00')
        // The retry took no number.
        ->and(DB::table('document_sequences')->where(['branch_id' => $this->branch->id, 'type' => 'payment'])
            ->value('next_number'))->toBe(2);
});

it('refuses a payment ref reused for another supplier or from another branch', function () {
    paymentWrite('POST', '', paymentBody($this->supplier, '40.00', ['client_ref' => $this->ref]))->assertCreated();

    expectCode(paymentWrite('POST', '', paymentBody(Supplier::factory()->create(), '40.00', ['client_ref' => $this->ref])),
        'client_ref', 'unique');
    expectCode(paymentFrom($this->other, paymentBody($this->supplier, '40.00', ['client_ref' => $this->ref])),
        'client_ref', 'unique');
    expect(SupplierPayment::query()->acrossBranches()->count())->toBe(1);
});

it('takes only a ULID as the ref', function () {
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '40.00', ['client_ref' => 'twice'])), 'client_ref', 'ulid');
});

it('records a return once for two tries with the same ref: one set of movements, one ledger entry', function () {
    $body = returnBody($this->supplier, [[$this->a, 2, '10']], ['client_ref' => $this->ref]);

    $first = returnWrite($body)->assertCreated();
    $second = returnWrite($body)->assertOk();

    expect($second->json('data.id'))->toBe($first->json('data.id'))
        ->and(DB::table('supplier_returns')->count())->toBe(1)
        ->and(DB::table('stock_movements')->where('type', 'supplier_return')->count())->toBe(1)
        ->and(DB::table('supplier_ledger')->where('type', 'return')->count())->toBe(1)
        ->and(levelAt($this->branch, $this->a)->quantity)->toBe(8);
});

it('refuses a return ref reused for another supplier', function () {
    returnWrite(returnBody($this->supplier, [[$this->a, 2, '10']], ['client_ref' => $this->ref]))->assertCreated();

    expectCode(returnWrite(returnBody(Supplier::factory()->create(), [[$this->a, 2, '10']], ['client_ref' => $this->ref])),
        'client_ref', 'unique');
    expect(levelAt($this->branch, $this->a)->quantity)->toBe(8);
});

it('sends a transfer once for two tries with the same ref, and refuses the ref from another branch', function () {
    $body = transferBody([[$this->a, 3]], extra: ['client_ref' => $this->ref]);

    $first = transferWrite('', $body)->assertCreated();
    $second = transferWrite('', $body)->assertOk()->assertJsonPath('data.status', 'sent');

    expect($second->json('data.id'))->toBe($first->json('data.id'))
        ->and(StockTransfer::query()->count())->toBe(1)
        ->and(DB::table('stock_movements')->where('type', 'transfer_out')->count())->toBe(1)
        ->and(levelAt($this->branch, $this->a)->quantity)->toBe(7);

    expectCode(transferWrite('', transferBody([[$this->a, 3]], $this->branch, ['client_ref' => $this->ref]), $this->other),
        'client_ref', 'unique');
    expect(levelAt($this->other, $this->a)->quantity)->toBe(10);
});

it('answers with the document another try recorded first when both meet at the unique index', function () {
    $winner = paymentWrite('POST', '', paymentBody($this->supplier, '40.00'))->assertCreated()->json('data.id');
    $raced = fn (bool $same) => ClientRef::once($this->ref, SupplierPayment::class, fn (SupplierPayment $p): bool => $same,
        function () use ($winner): never {
            // The other try committed between the lookup and this insert.
            DB::table('supplier_payments')->where('id', $winner)->update(['client_ref' => test()->ref]);
            throw new UniqueConstraintViolationException('tenant', 'insert', [], new PDOException('Duplicate entry'));
        });

    expect($raced(true)->id)->toBe($winner)
        ->and(fn () => $raced(false))->toThrow(ApiError::class);
});

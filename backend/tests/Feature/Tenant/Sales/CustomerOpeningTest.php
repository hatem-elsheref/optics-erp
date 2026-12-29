<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Models\CustomerLedgerEntry;
use Carbon\CarbonImmutable;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    // 23:30 UTC on 9 March is already 10 March in Cairo.
    $this->travelTo(CarbonImmutable::parse('2027-03-09 23:30:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->customer = Customer::factory()->create(['name' => 'منى']);
    $this->actingAs($this->clerk = salesClerk(), 'sanctum');
});

function customerOpening(array $data): TestResponse
{
    return customerAccountWrite('POST', '/'.test()->customer->id.'/opening-balance', $data);
}

it('sets an opening balance once, dated in the past, as a ledger entry of the whole shop', function () {
    customerOpening(['amount' => '350.00', 'occurred_on' => '2026-12-01'])->assertOk()
        ->assertJsonPath('data.id', $this->customer->id)
        ->assertJsonPath('data.balance', '350.00')
        ->assertJsonPath('data.opening_balance_set', true);

    $entry = CustomerLedgerEntry::query()->sole();
    expect($entry->type->value)->toBe('opening')
        ->and($entry->amount)->toBe('350.00')
        ->and($entry->balance_after)->toBe('350.00')
        ->and($entry->branch_id)->toBeNull()
        ->and($entry->source_type)->toBe('customer')
        ->and($entry->source_id)->toBe($this->customer->id)
        ->and($entry->occurred_on->toDateString())->toBe('2026-12-01')
        ->and($entry->user_id)->toBe($this->clerk->id)
        ->and($this->customer->fresh()->balance)->toBe('350.00');

    $event = AuditEvent::query()->where('event', 'customer.opening_set')->sole();
    expect($event->subject_id)->toBe($this->customer->id)
        ->and($event->data)->toBe(['amount' => '350.00', 'occurred_on' => '2026-12-01']);

    customerOpening(['amount' => '10.00', 'occurred_on' => '2027-01-01'])->assertUnprocessable()
        ->assertJsonPath('errors.amount.0.code', 'opening_already_set');
    expect(CustomerLedgerEntry::query()->count())->toBe(1);
    expectCustomerLedgerConsistent();
});

it('takes a credit the customer holds as a negative opening, after other entries too', function () {
    postCustomerEntries($this->customer, ['2027-02-01' => '300.00']);

    customerOpening(['amount' => '-120', 'occurred_on' => '2027-03-10'])->assertOk()
        ->assertJsonPath('data.balance', '180.00');

    expect(CustomerLedgerEntry::query()->where('type', 'opening')->sole()->balance_after)->toBe('180.00');
    expectCustomerLedgerConsistent();
});

it('shows a new customer with nothing owed and no opening yet', function () {
    $this->getJson($this->tenantUrl('/api/customers/'.$this->customer->id))->assertOk()
        ->assertJsonPath('data.balance', '0.00')
        ->assertJsonPath('data.opening_balance_set', false);
});

it('refuses a future date, a zero, and amounts it cannot store', function (array $data, string $field, string $code) {
    customerOpening($data)->assertUnprocessable()->assertJsonPath("errors.{$field}.0.code", $code);

    expect(CustomerLedgerEntry::query()->count())->toBe(0)
        ->and($this->customer->fresh()->opening_balance_set)->toBeFalse();
})->with([
    'tomorrow in Cairo' => [['amount' => '10', 'occurred_on' => '2027-03-11'], 'occurred_on', 'date_in_future'],
    'zero' => [['amount' => '0.00', 'occurred_on' => '2027-03-01'], 'amount', 'not_zero'],
    'minus zero' => [['amount' => '-0', 'occurred_on' => '2027-03-01'], 'amount', 'not_zero'],
    'three places' => [['amount' => '1.005', 'occurred_on' => '2027-03-01'], 'amount', 'decimal'],
    'too big' => [['amount' => '1000000000000', 'occurred_on' => '2027-03-01'], 'amount', 'between'],
    'not a number' => [['amount' => '1e3', 'occurred_on' => '2027-03-01'], 'amount', 'decimal'],
    'no amount' => [['occurred_on' => '2027-03-01'], 'amount', 'required'],
    'no date' => [['amount' => '10'], 'occurred_on', 'required'],
    'not a date' => [['amount' => '10', 'occurred_on' => '10/03/2027'], 'occurred_on', 'date_format'],
]);

it('accepts today in Cairo', function () {
    customerOpening(['amount' => '1', 'occurred_on' => '2027-03-10'])->assertOk()->assertJsonPath('data.balance', '1.00');
});

it('needs customers.manage and a branch', function () {
    $this->actingAs(salesClerk(['customers.view']), 'sanctum');
    customerOpening(['amount' => '1', 'occurred_on' => '2027-03-01'])->assertForbidden();

    $this->actingAs($this->clerk, 'sanctum')->flushHeaders();
    $this->postJson($this->tenantUrl('/api/customers/'.$this->customer->id.'/opening-balance'), [
        'amount' => '1', 'occurred_on' => '2027-03-01',
    ])->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');

    expect(CustomerLedgerEntry::query()->count())->toBe(0);
});

it('never takes the balance or the opening flag from a customer update', function () {
    customerAccountWrite('PATCH', '/'.$this->customer->id, ['balance' => '999.00', 'opening_balance_set' => true])
        ->assertOk();

    expect($this->customer->fresh()->balance)->toBe('0.00')
        ->and($this->customer->fresh()->opening_balance_set)->toBeFalse();
});

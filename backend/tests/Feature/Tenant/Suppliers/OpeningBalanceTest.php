<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use Carbon\CarbonImmutable;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    // 23:30 UTC on 9 March is already 10 March in Cairo.
    $this->travelTo(CarbonImmutable::parse('2027-03-09 23:30:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->supplier = Supplier::factory()->create(['name' => 'Hoya']);
    $this->actingAs($this->clerk = supplierClerk(), 'sanctum');
});

function opening(array $data): TestResponse
{
    return supplierWrite('POST', '/'.test()->supplier->id.'/opening-balance', $data);
}

it('sets an opening balance once, dated in the past, as a ledger entry of the whole shop', function () {
    opening(['amount' => '2500.50', 'occurred_on' => '2026-12-31'])->assertOk()
        ->assertJsonPath('data.balance', '2500.50')
        ->assertJsonPath('data.opening_balance_set', true)
        ->assertJsonPath('data.last_activity_on', '2026-12-31');

    $entry = SupplierLedgerEntry::query()->sole();
    expect($entry->type->value)->toBe('opening')
        ->and($entry->amount)->toBe('2500.50')
        ->and($entry->balance_after)->toBe('2500.50')
        ->and($entry->branch_id)->toBeNull()
        ->and($entry->source_type)->toBe('supplier')
        ->and($entry->source_id)->toBe($this->supplier->id)
        ->and($entry->occurred_on->toDateString())->toBe('2026-12-31')
        ->and($entry->user_id)->toBe($this->clerk->id);

    $event = AuditEvent::query()->where('event', 'supplier.opening_set')->sole();
    expect($event->subject_id)->toBe($this->supplier->id)
        ->and($event->data)->toBe(['amount' => '2500.50', 'occurred_on' => '2026-12-31']);

    opening(['amount' => '10.00', 'occurred_on' => '2027-01-01'])->assertUnprocessable()
        ->assertJsonPath('errors.amount.0.code', 'opening_already_set');
    expect(SupplierLedgerEntry::query()->count())->toBe(1);
    expectLedgerConsistent();
});

it('takes a credit with the supplier as a negative opening, after other entries too', function () {
    postEntries($this->supplier, ['2027-02-01' => '300.00']);

    opening(['amount' => '-120', 'occurred_on' => '2027-03-10'])->assertOk()
        ->assertJsonPath('data.balance', '180.00');

    // Ordered by date, the opening still comes after: its balance_after is the balance when it was saved.
    expect(SupplierLedgerEntry::query()->where('type', 'opening')->sole()->balance_after)->toBe('180.00');
    expectLedgerConsistent();
});

it('refuses a future date, a zero, and amounts it cannot store', function (array $data, string $field, string $code) {
    opening($data)->assertUnprocessable()->assertJsonPath("errors.{$field}.0.code", $code);

    expect(SupplierLedgerEntry::query()->count())->toBe(0)
        ->and($this->supplier->fresh()->opening_balance_set)->toBeFalse();
})->with([
    'tomorrow in Cairo' => [['amount' => '10', 'occurred_on' => '2027-03-11'], 'occurred_on', 'date_in_future'],
    'zero' => [['amount' => '0.00', 'occurred_on' => '2027-03-01'], 'amount', 'not_zero'],
    'minus zero' => [['amount' => '-0', 'occurred_on' => '2027-03-01'], 'amount', 'not_zero'],
    'three places' => [['amount' => '1.005', 'occurred_on' => '2027-03-01'], 'amount', 'decimal'],
    'too big' => [['amount' => '1000000000000', 'occurred_on' => '2027-03-01'], 'amount', 'between'],
    'not a number' => [['amount' => '1e3', 'occurred_on' => '2027-03-01'], 'amount', 'decimal'],
    'no date' => [['amount' => '10'], 'occurred_on', 'required'],
    'not a date' => [['amount' => '10', 'occurred_on' => '10/03/2027'], 'occurred_on', 'date_format'],
]);

it('accepts today in Cairo', function () {
    opening(['amount' => '1', 'occurred_on' => '2027-03-10'])->assertOk()->assertJsonPath('data.balance', '1.00');
});

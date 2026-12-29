<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Cash\Models\CashShift;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Enums\InvoiceLineType;
use App\Modules\Sales\Enums\InvoiceStatus;
use App\Modules\Sales\Models\SalesInvoice;
use App\Modules\Sales\Models\SalesInvoiceLine;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Database\QueryException;
use Illuminate\Support\Str;

// The invoice tables (phase 3 spec §6.3): written once by posting; afterwards only what payments and returns maintain.

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    app(CurrentBranch::class)->set($this->branch);
    $this->user = cashier();
    $shiftId = openShiftAs($this->user);
    app(CurrentBranch::class)->set($this->branch);
    $this->shift = CashShift::query()->findOrFail($shiftId);
    $this->variant = shelfVariant('V-INV-01');
});

/** @param  array<string, mixed>  $extra */
function anInvoice(array $extra = []): SalesInvoice
{
    return SalesInvoice::query()->create([
        'number' => 'INV-MAADI-2026-'.str_pad((string) random_int(1, 999_999), 6, '0', STR_PAD_LEFT),
        'customer_id' => null, 'shift_id' => test()->shift->id, 'sold_on' => '2026-12-30', 'sold_by' => test()->user->id,
        'subtotal' => '1690.00', 'discount' => '150.00', 'vat' => '162.26', 'total' => '1540.00',
        'status' => InvoiceStatus::Unpaid, 'note' => null, 'client_ref' => null, ...$extra,
    ]);
}

function aLine(SalesInvoice $invoice): SalesInvoiceLine
{
    return $invoice->lines()->create([
        'type' => InvoiceLineType::Product, 'variant_id' => test()->variant->id, 'description' => 'V-INV-01',
        'quantity' => 1, 'unit_price' => '1450.00', 'price_overridden' => false, 'discount_share' => '128.70',
        'net_total' => '1321.30', 'vat_rate' => '14.00', 'vat' => '162.26', 'unit_cost' => '700.0000',
    ]);
}

it('keeps an invoice and its lines as posted, money as fixed-decimal strings', function () {
    $invoice = anInvoice(['client_ref' => (string) Str::ulid()]);
    aLine($invoice);

    $read = SalesInvoice::query()->with('lines')->sole();
    $line = $read->lines->sole();

    expect($read->branch_id)->toBe($this->branch->id)
        ->and($read->status)->toBe(InvoiceStatus::Unpaid)
        ->and($read->total)->toBe('1540.00')
        ->and($read->paid)->toBe('0.00')
        ->and($read->returned)->toBe('0.00')
        ->and($read->sold_on->toDateString())->toBe('2026-12-30')
        ->and($read->shift->is($this->shift))->toBeTrue()
        ->and($line->type)->toBe(InvoiceLineType::Product)
        ->and($line->unit_price)->toBe('1450.00')
        ->and($line->unit_cost)->toBe('700.0000')
        ->and($line->vat_rate)->toBe('14.00')
        ->and($line->price_overridden)->toBeFalse()
        ->and($line->returned_quantity)->toBe(0)
        ->and($line->variant->is($this->variant))->toBeTrue();
});

it('lets payments and returns maintain only paid, returned and status', function () {
    $invoice = anInvoice();
    $invoice->update(['paid' => '1000.00', 'status' => InvoiceStatus::Partial]);
    $invoice->update(['returned' => '540.00', 'status' => InvoiceStatus::Paid]);

    expect($invoice->refresh())->paid->toBe('1000.00')->returned->toBe('540.00')->status->toBe(InvoiceStatus::Paid);
    expect(fn () => $invoice->update(['total' => '1.00']))->toThrow(LogicException::class, 'immutable');
    expect(fn () => $invoice->update(['customer_id' => Customer::factory()->create()->id]))->toThrow(LogicException::class, 'immutable');
    expect(fn () => $invoice->delete())->toThrow(LogicException::class, 'immutable');
});

it('lets returns maintain only a line\'s returned quantity', function () {
    $line = aLine(anInvoice());
    $line->update(['returned_quantity' => 1]);

    expect($line->refresh()->returned_quantity)->toBe(1);
    expect(fn () => $line->update(['net_total' => '0.00']))->toThrow(LogicException::class, 'immutable');
    expect(fn () => $line->delete())->toThrow(LogicException::class, 'immutable');
});

it('takes one invoice per client ref and per number', function () {
    $ref = (string) Str::ulid();
    anInvoice(['client_ref' => $ref, 'number' => 'INV-MAADI-2026-000001']);

    expect(fn () => anInvoice(['client_ref' => $ref]))->toThrow(QueryException::class);
    expect(fn () => anInvoice(['number' => 'INV-MAADI-2026-000001']))->toThrow(QueryException::class);
    expect(anInvoice()->client_ref)->toBeNull();
});

it('names its states and line types', function () {
    expect(array_column(InvoiceStatus::cases(), 'value'))->toBe(['unpaid', 'partial', 'paid', 'returned'])
        ->and(array_column(InvoiceLineType::cases(), 'value'))->toBe(['product', 'service']);
});

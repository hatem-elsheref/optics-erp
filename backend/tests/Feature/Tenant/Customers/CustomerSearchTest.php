<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;

beforeEach(function () {
    $this->actingAs(User::factory()->create([
        'role_id' => Role::factory()->create(['permissions' => ['customers.view']])->id,
    ]), 'sanctum');
});

/** @return list<string> the names found for a search, in the order given */
function customersFound(string $q, string $query = ''): array
{
    return test()->getJson(test()->tenantUrl('/api/customers?per_page=100&q='.urlencode($q).$query))->assertOk()->json('data.*.name');
}

it('finds an Egyptian mobile by any way of typing it, and by its last digits', function (string $q) {
    Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01012345678']);
    Customer::factory()->create(['name' => 'Other', 'mobile' => '01099990000']);

    expect(customersFound($q))->toBe(['Ahmed']);
})->with([
    '01012345678', '+201012345678', '201012345678', '00201012345678', '010 1234 5678', '+20 10 1234 5678',
    '5678', '345678', '٠١٠١٢٣٤٥٦٧٨', '٥٦٧٨',
]);

it('finds a foreign number by any way of typing it, and by its last digits', function (string $q) {
    Customer::factory()->create(['name' => 'John', 'mobile' => '+44 20 7946 0958']);
    Customer::factory()->create(['name' => 'Other', 'mobile' => '01099990000']);

    expect(customersFound($q))->toBe(['John']);
})->with(['+44 20 7946 0958', '+442079460958', '00442079460958', '0044 20 7946 0958', '0958', '7946 0958']);

it('stores a number typed with 00 in its + form, so either finds it', function () {
    $john = Customer::factory()->create(['name' => 'John', 'mobile' => '0044 20 7946 0958']);

    expect($john->refresh()->mobile)->toBe('+442079460958')
        ->and(customersFound('+44 20 7946 0958'))->toBe(['John'])
        ->and(customersFound('0044 20 7946 0958'))->toBe(['John']);
});

it('finds the alternative number too', function () {
    Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01099990000', 'mobile_alt' => '01012345678']);

    expect(customersFound('01012345678'))->toBe(['Ahmed'])
        ->and(customersFound('5678'))->toBe(['Ahmed']);
});

it('does not match phones on fewer than four digits', function () {
    Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01012345678']);
    Customer::factory()->create(['name' => 'Mona', 'mobile' => '01112345678']);

    expect(customersFound('123'))->toBe([])
        ->and(customersFound('ab'))->toBe([])
        ->and(customersFound('xyz'))->toBe([]);
});

it('finds the last four digits even when they start with 0', function (string $q) {
    Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01012340123']);
    Customer::factory()->create(['name' => 'Other', 'mobile' => '01099990000']);

    expect(customersFound($q))->toBe(['Ahmed']);
})->with(['0123', '0 1 2 3', '٠١٢٣', '40123', '340123']);

it('counts the digits after normalising, so a typed prefix alone matches no phone', function (string $q) {
    Customer::factory()->create(['name' => 'Mona', 'mobile' => '01110000000']);
    Customer::factory()->create(['name' => 'Ali', 'mobile' => '+201010101010']);

    expect(customersFound($q))->toBe([]);
})->with(['+2010', '+20 10', '0010', '010']);

it('ignores a search shorter than two characters', function () {
    Customer::factory()->create(['name' => 'Ahmed']);
    Customer::factory()->create(['name' => 'Mona']);

    expect(customersFound('z', '&sort=name'))->toBe(['Ahmed', 'Mona']);
});

it('finds Arabic names however the letters are written', function (string $stored, string $q) {
    Customer::factory()->create(['name' => $stored]);
    Customer::factory()->create(['name' => 'محمود سعيد']);

    expect(customersFound($q))->toBe([$stored]);
})->with([
    ['أحمد حسن', 'احمد'],
    ['احمد حسن', 'أحمد'],
    ['إيمان علي', 'ايمان'],
    ['فاطمة', 'فاطمه'],
    ['فاطمه', 'فاطمة'],
    ['علي', 'على'],
    ['على', 'علي'],
    ['مـحـمـد', 'محمد'],
    ['محمد', 'مـحمـد'],
    ['Ahmed Hassan', 'hASSan'],
]);

it('finds a customer by the start of their code, exact codes first', function () {
    Customer::factory()->create(['name' => 'First', 'code' => 'C-2027-000010']);
    Customer::factory()->create(['name' => 'Second', 'code' => 'C-2027-000001']);
    Customer::factory()->create(['name' => 'Inside', 'code' => 'X-C-2027-000001']);

    expect(customersFound('C-2027-00001', '&sort=name'))->toBe(['First'])
        ->and(customersFound('c-2027-000001'))->toBe(['Second'])
        ->and(customersFound('C-2027-0000', '&sort=name'))->toBe(['First', 'Second']);

    Customer::factory()->create(['name' => 'C-2027-000001 namesake']);
    expect(customersFound('C-2027-000001', '&sort=name'))->toBe(['Second', 'C-2027-000001 namesake']);
});

it('finds a customer by the number part of their code, with or without the year and the zeros', function (string $q) {
    Customer::factory()->create(['name' => 'Wanted', 'code' => 'C-2026-000123', 'mobile' => '01099990000']);
    Customer::factory()->create(['name' => 'Longer', 'code' => 'C-2026-001234', 'mobile' => '01099990001']);
    Customer::factory()->create(['name' => 'Other year', 'code' => 'C-2025-000124', 'mobile' => '01099990002']);

    expect(customersFound($q))->toBe(['Wanted']);
})->with(['000123', '123', '0123', '2026-000123', '2026-123', '١٢٣']);

it('finds the number part in every year, exact code first', function () {
    Customer::factory()->create(['name' => 'Last year', 'code' => 'C-2025-000123']);
    Customer::factory()->create(['name' => 'This year', 'code' => 'C-2026-000123']);
    Customer::factory()->create(['name' => 'Phone', 'code' => 'C-2026-000999', 'mobile' => '01000012345']);

    expect(customersFound('123', '&sort=name'))->toBe(['Last year', 'This year'])
        ->and(customersFound('2025-000123'))->toBe(['Last year'])
        ->and(customersFound('0001234', '&sort=name'))->toBe(['Phone'])
        ->and(customersFound('12'))->toBe([]);
});

it('takes LIKE wildcards in a search as written when ranking exact matches first', function () {
    Customer::factory()->create(['name' => 'Rate %1', 'code' => 'C-2027-000001']);
    Customer::factory()->create(['name' => 'Promo %1', 'code' => 'C-2027-000002']);

    expect(customersFound('%1', '&sort=name'))->toBe(['Promo %1', 'Rate %1'])
        ->and(customersFound('_1', '&sort=name'))->toBe([]);
});

it('brings the whole family when one member matches by phone, exact phone matches first', function () {
    $holder = Customer::factory()->create(['name' => 'Hassan', 'mobile' => '01011112222']);
    $family = Family::query()->create(['holder_customer_id' => $holder->id]);
    $holder->update(['family_id' => $family->id, 'relationship' => Relationship::Holder]);
    $this->travel(1)->minutes();
    Customer::factory()->create(['name' => 'Laila', 'mobile' => null, 'family_id' => $family->id, 'relationship' => Relationship::Child]);
    $this->travel(1)->minutes();
    Customer::factory()->create(['name' => 'Partial', 'mobile' => '0101111222233']);
    Customer::factory()->create(['name' => 'Stranger', 'mobile' => '01099990000']);

    // Newest first, but the exact match leads.
    expect(customersFound('01011112222'))->toBe(['Hassan', 'Partial', 'Laila'])
        ->and(customersFound('Laila'))->toBe(['Laila']);
});

it('leaves archived customers out unless asked', function () {
    Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01012345678', 'archived_at' => now()]);

    expect(customersFound('Ahmed'))->toBe([])
        ->and(customersFound('5678', '&archived=1'))->toBe(['Ahmed']);
});

<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    // 23:30 UTC on 31 December 2026 is already 2027 in Cairo.
    $this->travelTo(CarbonImmutable::parse('2026-12-31 23:30:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
});

/**
 * Someone working in the test's branch.
 *
 * @param  list<string>  $permissions
 */
function customerClerk(array $permissions = ['customers.view', 'customers.manage'], string $locale = 'en'): User
{
    $user = User::factory()->create([
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
        'locale' => $locale,
    ]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function customerWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->json($method, test()->tenantUrl('/api/customers'.$path), $data);
}

/** A family of a holder with a mobile and a child without one. */
function customerFamily(): Family
{
    $holder = Customer::factory()->create(['name' => 'حسن محمود', 'mobile' => '01011112222']);
    $family = Family::query()->create(['holder_customer_id' => $holder->id, 'name' => 'عائلة حسن']);
    $holder->update(['family_id' => $family->id, 'relationship' => Relationship::Holder]);
    Customer::factory()->create([
        'name' => 'ليلى حسن', 'mobile' => null, 'family_id' => $family->id, 'relationship' => Relationship::Child,
    ]);

    return $family;
}

/** @return list<list<string>> the rows of the downloaded CSV, its BOM checked and removed */
function customerCsv(string $query = ''): array
{
    $response = test()->get(test()->tenantUrl('/api/customers/export'.$query))->assertOk()
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    $content = $response->streamedContent();
    expect($content)->toStartWith("\xEF\xBB\xBF");

    return array_map(fn (string $line): array => str_getcsv($line, escape: ''), explode("\n", rtrim(substr($content, 3), "\n")));
}

it('creates a customer with a verified mobile, numbered in the Cairo year, in the current branch', function () {
    $clerk = customerClerk();
    $this->actingAs($clerk, 'sanctum');

    $response = customerWrite('POST', '', [
        'name' => '  أحمد حسن ',
        'mobile' => '010 1234 5678',
        'gender' => 'male',
        'notes' => 'يفضل الاتصال مساءً',
        'whatsapp_opt_in' => true,
    ])->assertCreated();

    $customer = Customer::query()->sole();
    $response->assertJsonPath('data.id', $customer->id)
        ->assertJsonPath('data.code', 'C-2027-000001')
        ->assertJsonPath('data.name', 'أحمد حسن')
        ->assertJsonPath('data.mobile', '+201012345678')
        ->assertJsonPath('data.mobile_verified', true)
        ->assertJsonPath('data.gender', 'male')
        ->assertJsonPath('data.whatsapp_opt_in', true)
        ->assertJsonPath('data.whatsapp_opt_in_at', now()->toIso8601String())
        ->assertJsonPath('data.created_branch', ['id' => $this->branch->id, 'name' => 'المعادي'])
        ->assertJsonPath('data.family', null)
        ->assertJsonPath('data.latest_prescription', null)
        ->assertJsonPath('data.contact_phone', '+201012345678');

    expect($customer->created_branch_id)->toBe($this->branch->id)
        ->and($customer->created_by)->toBe($clerk->id)
        ->and($customer->mobile_search)->toBe('1012345678');

    $event = AuditEvent::query()->where('event', 'customer.created')->sole();
    expect($event->branch_id)->toBe($this->branch->id)
        ->and($event->subject_type)->toBe('customer')
        ->and($event->subject_id)->toBe($customer->id)
        ->and($event->subject_label)->toBe('أحمد حسن')
        ->and($event->data['code'])->toBe('C-2027-000001')
        ->and($event->data['mobile'])->toBe('+20…78')
        ->and(json_encode($event->data))->not->toContain('12345678');
});

it('accepts a foreign or landline number unverified and numbers the next customer', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    customerWrite('POST', '', ['name' => 'Ahmed', 'mobile' => '01012345678'])->assertCreated();

    customerWrite('POST', '', ['name' => 'John Smith', 'mobile' => '+44 20 7946 0958', 'mobile_alt' => '02 2345 6789'])
        ->assertCreated()
        ->assertJsonPath('data.code', 'C-2027-000002')
        ->assertJsonPath('data.mobile', '+442079460958')
        ->assertJsonPath('data.mobile_verified', false)
        ->assertJsonPath('data.mobile_alt', '0223456789');

    expect(Customer::query()->where('name', 'John Smith')->sole()->mobile_alt_search)->toBe('0223456789');
});

it('needs a phone for a customer outside a family', function (array $input) {
    $this->actingAs(customerClerk(), 'sanctum');

    customerWrite('POST', '', ['name' => 'Ahmed', ...$input])->assertUnprocessable()
        ->assertJsonPath('errors.mobile.0.code', 'contact_required');

    expect(Customer::query()->count())->toBe(0)
        ->and(DB::table('document_sequences')->where('type', 'customer')->value('next_number'))->toBeNull();
})->with([
    'none' => [[]],
    'null' => [['mobile' => null]],
    'blank' => [['mobile' => '   ']],
    'an alternative number only' => [['mobile_alt' => '01012345678']],
]);

it('refuses what is not a phone number', function (string $field, string $value) {
    $this->actingAs(customerClerk(), 'sanctum');

    customerWrite('POST', '', ['name' => 'Ahmed', 'mobile' => '01012345678', $field => $value])->assertUnprocessable()
        ->assertJsonPath("errors.{$field}.0.code", 'phone_invalid');
})->with([
    ['mobile', 'abc'],
    ['mobile', '12345'],
    ['mobile_alt', '12'],
    ['mobile_alt', '0100a123456'],
]);

it('stores a blank alternative number as none', function () {
    $this->actingAs(customerClerk(), 'sanctum');

    customerWrite('POST', '', ['name' => 'Ahmed', 'mobile' => '01012345678', 'mobile_alt' => ' '])->assertCreated()
        ->assertJsonPath('data.mobile_alt', null);

    expect(Customer::query()->sole()->only(['mobile_alt', 'mobile_alt_search']))
        ->toBe(['mobile_alt' => null, 'mobile_alt_search' => null]);
});

it('turns an age into an estimated birth date in the Cairo year', function () {
    $this->actingAs(customerClerk(), 'sanctum');

    customerWrite('POST', '', ['name' => 'Ahmed', 'mobile' => '01012345678', 'age' => 34])->assertCreated()
        ->assertJsonPath('data.birth_date', '1993-01-01')
        ->assertJsonPath('data.birth_date_estimated', true)
        ->assertJsonPath('data.age', 34);

    customerWrite('POST', '', ['name' => 'Mona', 'mobile' => '01112345678', 'birth_date' => '1990-05-20'])->assertCreated()
        ->assertJsonPath('data.birth_date', '1990-05-20')
        ->assertJsonPath('data.birth_date_estimated', false)
        ->assertJsonPath('data.age', 36);
});

it('validates the fields', function (array $input, string $field, string $code) {
    $this->actingAs(customerClerk(), 'sanctum');

    customerWrite('POST', '', [...['name' => 'Ahmed', 'mobile' => '01012345678'], ...$input])->assertUnprocessable()
        ->assertJsonPath("errors.{$field}.0.code", $code);
})->with([
    [['name' => 'A'], 'name', 'min'],
    [['name' => str_repeat('a', 121)], 'name', 'max'],
    [['name' => null], 'name', 'required'],
    [['gender' => 'other'], 'gender', 'in'],
    [['age' => 121], 'age', 'max'],
    [['age' => -1], 'age', 'min'],
    [['age' => 30, 'birth_date' => '1990-01-01'], 'age', 'prohibits'],
    [['birth_date' => '2027-01-02'], 'birth_date', 'before_or_equal'],
    [['birth_date' => '20-01-1990'], 'birth_date', 'date_format'],
    [['notes' => str_repeat('a', 2001)], 'notes', 'max'],
    [['whatsapp_opt_in' => 'maybe'], 'whatsapp_opt_in', 'boolean'],
]);

it('needs the active branch for writes, not for reads', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $customer = Customer::factory()->create();

    $this->postJson($this->tenantUrl('/api/customers'), ['name' => 'Ahmed', 'mobile' => '01012345678'])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
    $this->patchJson($this->tenantUrl("/api/customers/{$customer->id}"), ['name' => 'Ahmed'])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
    $this->postJson($this->tenantUrl("/api/customers/{$customer->id}/archive"))
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');

    $this->getJson($this->tenantUrl('/api/customers'))->assertOk();
    $this->getJson($this->tenantUrl("/api/customers/{$customer->id}"))->assertOk();
});

it('updates only the fields sent, and records what changed with phones masked', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $customer = Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01012345678', 'notes' => 'old']);

    customerWrite('PATCH', "/{$customer->id}", ['name' => 'Ahmed Hassan', 'mobile_alt' => '+44 20 7946 0958', 'age' => 40])
        ->assertOk()
        ->assertJsonPath('data.name', 'Ahmed Hassan')
        ->assertJsonPath('data.mobile', '+201012345678')
        ->assertJsonPath('data.mobile_alt', '+442079460958')
        ->assertJsonPath('data.notes', 'old')
        ->assertJsonPath('data.birth_date', '1987-01-01')
        ->assertJsonPath('data.birth_date_estimated', true);

    $event = AuditEvent::query()->where('event', 'customer.updated')->sole();
    expect($event->branch_id)->toBe($this->branch->id)
        ->and($event->subject_label)->toBe('Ahmed Hassan')
        // MySQL keeps JSON keys in its own order.
        ->and($event->data)->toEqual([
            'before' => ['name' => 'Ahmed', 'mobile_alt' => null, 'birth_date' => null, 'birth_date_estimated' => false],
            'after' => ['name' => 'Ahmed Hassan', 'mobile_alt' => '+44…58', 'birth_date' => '1987-01-01', 'birth_date_estimated' => true],
        ]);

    customerWrite('PATCH', "/{$customer->id}", ['birth_date' => '1987-03-04'])->assertOk()
        ->assertJsonPath('data.birth_date_estimated', false);
    customerWrite('PATCH', "/{$customer->id}", ['birth_date' => null])->assertOk()
        ->assertJsonPath('data.birth_date', null)->assertJsonPath('data.age', null);
});

it('records nothing when an update changes nothing, however the phone is typed', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $customer = Customer::factory()->create(['name' => 'Ahmed', 'mobile' => '01012345678']);

    customerWrite('PATCH', "/{$customer->id}", ['name' => 'Ahmed', 'mobile' => '+20 10 1234 5678'])->assertOk();

    expect(AuditEvent::query()->where('event', 'customer.updated')->count())->toBe(0);
});

it('keeps a phone on whoever needs one', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $lone = Customer::factory()->create(['mobile' => '01012345678']);
    $family = customerFamily();
    $child = $family->members()->where('relationship', 'child')->sole();

    customerWrite('PATCH', "/{$lone->id}", ['mobile' => null])->assertUnprocessable()
        ->assertJsonPath('errors.mobile.0.code', 'contact_required');
    customerWrite('PATCH', "/{$family->holder_customer_id}", ['mobile' => ''])->assertUnprocessable()
        ->assertJsonPath('errors.mobile.0.code', 'contact_required');
    customerWrite('PATCH', "/{$child->id}", ['name' => 'ليلى حسن محمود'])->assertOk()
        ->assertJsonPath('data.contact_phone', '+201011112222');
    customerWrite('PATCH', "/{$lone->id}", ['mobile' => 'abc'])->assertUnprocessable()
        ->assertJsonPath('errors.mobile.0.code', 'phone_invalid');
});

it('tracks when WhatsApp messages were agreed to', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $customer = Customer::factory()->create();

    customerWrite('PATCH', "/{$customer->id}", ['whatsapp_opt_in' => true])->assertOk()
        ->assertJsonPath('data.whatsapp_opt_in_at', now()->toIso8601String());
    customerWrite('PATCH', "/{$customer->id}", ['whatsapp_opt_in' => false])->assertOk()
        ->assertJsonPath('data.whatsapp_opt_in_at', null);
});

it('archives and restores, hiding archived customers from the list by default', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $customer = Customer::factory()->create(['name' => 'Ahmed']);

    customerWrite('POST', "/{$customer->id}/archive")->assertOk()
        ->assertJsonPath('data.archived_at', now()->toIso8601String());
    customerWrite('POST', "/{$customer->id}/archive")->assertOk();

    $this->getJson($this->tenantUrl('/api/customers'))->assertOk()->assertJsonPath('data', []);
    $this->getJson($this->tenantUrl('/api/customers?archived=1'))->assertOk()->assertJsonPath('data.*.id', [$customer->id]);
    $this->getJson($this->tenantUrl("/api/customers/{$customer->id}"))->assertOk();

    customerWrite('POST', "/{$customer->id}/restore")->assertOk()->assertJsonPath('data.archived_at', null);
    $this->getJson($this->tenantUrl('/api/customers'))->assertOk()->assertJsonPath('data.*.id', [$customer->id]);

    expect(AuditEvent::query()->where('subject_id', $customer->id)->orderBy('id')->pluck('event')->all())
        ->toBe(['customer.archived', 'customer.restored'])
        ->and(AuditEvent::query()->where('subject_id', $customer->id)->pluck('branch_id')->unique()->all())
        ->toBe([$this->branch->id]);
});

it('will not archive the holder of a family, but archives another member', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $family = customerFamily();
    $child = $family->members()->where('relationship', 'child')->sole();

    customerWrite('POST', "/{$family->holder_customer_id}/archive")->assertUnprocessable()
        ->assertJsonPath('errors.customer.0.code', 'holder_change_required');
    customerWrite('POST', "/{$child->id}/archive")->assertOk();

    expect($child->refresh()->family_id)->toBe($family->id);
});

it('checks the permissions', function () {
    $customer = Customer::factory()->create();
    $id = $customer->id;

    $this->getJson($this->tenantUrl('/api/customers'))->assertUnauthorized();

    $this->actingAs(customerClerk([]), 'sanctum');
    $this->getJson($this->tenantUrl('/api/customers'))->assertForbidden();
    $this->getJson($this->tenantUrl("/api/customers/{$id}"))->assertForbidden();
    $this->getJson($this->tenantUrl('/api/customers/lookup?phone=01012345678'))->assertForbidden();
    $this->get($this->tenantUrl('/api/customers/export'))->assertForbidden();

    $this->actingAs(customerClerk(['customers.view']), 'sanctum');
    $this->getJson($this->tenantUrl('/api/customers'))->assertOk();
    $this->getJson($this->tenantUrl("/api/customers/{$id}"))->assertOk();
    $this->getJson($this->tenantUrl('/api/customers/lookup?phone=01012345678'))->assertOk();
    customerWrite('POST', '', ['name' => 'Ahmed', 'mobile' => '01012345678'])->assertForbidden();
    customerWrite('PATCH', "/{$id}", ['name' => 'Ahmed'])->assertForbidden();
    customerWrite('POST', "/{$id}/archive")->assertForbidden();
    customerWrite('POST', "/{$id}/restore")->assertForbidden();

    $this->getJson($this->tenantUrl('/api/customers/01HZZZZZZZZZZZZZZZZZZZZZZZ'))->assertNotFound();
});

it('shows a customer with their family', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $family = customerFamily();
    $holder = $family->holder;
    $child = $family->members()->where('relationship', 'child')->sole();
    $child->update(['birth_date' => '2015-06-01', 'archived_at' => now()]);

    $this->getJson($this->tenantUrl("/api/customers/{$child->id}"))->assertOk()
        ->assertJsonPath('data.age', 11)
        ->assertJsonPath('data.contact_phone', '+201011112222')
        ->assertJsonPath('data.relationship', 'child')
        ->assertJsonPath('data.latest_prescription', null)
        ->assertJsonPath('data.family', [
            'id' => $family->id,
            'name' => 'عائلة حسن',
            'holder_id' => $holder->id,
            'members' => [
                [
                    'id' => $holder->id, 'code' => $holder->code, 'name' => 'حسن محمود', 'relationship' => 'holder',
                    'mobile' => '+201011112222', 'mobile_verified' => true, 'archived_at' => null,
                ],
                [
                    'id' => $child->id, 'code' => $child->code, 'name' => 'ليلى حسن', 'relationship' => 'child',
                    'mobile' => null, 'mobile_verified' => false, 'archived_at' => now()->toIso8601String(),
                ],
            ],
        ]);
});

it('lists customers by the list contract, newest first', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $family = customerFamily();
    $this->travel(1)->minutes();
    $lone = Customer::factory()->create([
        'name' => 'Mona', 'mobile' => '+44 20 7946 0958', 'next_exam_due_on' => '2027-03-01', 'created_branch_id' => $this->branch->id,
    ]);

    $response = $this->getJson($this->tenantUrl('/api/customers?per_page=10'))->assertOk();

    expect($response->json('data.0'))->toBe([
        'id' => $lone->id,
        'code' => $lone->code,
        'name' => 'Mona',
        'mobile' => '+442079460958',
        'mobile_verified' => false,
        'family' => null,
        'last_exam_on' => null,
        'next_exam_due_on' => '2027-03-01',
        'created_branch' => ['id' => $this->branch->id, 'name' => 'المعادي'],
        'archived_at' => null,
    ])
        ->and($response->json('data.1.family'))->toBe(['id' => $family->id, 'size' => 2])
        ->and($response->json('meta'))->toBe([
            'current_page' => 1, 'per_page' => 10, 'total' => 3, 'last_page' => 1, 'from' => 1, 'to' => 3,
        ]);

    expect($this->getJson($this->tenantUrl('/api/customers?sort=name'))->json('data.*.name'))
        ->toBe(['Mona', 'حسن محمود', 'ليلى حسن'])
        ->and($this->getJson($this->tenantUrl('/api/customers?sort=-name'))->json('data.*.name'))
        ->toBe(['ليلى حسن', 'حسن محمود', 'Mona'])
        ->and($this->getJson($this->tenantUrl('/api/customers?sort=code'))->json('data.*.code'))
        ->toBe(Customer::query()->orderBy('code')->pluck('code')->all());
});

it('filters by family, due date and archive', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    customerFamily();
    $overdue = Customer::factory()->create(['name' => 'Overdue', 'next_exam_due_on' => '2026-12-31']);
    Customer::factory()->create(['name' => 'Due this month', 'next_exam_due_on' => '2027-01-31']);
    Customer::factory()->create(['name' => 'Due today', 'next_exam_due_on' => '2027-01-01']);
    Customer::factory()->create(['name' => 'Due next month', 'next_exam_due_on' => '2027-02-01']);
    Customer::factory()->create(['name' => 'Archived', 'archived_at' => now()]);
    $names = fn (string $query): array => $this->getJson($this->tenantUrl('/api/customers?sort=name&'.$query))->assertOk()
        ->json('data.*.name');

    expect($names('has_family=1'))->toBe(['حسن محمود', 'ليلى حسن'])
        ->and($names('has_family=false'))->toBe(['Due next month', 'Due this month', 'Due today', 'Overdue'])
        ->and($names('due=overdue'))->toBe(['Overdue'])
        ->and($names('due=this_month'))->toBe(['Due this month', 'Due today'])
        ->and($names('archived=true'))->toBe(['Archived'])
        ->and($names('archived=0&has_family=0&due=overdue'))->toBe([$overdue->name]);
});

it('never counts a customer as both overdue and due this month', function () {
    $this->travelTo(CarbonImmutable::parse('2027-01-15 12:00:00', 'Africa/Cairo'));
    $this->actingAs(customerClerk(), 'sanctum');
    Customer::factory()->create(['name' => 'Earlier this month', 'next_exam_due_on' => '2027-01-10']);
    Customer::factory()->create(['name' => 'Later this month', 'next_exam_due_on' => '2027-01-31']);
    $names = fn (string $due): array => $this->getJson($this->tenantUrl('/api/customers?due='.$due))->assertOk()->json('data.*.name');

    expect($names('overdue'))->toBe(['Earlier this month'])
        ->and($names('this_month'))->toBe(['Later this month']);
});

it('refuses list parameters it does not allow', function (string $query, string $field, string $code) {
    $this->actingAs(customerClerk(), 'sanctum');

    $this->getJson($this->tenantUrl('/api/customers?'.$query))->assertUnprocessable()
        ->assertJsonPath("errors.{$field}.0.code", $code);
})->with([
    ['sort=mobile', 'sort', 'in'],
    ['due=soon', 'due', 'in'],
    ['has_family=maybe', 'has_family', 'in'],
    ['archived=2', 'archived', 'in'],
    ['per_page=7', 'per_page', 'in'],
]);

it('lists a page in a fixed number of queries', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    foreach (range(1, 10) as $i) {
        customerFamily();
        Customer::factory()->create(['created_branch_id' => $this->branch->id]);
    }
    $this->getJson($this->tenantUrl('/api/customers?per_page=50'))->assertOk(); // loads the reader's role

    DB::connection('tenant')->flushQueryLog();
    DB::connection('tenant')->enableQueryLog();
    $this->getJson($this->tenantUrl('/api/customers?per_page=50'))->assertOk()->assertJsonCount(30, 'data');
    $count = count(DB::connection('tenant')->getQueryLog());
    DB::connection('tenant')->disableQueryLog();

    expect($count)->toBeLessThanOrEqual(6);
});

it('looks up customers by any form of a phone number, their own or alternative', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $own = Customer::factory()->create(['mobile' => '01012345678', 'archived_at' => now()]);
    $alt = Customer::factory()->create(['mobile' => '01199998888', 'mobile_alt' => '+20 10 1234 5678']);
    Customer::factory()->create(['mobile' => '01012345679']);

    $this->getJson($this->tenantUrl('/api/customers/lookup?phone=٠١٠١٢٣٤٥٦٧٨'))->assertOk()
        ->assertExactJson(['data' => [
            [
                'id' => $own->id, 'code' => $own->code, 'name' => $own->name, 'family_id' => null,
                'archived_at' => now()->toIso8601String(),
            ],
            ['id' => $alt->id, 'code' => $alt->code, 'name' => $alt->name, 'family_id' => null, 'archived_at' => null],
        ]]);

    Customer::factory()->count(11)->create(['mobile' => '+201012345678']);
    $this->getJson($this->tenantUrl('/api/customers/lookup?phone=201012345678'))->assertOk()->assertJsonCount(10, 'data');

    $this->getJson($this->tenantUrl('/api/customers/lookup'))->assertUnprocessable()
        ->assertJsonPath('errors.phone.0.code', 'required');
    $this->getJson($this->tenantUrl('/api/customers/lookup?phone=abc'))->assertUnprocessable()
        ->assertJsonPath('errors.phone.0.code', 'phone_invalid');
});

it('exports the list with its filters as CSV', function () {
    $this->actingAs(customerClerk(), 'sanctum');
    $family = customerFamily();
    Customer::factory()->create(['name' => 'Archived', 'archived_at' => now()]);

    $rows = customerCsv('?sort=name');

    expect($rows[0])->toBe([
        'Code', 'Name', 'Mobile', 'Verified', 'Alternative mobile', 'Family', 'Last exam', 'Next exam due', 'Branch', 'Created',
    ])
        ->and(array_column(array_slice($rows, 1), 1))->toBe(['حسن محمود', 'ليلى حسن'])
        ->and($rows[1][2])->toBe("\t+201011112222")
        ->and($rows[1][3])->toBe('Yes')
        ->and($rows[1][5])->toBe('عائلة حسن');

    expect(array_column(array_slice(customerCsv('?archived=1'), 1), 1))->toBe(['Archived'])
        ->and(customerCsv('?q=ليلي'))->toHaveCount(2);

    $this->actingAs(customerClerk(['customers.view'], 'ar'), 'sanctum');
    expect(customerCsv()[0][0])->toBe('الكود');
    expect($family->id)->toBeString();
});

it('records each export in the trail: the filters and the row count, never a phone number', function () {
    $clerk = customerClerk();
    $this->actingAs($clerk, 'sanctum');
    customerFamily();
    Customer::factory()->create(['name' => 'Archived', 'archived_at' => now()]);

    customerCsv('?sort=name&has_family=1&q=%D8%AD%D8%B3%D9%86');
    customerCsv('?q=01011112222'); // the holder, and the child through the family

    $events = AuditEvent::query()->where('event', 'customer.exported')->orderBy('occurred_at')->orderBy('id')->get();
    expect($events)->toHaveCount(2)
        ->and($events[0]->actor_id)->toBe($clerk->id)
        // Stored as JSON, which keeps no key order.
        ->and($events[0]->data)->toEqual([
            'filters' => ['q' => 'حسن', 'has_family' => true, 'archived' => false, 'sort' => 'name'], 'rows' => 2,
        ])
        ->and($events[1]->data)->toEqual(['filters' => ['q' => '[number]', 'archived' => false, 'sort' => '-created_at'], 'rows' => 2])
        ->and(json_encode($events[1]->data))->not->toContain('1011112222');
});

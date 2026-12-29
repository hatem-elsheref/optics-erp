<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
});

it('creates a supplier numbered shop-wide, phones parsed, and records it', function () {
    $this->actingAs(supplierClerk(), 'sanctum');

    $response = supplierWrite('POST', '', [
        'name' => '  مصنع النور للعدسات ',
        'mobile' => '010 1234 5678',
        'phone_alt' => '02 2345 6789',
        'address' => 'العباسية، القاهرة',
        'tax_id' => '123-456-789',
        'notes' => 'يورد يوم الأحد',
    ])->assertCreated();

    $supplier = Supplier::query()->sole();
    $response->assertJsonPath('data.id', $supplier->id)
        ->assertJsonPath('data.code', 'S-000001')
        ->assertJsonPath('data.name', 'مصنع النور للعدسات')
        ->assertJsonPath('data.mobile', '+201012345678')
        ->assertJsonPath('data.mobile_verified', true)
        ->assertJsonPath('data.phone_alt', '0223456789')
        ->assertJsonPath('data.address', 'العباسية، القاهرة')
        ->assertJsonPath('data.tax_id', '123-456-789')
        ->assertJsonPath('data.notes', 'يورد يوم الأحد')
        ->assertJsonPath('data.balance', '0.00')
        ->assertJsonPath('data.opening_balance_set', false)
        ->assertJsonPath('data.archived_at', null)
        ->assertJsonPath('data.last_activity_on', null);

    expect(array_keys($response->json('data')))->toBe([
        'id', 'code', 'name', 'mobile', 'mobile_verified', 'phone_alt', 'address', 'tax_id', 'notes', 'balance',
        'opening_balance_set', 'archived_at', 'last_activity_on',
    ])
        ->and($supplier->name_search)->toBe('مصنع النور للعدسات')
        ->and($supplier->mobile_search)->toBe('1012345678');

    $event = AuditEvent::query()->where('event', 'supplier.created')->sole();
    expect($event->subject_type)->toBe('supplier')
        ->and($event->subject_id)->toBe($supplier->id)
        ->and($event->branch_id)->toBe($this->branch->id)
        ->and($event->data['code'])->toBe('S-000001')
        ->and($event->data['mobile'])->toBe('+20…78')
        ->and(json_encode($event->data))->not->toContain('12345678')
        ->and(json_encode($event->data))->not->toContain('23456789');

    // Never resets: a new year goes on from the last number.
    $this->travelTo(CarbonImmutable::parse('2028-01-02 10:00:00', 'UTC'));
    supplierWrite('POST', '', ['name' => 'Luxottica Egypt'])->assertCreated()->assertJsonPath('data.code', 'S-000002');
});

it('refuses what is not a phone number and takes no number for it', function (string $field) {
    $this->actingAs(supplierClerk(), 'sanctum');

    supplierWrite('POST', '', ['name' => 'Supplier', $field => 'call me'])->assertUnprocessable()
        ->assertJsonPath("errors.{$field}.0.code", 'phone_invalid');

    expect(Supplier::query()->count())->toBe(0)
        ->and(DB::table('document_sequences')->where('type', 'supplier')->value('next_number'))->toBeNull();
})->with(['mobile', 'phone_alt']);

it('needs a name', function () {
    $this->actingAs(supplierClerk(), 'sanctum');

    supplierWrite('POST', '', ['name' => ' '])->assertUnprocessable()->assertJsonPath('errors.name.0.code', 'required');
});

it('changes only the fields sent and records before and after, phones masked', function () {
    $this->actingAs(supplierClerk(), 'sanctum');
    $supplier = Supplier::factory()->create(['name' => 'Old name', 'mobile' => '01011112222', 'notes' => 'keep']);

    supplierWrite('PATCH', "/{$supplier->id}", ['name' => 'New name', 'mobile' => '0122 333 4444'])->assertOk()
        ->assertJsonPath('data.name', 'New name')
        ->assertJsonPath('data.mobile', '+201223334444')
        ->assertJsonPath('data.notes', 'keep');

    $event = AuditEvent::query()->where('event', 'supplier.updated')->sole();
    expect($event->data['before'])->toBe(['name' => 'Old name', 'mobile' => '+20…22'])
        ->and($event->data['after'])->toBe(['name' => 'New name', 'mobile' => '+20…44']);

    // The same number typed another way changes and records nothing.
    supplierWrite('PATCH', "/{$supplier->id}", ['mobile' => '+20 122 333 4444'])->assertOk();
    expect(AuditEvent::query()->where('event', 'supplier.updated')->count())->toBe(1);
});

it('does not take a balance or code from the form', function () {
    $this->actingAs(supplierClerk(), 'sanctum');
    $supplier = Supplier::factory()->create();

    supplierWrite('PATCH', "/{$supplier->id}", ['balance' => '500.00', 'code' => 'S-999999', 'opening_balance_set' => true])
        ->assertOk()->assertJsonPath('data.balance', '0.00')->assertJsonPath('data.code', $supplier->code)
        ->assertJsonPath('data.opening_balance_set', false);
});

it('archives a supplier, even one with a balance, and restores it, recording each once', function () {
    $this->actingAs(supplierClerk(), 'sanctum');
    $supplier = Supplier::factory()->create(['balance' => '1500.00']);

    supplierWrite('POST', "/{$supplier->id}/archive")->assertOk()
        ->assertJsonPath('data.archived_at', now()->toIso8601String())
        ->assertJsonPath('data.balance', '1500.00');
    supplierWrite('POST', "/{$supplier->id}/archive")->assertOk();
    supplierWrite('POST', "/{$supplier->id}/restore")->assertOk()->assertJsonPath('data.archived_at', null);
    supplierWrite('POST', "/{$supplier->id}/restore")->assertOk();

    expect(AuditEvent::query()->where('subject_id', $supplier->id)->orderBy('id')->pluck('event')->all())
        ->toBe(['supplier.archived', 'supplier.restored']);
});

it('shows a supplier with the date of its latest ledger entry', function () {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    $supplier = Supplier::factory()->create();
    postEntries($supplier, ['2027-01-05' => '100.00', '2027-02-20' => '-40.00', '2027-02-01' => '10.00']);

    $this->getJson($this->tenantUrl("/api/suppliers/{$supplier->id}"))->assertOk()
        ->assertJsonPath('data.balance', '70.00')
        ->assertJsonPath('data.last_activity_on', '2027-02-20');
});

it('searches by folded name, code prefix or number, and phone digits', function (string $q, array $expected) {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    Supplier::factory()->create(['code' => 'S-000001', 'name' => 'مؤسسة الأمل', 'mobile' => '01012345678']);
    Supplier::factory()->create(['code' => 'S-000002', 'name' => 'Essilor Egypt', 'mobile' => '+44 20 7946 0958']);
    Supplier::factory()->create(['code' => 'S-000012', 'name' => 'Hoya', 'mobile' => null]);

    $names = $this->getJson($this->tenantUrl('/api/suppliers?q='.urlencode($q)))->assertOk()->json('data.*.name');

    expect($names)->toBe($expected);
})->with([
    'folded Arabic' => ['موسسه الامل', ['مؤسسة الأمل']],
    'Latin, any case' => ['essilor', ['Essilor Egypt']],
    'code prefix' => ['S-00001', ['Hoya']],
    'code number alone' => ['12', []],
    'code number' => ['000012', ['Hoya']],
    'code number short' => ['002', ['Essilor Egypt']],
    'mobile, local form' => ['01012345678', ['مؤسسة الأمل']],
    'mobile, last digits' => ['5678', ['مؤسسة الأمل']],
    'mobile, Arabic digits' => ['٠١٠١٢٣٤٥٦٧٨', ['مؤسسة الأمل']],
    'foreign number' => ['0044 20 7946', ['Essilor Egypt']],
    'one letter is not a search' => ['h', ['Essilor Egypt', 'Hoya', 'مؤسسة الأمل']],
]);

it('lists active suppliers by name, archived ones when asked', function () {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    Supplier::factory()->create(['name' => 'Beta']);
    Supplier::factory()->create(['name' => 'Alpha']);
    Supplier::factory()->create(['name' => 'Gamma', 'archived_at' => now()]);

    $this->getJson($this->tenantUrl('/api/suppliers'))->assertOk()
        ->assertJsonPath('data.*.name', ['Alpha', 'Beta'])
        ->assertJsonPath('meta.total', 2);
    $this->getJson($this->tenantUrl('/api/suppliers?archived=1'))->assertOk()->assertJsonPath('data.*.name', ['Gamma']);
});

it('sorts by owed most and by last activity', function () {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    $credit = Supplier::factory()->create(['name' => 'Credit']);
    $big = Supplier::factory()->create(['name' => 'Big']);
    $small = Supplier::factory()->create(['name' => 'Small']);
    Supplier::factory()->create(['name' => 'Quiet']);
    postEntries($credit, ['2027-03-01' => '-50.00']);
    postEntries($big, ['2027-01-01' => '9000.00']);
    postEntries($small, ['2027-02-01' => '20.00']);

    $this->getJson($this->tenantUrl('/api/suppliers?sort=-balance'))->assertOk()
        ->assertJsonPath('data.*.name', ['Big', 'Small', 'Quiet', 'Credit']);
    $this->getJson($this->tenantUrl('/api/suppliers?sort=-last_activity'))->assertOk()
        ->assertJsonPath('data.*.name', ['Credit', 'Small', 'Big', 'Quiet']);
    $this->getJson($this->tenantUrl('/api/suppliers?sort=last_activity'))->assertOk()
        ->assertJsonPath('data.*.name', ['Quiet', 'Big', 'Small', 'Credit']);
});

it('refuses filters it does not know', function (string $query, string $field) {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');

    $this->getJson($this->tenantUrl('/api/suppliers?'.$query))->assertUnprocessable()
        ->assertJsonPath("errors.{$field}.0.code", 'in');
})->with([
    ['sort=code', 'sort'],
    ['archived=maybe', 'archived'],
    ['per_page=7', 'per_page'],
]);

it('lists a page in a fixed number of queries', function () {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    foreach (Supplier::factory()->count(30)->create() as $supplier) {
        postEntries($supplier, ['2027-01-01' => '10.00']);
    }
    $this->getJson($this->tenantUrl('/api/suppliers?per_page=50'))->assertOk(); // loads the reader's role

    DB::connection('tenant')->flushQueryLog();
    DB::connection('tenant')->enableQueryLog();
    $this->getJson($this->tenantUrl('/api/suppliers?per_page=50&sort=-last_activity'))->assertOk()->assertJsonCount(30, 'data');
    $count = count(DB::connection('tenant')->getQueryLog());
    DB::connection('tenant')->disableQueryLog();

    expect($count)->toBeLessThanOrEqual(4);
});

it('answers 403 to someone without the permission, on every route', function (string $method, string $path, array $permissions) {
    $supplier = Supplier::factory()->create();
    $this->actingAs(supplierClerk($permissions), 'sanctum');

    supplierWrite($method, str_replace('{id}', $supplier->id, $path), ['name' => 'X', 'amount' => '10.00', 'occurred_on' => '2027-01-01'])
        ->assertForbidden()->assertJsonPath('errors.auth.0.code', 'forbidden');
})->with([
    'list' => ['GET', '', ['customers.view']],
    'show' => ['GET', '/{id}', ['customers.view']],
    'create' => ['POST', '', ['suppliers.view']],
    'update' => ['PATCH', '/{id}', ['suppliers.view']],
    'archive' => ['POST', '/{id}/archive', ['suppliers.view', 'purchases.manage']],
    'restore' => ['POST', '/{id}/restore', ['suppliers.view', 'supplier_payments.create']],
    'opening balance' => ['POST', '/{id}/opening-balance', ['suppliers.view', 'purchases.manage']],
]);

it('needs the branch header to write', function () {
    $this->actingAs(supplierClerk(), 'sanctum');

    $this->postJson($this->tenantUrl('/api/suppliers'), ['name' => 'X'])->assertUnprocessable()
        ->assertJsonPath('errors.branch.0.code', 'branch_required');
});

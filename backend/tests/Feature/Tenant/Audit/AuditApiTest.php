<?php

declare(strict_types=1);

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Tests\Support\SpaBrowser;

beforeEach(function () {
    $this->mine = Branch::factory()->create(['code' => 'MINE']);
    $this->other = Branch::factory()->create(['code' => 'OTHER']);
});

/**
 * @param  list<string>  $permissions  of the person's own role
 * @param  list<Branch>  $branches
 */
function auditReader(array $permissions = [], array $branches = []): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/** @param  array<string, mixed>  $attributes */
function auditEvent(array $attributes = []): AuditEvent
{
    return AuditEvent::query()->create($attributes + [
        'occurred_at' => '2026-12-20 10:00:00',
        'event' => 'thing.happened',
        'severity' => Severity::Info,
    ]);
}

/** @return list<string> */
function auditIds(string $query = ''): array
{
    return test()->getJson(test()->tenantUrl('/api/audit-events'.$query))->assertOk()->json('data.*.id');
}

it('requires a session', function () {
    $this->getJson($this->tenantUrl('/api/audit-events'))->assertUnauthorized();
});

it('requires audit.view', function () {
    $this->actingAs(auditReader(['users.manage', 'branches.all'], [$this->mine]), 'sanctum')
        ->getJson($this->tenantUrl('/api/audit-events'))
        ->assertForbidden()
        ->assertJsonPath('errors.auth.0.code', 'forbidden');
});

it('shows everything to branches.all', function () {
    $tenantWide = auditEvent(['occurred_at' => '2026-12-20 10:00:00']);
    $mine = auditEvent(['occurred_at' => '2026-12-21 10:00:00', 'branch_id' => $this->mine->id]);
    $other = auditEvent(['occurred_at' => '2026-12-22 10:00:00', 'branch_id' => $this->other->id]);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds())->toBe([$other->id, $mine->id, $tenantWide->id])
        ->and(auditIds("?branch_id={$this->other->id}"))->toBe([$other->id]);
});

it('limits a branch admin to own branches and hides tenant-wide events', function () {
    $closed = Branch::factory()->inactive()->create(['code' => 'CLOSED']);
    $tenantWide = auditEvent(['actor_id' => $actor = (string) str()->ulid()]);
    $mine = auditEvent(['occurred_at' => '2026-12-21 10:00:00', 'branch_id' => $this->mine->id]);
    // A branch since switched off keeps its history for the people assigned to it.
    $old = auditEvent(['occurred_at' => '2026-12-19 10:00:00', 'branch_id' => $closed->id]);
    auditEvent(['branch_id' => $this->other->id, 'actor_id' => $actor]);
    $this->actingAs(auditReader(['audit.view'], [$this->mine, $closed]), 'sanctum');

    expect(auditIds())->toBe([$mine->id, $old->id])
        ->and(auditIds("?branch_id={$this->mine->id}"))->toBe([$mine->id])
        ->and(auditIds("?actor_id={$actor}"))->toBe([])
        ->and($tenantWide->branch_id)->toBeNull();

    foreach ([$this->other->id, (string) str()->ulid()] as $branchId) {
        $this->getJson($this->tenantUrl("/api/audit-events?branch_id={$branchId}"))
            ->assertForbidden()
            ->assertJsonPath('errors.branch_id.0.code', 'branch_forbidden');
    }
});

it('shows a bounded reader the events about people of their branches', function () {
    $mine = auditEvent(['occurred_at' => '2026-12-21 10:00:00', 'branch_ids' => [$this->other->id, $this->mine->id]]);
    auditEvent(['branch_ids' => [$this->other->id]]);
    $this->actingAs(auditReader(['audit.view'], [$this->mine]), 'sanctum');

    expect(auditIds())->toBe([$mine->id])
        ->and(auditIds("?branch_id={$this->mine->id}"))->toBe([$mine->id]);
});

it('matches the branch filter against either column', function () {
    $of = auditEvent(['occurred_at' => '2026-12-22 10:00:00', 'branch_id' => $this->mine->id]);
    $about = auditEvent(['occurred_at' => '2026-12-21 10:00:00', 'branch_ids' => [$this->mine->id, $this->other->id]]);
    auditEvent(['branch_id' => $this->other->id]);
    auditEvent();
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds("?branch_id={$this->mine->id}"))->toBe([$of->id, $about->id]);
});

it('shows a branch auditor who was edited and who signed in among their people only', function () {
    $owner = User::factory()->owner()->create();
    $colleague = User::factory()->create(['username' => 'near', 'password' => 'secret-pass']);
    $colleague->branches()->attach($this->mine->id);
    $stranger = User::factory()->create(['username' => 'far', 'password' => 'secret-pass']);
    $stranger->branches()->attach($this->other->id);

    foreach ([$colleague, $stranger] as $person) {
        $this->actingAs($owner, 'sanctum')->putJson($this->tenantUrl("/api/users/{$person->id}"), [
            'name' => 'Renamed', 'username' => $person->username, 'role_id' => $person->role_id,
            'branch_ids' => $person->assignedBranchIds(),
            'permissions_grant' => [], 'permissions_deny' => [],
        ])->assertOk();
    }
    foreach (['near', 'far'] as $login) {
        $browser = new SpaBrowser($this, rtrim($this->tenantUrl('/'), '/'));
        $browser->send('POST', '/api/auth/login', ['login' => $login, 'password' => 'secret-pass'])->assertOk();
    }
    SpaBrowser::forgetRequestState();
    $this->actingAs(auditReader(['audit.view'], [$this->mine]), 'sanctum');

    $seen = fn (string $event): array => AuditEvent::query()->findMany(auditIds("?event={$event}&branch_id={$this->mine->id}"))
        ->pluck('subject_id')->all();

    expect($seen('user.updated'))->toBe([$colleague->id])
        ->and($seen('auth.login'))->toBe([$colleague->id])
        ->and(auditIds())->toHaveCount(2);
});

it('shows nothing to a bounded reader without a branch', function () {
    auditEvent();
    auditEvent(['branch_id' => $this->mine->id]);
    auditEvent(['branch_ids' => [$this->mine->id]]);
    $this->actingAs(auditReader(['audit.view']), 'sanctum');

    expect(auditIds())->toBe([]);
});

it('filters by actor, event and date range', function () {
    $actor = (string) str()->ulid();
    $subject = (string) str()->ulid();
    $early = auditEvent(['occurred_at' => '2026-12-09 21:59:59']);
    $first = auditEvent(['occurred_at' => '2026-12-09 22:00:00', 'actor_id' => $actor]);
    $second = auditEvent(['occurred_at' => '2026-12-11 21:59:59', 'event' => 'user.updated']);
    $third = auditEvent(['occurred_at' => '2026-12-11 22:00:00', 'subject_type' => 'thing', 'subject_id' => $subject]);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds("?actor_id={$actor}"))->toBe([$first->id])
        ->and(auditIds('?event=user.updated'))->toBe([$second->id])
        ->and(auditIds("?subject_type=thing&subject_id={$subject}"))->toBe([$third->id])
        // A day is a day in Cairo (here UTC+2), taken whole, both ends included.
        ->and(auditIds('?from=2026-12-10&to=2026-12-11'))->toBe([$second->id, $first->id])
        ->and(auditIds('?to=2026-12-09'))->toBe([$early->id])
        // A moment is taken as written: 00:00+02:00 is 22:00 UTC the day before.
        ->and(auditIds('?from='.urlencode('2026-12-12T00:00:00+02:00')))->toBe([$third->id])
        ->and(auditIds('?to='.urlencode('2026-12-10T00:00:00+02:00')))->toBe([$first->id, $early->id])
        ->and(auditIds("?event=user.updated&actor_id={$actor}"))->toBe([]);
});

it('takes a bare date as a whole day in Cairo, whatever the clocks do', function (string $day, string $first, string $last) {
    $at = fn (string $utc, int $shift = 0): string => CarbonImmutable::parse($utc, 'UTC')->addSeconds($shift)->toDateTimeString();
    auditEvent(['occurred_at' => $at($first, -1)]);
    $start = auditEvent(['occurred_at' => $first]);
    $end = auditEvent(['occurred_at' => $last]);
    auditEvent(['occurred_at' => $at($last, 1)]);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds("?from={$day}&to={$day}"))->toBe([$end->id, $start->id]);
})->with([
    'winter, UTC+2' => ['2026-01-15', '2026-01-14 22:00:00', '2026-01-15 21:59:59'],
    'summer, UTC+3' => ['2026-07-15', '2026-07-14 21:00:00', '2026-07-15 20:59:59'],
    'clocks go forward at midnight, 23 hours' => ['2026-04-24', '2026-04-23 22:00:00', '2026-04-24 20:59:59'],
    'clocks go back at midnight, 25 hours' => ['2026-10-29', '2026-10-28 21:00:00', '2026-10-29 21:59:59'],
]);

it('takes a timestamp with Z or an offset, with or without milliseconds', function (string $moment) {
    $before = auditEvent(['occurred_at' => '2026-12-10 09:59:59']);
    $on = auditEvent(['occurred_at' => '2026-12-10 10:00:00']);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');
    $moment = urlencode($moment);

    expect(auditIds("?from={$moment}"))->toBe([$on->id])
        ->and(auditIds("?to={$moment}"))->toBe([$on->id, $before->id]);
})->with([
    '2026-12-10T10:00:00Z',
    '2026-12-10T10:00:00.000Z',
    '2026-12-10T10:00:00+00:00',
    '2026-12-10T12:00:00+02:00',
    '2026-12-10T12:00:00.000+02:00',
]);

it('filters by the short subject type that recording stores', function () {
    $user = User::factory()->create();
    $event = app(RecordAudit::class)->handle(new AuditEntry('users.updated', subject: $user));
    auditEvent(['subject_type' => 'role', 'subject_id' => $user->id]);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds("?subject_type=user&subject_id={$user->id}"))->toBe([$event->id]);
});

it('gives a customer\'s history with the prescription, attachment and family events about them', function () {
    $customer = (string) str()->ulid();
    $someoneElse = (string) str()->ulid();
    $own = auditEvent(['occurred_at' => '2026-12-20 10:00:00', 'subject_type' => 'customer', 'subject_id' => $customer]);
    $prescription = auditEvent([
        'occurred_at' => '2026-12-21 10:00:00', 'event' => 'prescription.created', 'subject_type' => 'prescription',
        'subject_id' => (string) str()->ulid(), 'data' => ['customer_id' => $customer, 'number' => 'RX-1'],
    ]);
    $family = auditEvent([
        'occurred_at' => '2026-12-22 10:00:00', 'event' => 'family.member_added', 'subject_type' => 'family',
        'subject_id' => (string) str()->ulid(), 'data' => ['customer_id' => $customer],
    ]);
    auditEvent(['subject_type' => 'customer', 'subject_id' => $someoneElse]);
    auditEvent(['event' => 'attachment.uploaded', 'subject_type' => 'attachment', 'data' => ['customer_id' => $someoneElse]]);
    // Only prescription, attachment and family events count by their data; and only a customer's history looks there.
    auditEvent(['subject_type' => 'user', 'subject_id' => (string) str()->ulid(), 'data' => ['customer_id' => $customer]]);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds("?subject_type=customer&subject_id={$customer}"))->toBe([$family->id, $prescription->id, $own->id])
        ->and(auditIds("?subject_type=prescription&subject_id={$prescription->subject_id}"))->toBe([$prescription->id]);
});

it('keeps a customer\'s history within the reader\'s branches', function () {
    $customer = (string) str()->ulid();
    $mine = auditEvent(['branch_id' => $this->mine->id, 'subject_type' => 'customer', 'subject_id' => $customer]);
    auditEvent([
        'branch_id' => $this->other->id, 'event' => 'attachment.uploaded', 'subject_type' => 'attachment',
        'data' => ['customer_id' => $customer],
    ]);
    $this->actingAs(auditReader(['audit.view'], [$this->mine]), 'sanctum');

    expect(auditIds("?subject_type=customer&subject_id={$customer}"))->toBe([$mine->id]);
});

it('refuses malformed filters', function (string $query, string $field) {
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum')
        ->getJson($this->tenantUrl("/api/audit-events?{$query}"))
        ->assertStatus(422)
        ->assertJsonStructure(['errors' => [$field]]);
})->with([
    ['from=yesterday', 'from'],
    ['to=2026-13-01', 'to'],
    ['from=2026-12-10T10:00:00', 'from'],
    ['from=0000-01-01', 'from'],
    ['actor_id=nope', 'actor_id'],
    ['branch_id=nope', 'branch_id'],
    ['event[]=a', 'event'],
]);

it('answers with the whole record, an empty data object when there is none', function () {
    $full = auditEvent([
        'occurred_at' => '2026-12-21 10:00:00', 'actor_id' => $actor = (string) str()->ulid(), 'actor_name' => 'Nour',
        'branch_id' => $this->mine->id, 'event' => 'user.updated', 'severity' => Severity::Warning,
        'subject_type' => 'user', 'subject_id' => $subject = (string) str()->ulid(), 'subject_label' => 'Amal',
        'amount_minor' => 1500, 'data' => ['name' => ['to' => 'B', 'from' => 'A']], 'reason' => 'typo',
        'approved_by' => $approver = (string) str()->ulid(), 'ip' => '10.0.0.1', 'device' => 'Safari',
        'request_id' => 'req-1',
    ]);
    $bare = auditEvent();
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    $response = $this->getJson($this->tenantUrl('/api/audit-events'))->assertOk()
        ->assertJsonPath('data.0', [
            'id' => $full->id,
            'occurred_at' => '2026-12-21T10:00:00+00:00',
            'actor_id' => $actor,
            'actor_name' => 'Nour',
            'branch_id' => $this->mine->id,
            'event' => 'user.updated',
            'severity' => 'warning',
            'subject_type' => 'user',
            'subject_id' => $subject,
            'subject_label' => 'Amal',
            'amount_minor' => 1500,
            'data' => ['name' => ['to' => 'B', 'from' => 'A']],
            'reason' => 'typo',
            'approved_by' => $approver,
            'ip' => '10.0.0.1',
            'device' => 'Safari',
            'request_id' => 'req-1',
        ]);

    expect($response->json('data.1.id'))->toBe($bare->id)
        ->and($response->getContent())->toContain('"data":{}');
});

it('pages newest first with totals, without a query per row', function () {
    // All in one second, so the id alone has to order the rows across the page boundary.
    $ids = collect(range(1, 16))->map(fn (): string => auditEvent()->id)->sortDesc()->values()->all();
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');
    $url = $this->tenantUrl('/api/audit-events');

    DB::connection('tenant')->enableQueryLog();
    $first = $this->getJson($url)->assertOk();
    $queries = collect(DB::connection('tenant')->getQueryLog())->filter(fn (array $q): bool => str_contains($q['query'], 'audit_events'));
    DB::connection('tenant')->disableQueryLog();

    // The count and the page.
    expect($queries)->toHaveCount(2)
        ->and($first->json('data.*.id'))->toBe(array_slice($ids, 0, 15))
        ->and($first->json('meta'))->toBe(
            ['current_page' => 1, 'per_page' => 15, 'total' => 16, 'last_page' => 2, 'from' => 1, 'to' => 15]);

    $this->getJson($url.'?page=2')
        ->assertOk()
        ->assertJsonPath('data.*.id', [$ids[15]])
        ->assertJsonPath('meta', ['current_page' => 2, 'per_page' => 15, 'total' => 16, 'last_page' => 2, 'from' => 16, 'to' => 16]);
});

it('counts only the events the reader may see, under the filters', function () {
    foreach (range(1, 11) as $i) {
        auditEvent(['branch_id' => $this->mine->id]);
    }
    auditEvent(['branch_id' => $this->mine->id, 'event' => 'other.happened']);
    auditEvent(['branch_id' => $this->other->id]);
    auditEvent();
    $this->actingAs(auditReader(['audit.view'], [$this->mine]), 'sanctum');
    $meta = fn (string $query): array => $this->getJson($this->tenantUrl('/api/audit-events?'.$query))->assertOk()->json('meta');

    expect($meta('per_page=10'))->toBe(['current_page' => 1, 'per_page' => 10, 'total' => 12, 'last_page' => 2, 'from' => 1, 'to' => 10])
        ->and($meta('event=thing.happened&per_page=10&page=2'))
        ->toBe(['current_page' => 2, 'per_page' => 10, 'total' => 11, 'last_page' => 2, 'from' => 11, 'to' => 11]);
});

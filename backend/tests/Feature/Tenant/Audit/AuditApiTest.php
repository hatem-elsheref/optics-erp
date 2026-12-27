<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;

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

it('shows nothing to a bounded reader without a branch', function () {
    auditEvent();
    auditEvent(['branch_id' => $this->mine->id]);
    $this->actingAs(auditReader(['audit.view']), 'sanctum');

    expect(auditIds())->toBe([]);
});

it('filters by actor, event and date range', function () {
    $actor = (string) str()->ulid();
    $subject = (string) str()->ulid();
    $early = auditEvent(['occurred_at' => '2026-12-09 23:59:59']);
    $first = auditEvent(['occurred_at' => '2026-12-10 00:00:00', 'actor_id' => $actor]);
    $second = auditEvent(['occurred_at' => '2026-12-11 23:59:59', 'event' => 'user.updated']);
    $third = auditEvent(['occurred_at' => '2026-12-12 00:00:00', 'subject_type' => 'thing', 'subject_id' => $subject]);
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');

    expect(auditIds("?actor_id={$actor}"))->toBe([$first->id])
        ->and(auditIds('?event=user.updated'))->toBe([$second->id])
        ->and(auditIds("?subject_type=thing&subject_id={$subject}"))->toBe([$third->id])
        // A day is taken whole (UTC), both ends included.
        ->and(auditIds('?from=2026-12-10&to=2026-12-11'))->toBe([$second->id, $first->id])
        ->and(auditIds('?to=2026-12-09'))->toBe([$early->id])
        // A moment with an offset is taken as written: 02:00+02:00 is midnight UTC.
        ->and(auditIds('?from='.urlencode('2026-12-12T02:00:00+02:00')))->toBe([$third->id])
        ->and(auditIds('?to='.urlencode('2026-12-10T02:00:00+02:00')))->toBe([$first->id, $early->id])
        ->and(auditIds("?event=user.updated&actor_id={$actor}"))->toBe([]);
});

it('refuses malformed filters', function (string $query, string $field) {
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum')
        ->getJson($this->tenantUrl("/api/audit-events?{$query}"))
        ->assertStatus(422)
        ->assertJsonStructure(['errors' => [$field]]);
})->with([
    ['from=yesterday', 'from'],
    ['to=2026-13-01', 'to'],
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

it('pages fifty at a time, newest first, without a query per row', function () {
    // All in one second, so the id alone has to carry the cursor over the page boundary.
    $ids = collect(range(1, 51))->map(fn (): string => auditEvent()->id)->sortDesc()->values()->all();
    $this->actingAs(auditReader(['audit.view', 'branches.all']), 'sanctum');
    $url = $this->tenantUrl('/api/audit-events');

    DB::connection('tenant')->enableQueryLog();
    $first = $this->getJson($url)->assertOk()->assertJsonPath('meta.per_page', 50);
    $queries = collect(DB::connection('tenant')->getQueryLog())->filter(fn (array $q): bool => str_contains($q['query'], 'audit_events'));
    DB::connection('tenant')->disableQueryLog();

    expect($queries)->toHaveCount(1)
        ->and($first->json('data.*.id'))->toBe(array_slice($ids, 0, 50));

    $this->getJson($url.'?cursor='.$first->json('meta.next_cursor'))
        ->assertOk()
        ->assertJsonPath('data.*.id', [$ids[50]])
        ->assertJsonPath('meta.next_cursor', null);
});

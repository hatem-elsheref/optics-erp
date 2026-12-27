<?php

declare(strict_types=1);

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Tests\Support\Fixtures\BranchOwnedThing;

function record(AuditEntry $entry): AuditEvent
{
    // Read back, so the assertions are about what was stored.
    return app(RecordAudit::class)->handle($entry)->refresh();
}

function fromRequest(array $server): void
{
    app()->instance('request', Request::create('/', 'POST', server: $server));
}

it('records the actor, request and time', function () {
    $this->travelTo(CarbonImmutable::parse('2027-01-05 10:30:00'));
    $user = User::factory()->create(['name' => 'منى']);
    $this->actingAs($user);
    fromRequest(['REMOTE_ADDR' => '10.1.2.3', 'HTTP_USER_AGENT' => str_repeat('a', 300), 'HTTP_X_REQUEST_ID' => 'req-123']);

    $event = record(new AuditEntry(
        event: 'sales.refunded',
        severity: Severity::Warning,
        subject: $user,
        subjectLabel: 'Mona',
        amountMinor: -1250,
        data: ['from' => 1, 'to' => 2],
        reason: 'خطأ',
        approvedBy: $user->id,
    ));

    expect($event->occurred_at)->toBeInstanceOf(CarbonImmutable::class)
        ->and($event->occurred_at->toDateTimeString())->toBe('2027-01-05 10:30:00')
        ->and($event->actor_id)->toBe($user->id)
        ->and($event->actor_name)->toBe('منى')
        ->and($event->event)->toBe('sales.refunded')
        ->and($event->severity)->toBe(Severity::Warning)
        ->and($event->subject_type)->toBe($user->getMorphClass())
        ->and($event->subject_id)->toBe($user->id)
        ->and($event->subject_label)->toBe('Mona')
        ->and($event->amount_minor)->toBe(-1250)
        ->and($event->data)->toEqual(['from' => 1, 'to' => 2])
        ->and($event->reason)->toBe('خطأ')
        ->and($event->approved_by)->toBe($user->id)
        ->and($event->ip)->toBe('10.1.2.3')
        ->and($event->device)->toBe(str_repeat('a', 255))
        ->and($event->request_id)->toBe('req-123');
});

it('records no actor when nobody is signed in, and one request id per request', function () {
    fromRequest([]);

    $first = record(new AuditEntry('system.ran'));
    $second = record(new AuditEntry('system.ran'));

    expect($first->actor_id)->toBeNull()
        ->and($first->actor_name)->toBeNull()
        ->and($first->severity)->toBe(Severity::Info)
        ->and($first->data)->toBeNull()
        ->and($first->subject_type)->toBeNull()
        ->and(Str::isUlid($first->request_id))->toBeTrue()
        ->and($second->request_id)->toBe($first->request_id);
});

it('cuts over-long text instead of failing the change it records', function () {
    fromRequest(['HTTP_X_REQUEST_ID' => str_repeat('r', 200), 'HTTP_USER_AGENT' => "bad \xB1 bytes"]);

    $event = record(new AuditEntry('x.y', subjectLabel: str_repeat('ا', 300), reason: str_repeat('ب', 300)));

    expect(mb_strlen($event->subject_label))->toBe(255)
        ->and(mb_strlen($event->reason))->toBe(255)
        ->and($event->request_id)->toBe(str_repeat('r', 64))
        ->and($event->device)->toBe('bad ? bytes');
});

it('records the subject branch when the subject is a branch', function () {
    [$current, $other] = Branch::factory()->count(2)->create()->all();
    app(CurrentBranch::class)->set($current);

    expect(record(new AuditEntry('branches.deactivated', subject: $other))->branch_id)->toBe($other->id);
});

it('records the branch of a branch-owned subject', function () {
    [$current, $other] = Branch::factory()->count(2)->create()->all();
    app(CurrentBranch::class)->set($current);

    $owned = new BranchOwnedThing(['branch_id' => $other->id, 'name' => 'x']);
    $tenantWide = new BranchOwnedThing(['branch_id' => null, 'name' => 'x']);

    expect(record(new AuditEntry('things.changed', subject: $owned))->branch_id)->toBe($other->id)
        ->and(record(new AuditEntry('things.changed', subject: $tenantWide))->branch_id)->toBeNull();
});

it('falls back to the current branch, then null', function () {
    $branch = Branch::factory()->create();
    $user = User::factory()->create();
    app(CurrentBranch::class)->set($branch);

    expect(record(new AuditEntry('users.updated', subject: $user))->branch_id)->toBe($branch->id)
        ->and(record(new AuditEntry('settings.changed'))->branch_id)->toBe($branch->id);

    app(CurrentBranch::class)->clear();

    expect(record(new AuditEntry('roles.updated'))->branch_id)->toBeNull();
});

it('cannot be updated or deleted', function () {
    $event = record(new AuditEntry('roles.updated'));

    expect(fn () => $event->update(['event' => 'other']))->toThrow(LogicException::class, 'The audit trail cannot be changed.')
        ->and(fn () => $event->delete())->toThrow(LogicException::class, 'The audit trail cannot be changed.')
        ->and(AuditEvent::query()->findOrFail($event->id)->event)->toBe('roles.updated');
});

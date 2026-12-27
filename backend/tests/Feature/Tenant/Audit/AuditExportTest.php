<?php

declare(strict_types=1);

use App\Modules\Audit\Enums\Severity;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->mine = Branch::factory()->create(['code' => 'MINE', 'name' => 'المعادي']);
    $this->other = Branch::factory()->create(['code' => 'OTHER', 'name' => 'Zamalek']);
});

/**
 * @param  list<string>  $permissions
 * @param  list<Branch>  $branches
 */
function exporter(array $permissions, array $branches = [], string $locale = 'en'): User
{
    $user = User::factory()->create([
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
        'locale' => $locale,
    ]);
    $user->branches()->attach(array_map(fn (Branch $branch): string => $branch->id, $branches));

    return $user;
}

/** @param  array<string, mixed>  $attributes */
function exported(array $attributes = []): AuditEvent
{
    return AuditEvent::query()->create($attributes + [
        'occurred_at' => '2026-12-20 10:00:00',
        'event' => 'thing.happened',
        'severity' => Severity::Info,
    ]);
}

/** @return list<list<string>> */
function auditCsv(string $query = ''): array
{
    $content = test()->get(test()->tenantUrl('/api/audit/export'.$query))->assertOk()
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8')->streamedContent();
    expect($content)->toStartWith("\xEF\xBB\xBF");

    return array_map(fn (string $line): array => str_getcsv($line, escape: ''), explode("\n", rtrim(substr($content, 3), "\n")));
}

it('requires a session and audit.view', function () {
    $this->getJson($this->tenantUrl('/api/audit/export'))->assertUnauthorized();

    $this->actingAs(exporter(['users.manage', 'branches.all']), 'sanctum')
        ->getJson($this->tenantUrl('/api/audit/export'))->assertForbidden();
});

it('writes localized headers and the recorded values', function (string $locale, array $headers) {
    $this->actingAs(exporter(['audit.view', 'branches.all'], [], $locale), 'sanctum');
    exported([
        'actor_name' => '@Nour', 'branch_id' => $this->mine->id, 'subject_type' => 'user', 'subject_id' => 's1',
        'subject_label' => 'علي', 'amount_minor' => -500, 'reason' => '-why', 'data' => ['name' => 'علي'],
        'ip' => '127.0.0.1', 'device' => 'Mac',
    ]);

    expect(auditCsv())->toBe([
        $headers,
        [
            '2026-12-20 12:00:00', "\t@Nour", 'thing.happened', 'info', 'المعادي', 'user', 'علي', 's1', '-500', "\t-why",
            '{"name":"علي"}', '127.0.0.1', 'Mac',
        ],
    ])->and(AuditEvent::query()->count())->toBe(1);
})->with([
    'ar' => ['ar', ['الوقت', 'بواسطة', 'الحدث', 'الأهمية', 'الفرع', 'نوع العنصر', 'العنصر', 'معرّف العنصر',
        'المبلغ (بالوحدة الصغرى)', 'السبب', 'التفاصيل', 'عنوان IP', 'الجهاز']],
    'en' => ['en', ['Time', 'By', 'Event', 'Severity', 'Branch', 'Subject type', 'Subject', 'Subject ID',
        'Amount (minor units)', 'Reason', 'Details', 'IP address', 'Device']],
]);

it('applies every filter, newest first', function () {
    $this->actingAs(exporter(['audit.view', 'branches.all']), 'sanctum');
    $actor = (string) str()->ulid();
    exported(['event' => 'a', 'actor_id' => $actor, 'subject_type' => 'user', 'subject_id' => '1']);
    exported(['event' => 'b', 'occurred_at' => '2026-12-22 10:00:00', 'branch_id' => $this->other->id]);
    $events = fn (string $query) => array_column(array_slice(auditCsv($query), 1), 2);

    expect($events(''))->toBe(['b', 'a'])
        ->and($events('?event=a'))->toBe(['a'])
        ->and($events("?actor_id={$actor}"))->toBe(['a'])
        ->and($events('?subject_type=user&subject_id=1'))->toBe(['a'])
        ->and($events('?from=2026-12-21'))->toBe(['b'])
        ->and($events('?to=2026-12-21'))->toBe(['a'])
        ->and($events("?branch_id={$this->other->id}"))->toBe(['b']);

    $this->getJson($this->tenantUrl('/api/audit/export?from=yesterday'))
        ->assertStatus(422)->assertJsonPath('errors.from.0.code', 'date_format');
});

it('keeps a branch reader to their branches and never names another', function () {
    $this->actingAs(exporter(['audit.view'], [$this->mine]), 'sanctum');
    exported(['event' => 'tenant.wide']);
    exported(['event' => 'theirs', 'branch_id' => $this->other->id]);
    exported(['event' => 'ours', 'branch_id' => $this->mine->id]);
    // About a person who works in both: seen, though it happened in the other branch.
    exported(['event' => 'shared', 'branch_id' => $this->other->id, 'branch_ids' => [$this->mine->id, $this->other->id],
        'occurred_at' => '2026-12-19 10:00:00']);
    $rows = array_slice(auditCsv(), 1);

    expect(array_column($rows, 2))->toBe(['ours', 'shared'])
        ->and(array_column($rows, 4))->toBe(['المعادي', '']);

    $this->getJson($this->tenantUrl("/api/audit/export?branch_id={$this->other->id}"))
        ->assertForbidden()->assertJsonPath('errors.branch_id.0.code', 'branch_forbidden');
});

it('stops at 10,000 rows', function () {
    $this->actingAs(exporter(['audit.view', 'branches.all']), 'sanctum');
    $rows = array_map(fn (): array => [
        'id' => strtolower((string) str()->ulid()), 'occurred_at' => '2026-12-20 10:00:00', 'event' => 'bulk', 'severity' => 'info',
    ], range(1, 10_001));

    foreach (array_chunk($rows, 1000) as $chunk) {
        DB::connection('tenant')->table('audit_events')->insert($chunk);
    }

    expect(auditCsv())->toHaveCount(10_001);
});

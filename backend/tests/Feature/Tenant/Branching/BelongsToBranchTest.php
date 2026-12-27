<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Branching\MissingBranchContext;
use App\Shared\Branching\RunsInBranch;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Tests\Support\Fixtures\BranchOwnedThing;

final class RecordsItsBranch implements ShouldQueue
{
    use Queueable;

    /** @var list<string> */
    public static array $seen = [];

    public function __construct(public string $branchId, public bool $fails = false) {}

    /** @return list<object> */
    public function middleware(): array
    {
        return [new RunsInBranch($this->branchId)];
    }

    public function handle(CurrentBranch $current): void
    {
        self::$seen[] = $current->id();

        if ($this->fails) {
            throw new RuntimeException('job failed');
        }
    }
}

beforeEach(function () {
    RecordsItsBranch::$seen = [];
    $this->current = app(CurrentBranch::class);
    $this->maadi = Branch::create(['code' => 'maadi', 'name' => 'Maadi']);
    $this->nasr = Branch::create(['code' => 'NASR', 'name' => 'Nasr City']);

    foreach ([[$this->maadi, 'maadi thing'], [$this->nasr, 'nasr thing']] as [$branch, $name]) {
        $this->current->set($branch);
        BranchOwnedThing::create(['name' => $name]);
    }

    $this->current->clear();
});

it('stores branch codes in uppercase and branches active by default', function () {
    expect($this->maadi->code)->toBe('MAADI')
        ->and($this->maadi->is_active)->toBeTrue()
        ->and($this->maadi->fresh()->is_active)->toBeTrue()
        ->and($this->maadi->fresh()->created_at)->toBeInstanceOf(CarbonImmutable::class);
});

it('only returns rows of the current branch', function () {
    $this->current->set($this->maadi);

    expect(BranchOwnedThing::pluck('name')->all())->toBe(['maadi thing'])
        ->and(BranchOwnedThing::count())->toBe(1)
        ->and(BranchOwnedThing::where('name', 'x')->orWhere('name', 'nasr thing')->count())->toBe(0)
        ->and(BranchOwnedThing::query()->toSql())->toContain('`branch_owned_things`.`branch_id` = ?');
});

it('does not update or delete rows of another branch through a query', function () {
    $this->current->set($this->maadi);

    BranchOwnedThing::query()->update(['name' => 'changed']);
    BranchOwnedThing::query()->delete();

    expect(BranchOwnedThing::acrossBranches()->pluck('name')->all())->toBe(['nasr thing']);
});

it('fills branch_id from the current branch on create', function () {
    $this->current->set($this->nasr);

    $thing = BranchOwnedThing::create(['name' => 'new']);

    expect($thing->branch_id)->toBe($this->nasr->id)
        ->and($thing->branch->is($this->nasr))->toBeTrue()
        ->and(BranchOwnedThing::create(['name' => 'same', 'branch_id' => $this->nasr->id])->branch_id)->toBe($this->nasr->id);
});

it('refuses to create a row for another branch', function () {
    $this->current->set($this->maadi);

    expect(fn () => BranchOwnedThing::create(['name' => 'sneaky', 'branch_id' => $this->nasr->id]))
        ->toThrow(LogicException::class)
        ->and(BranchOwnedThing::acrossBranches()->count())->toBe(2);
});

it('refuses to move a row to another branch', function () {
    $this->current->set($this->maadi);
    $own = BranchOwnedThing::sole();
    $foreign = BranchOwnedThing::acrossBranches()->where('name', 'nasr thing')->sole();

    expect(fn () => $own->update(['branch_id' => $this->nasr->id]))->toThrow(LogicException::class)
        ->and(fn () => $foreign->update(['branch_id' => $this->maadi->id]))->toThrow(LogicException::class)
        ->and(BranchOwnedThing::acrossBranches()->orderBy('name')->pluck('branch_id')->all())
        ->toBe([$this->maadi->id, $this->nasr->id]);

    // Other changes, and writing the same branch again, stay allowed.
    $own->refresh()->update(['name' => 'renamed', 'branch_id' => $this->maadi->id]);

    expect(BranchOwnedThing::sole()->name)->toBe('renamed');
});

it('throws MissingBranchContext when no branch is set', function () {
    expect(fn () => BranchOwnedThing::all())->toThrow(MissingBranchContext::class)
        ->and(fn () => BranchOwnedThing::count())->toThrow(MissingBranchContext::class)
        ->and(fn () => BranchOwnedThing::query()->delete())->toThrow(MissingBranchContext::class)
        ->and(fn () => BranchOwnedThing::create(['name' => 'orphan']))->toThrow(MissingBranchContext::class)
        ->and(fn () => BranchOwnedThing::create(['name' => 'unchecked', 'branch_id' => $this->maadi->id]))
        ->toThrow(MissingBranchContext::class)
        ->and(fn () => $this->current->get())->toThrow(MissingBranchContext::class)
        ->and(fn () => $this->current->id())->toThrow(MissingBranchContext::class)
        ->and(BranchOwnedThing::acrossBranches()->count())->toBe(2);
});

it('returns all branches with acrossBranches()', function () {
    $this->current->set($this->maadi);

    expect(BranchOwnedThing::acrossBranches()->orderBy('name')->pluck('name')->all())->toBe(['maadi thing', 'nasr thing'])
        ->and(BranchOwnedThing::count())->toBe(1);
});

it('forgets the branch with the other scoped instances', function () {
    $this->current->set($this->maadi);

    expect(app(CurrentBranch::class))->toBe($this->current);

    app()->forgetScopedInstances();

    expect(app(CurrentBranch::class)->has())->toBeFalse();
});

it('sets and clears the branch around a queued job', function () {
    dispatch(new RecordsItsBranch($this->nasr->id));

    expect(RecordsItsBranch::$seen)->toBe([$this->nasr->id])
        ->and(app(CurrentBranch::class)->has())->toBeFalse();
});

it('puts back the branch of the caller after a job run in the same process, even a failed one', function () {
    $this->current->set($this->maadi);

    dispatch(new RecordsItsBranch($this->nasr->id));
    expect(fn () => dispatch(new RecordsItsBranch($this->nasr->id, fails: true)))->toThrow(RuntimeException::class, 'job failed');

    expect(RecordsItsBranch::$seen)->toBe([$this->nasr->id, $this->nasr->id])
        ->and($this->current->id())->toBe($this->maadi->id);
});

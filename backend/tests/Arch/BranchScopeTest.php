<?php

declare(strict_types=1);

use App\Shared\Branching\BelongsToBranch;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Finder\Finder;
use Tests\Support\ModuleFiles;
use Tests\Support\UsesTenant;
use Tests\TestCase;

// Needs the migrated tenant database, so unlike the other architecture tests it boots the application.
uses(TestCase::class, UsesTenant::class);

/** @return array<string, list<class-string<Model>>> table => the models reading it */
function modelsByTable(): array
{
    $classes = [];

    foreach (ModuleFiles::in('Models') as $path => $file) {
        [$module, $rest] = explode('/', $path, 2);
        $classes[] = "App\\Modules\\{$module}\\Models\\".str_replace(['/', '.php'], ['\\', ''], $rest);
    }

    foreach (Finder::create()->files()->in(base_path('tests/Support/Fixtures'))->name('*.php') as $file) {
        $classes[] = 'Tests\\Support\\Fixtures\\'.str_replace(['/', '.php'], ['\\', ''], $file->getRelativePathname());
    }

    $models = [];

    foreach ($classes as $class) {
        if (is_subclass_of($class, Model::class) && ! (new ReflectionClass($class))->isAbstract()) {
            $models[(new $class)->getTable()][] = $class;
        }
    }

    return $models;
}

test('every tenant table with a branch_id column has a model using BelongsToBranch', function () {
    // Not branch-scoped on purpose: the audit trail, the user <-> branch pivot, sequences (filtered by hand), and
    // prescriptions, seen in every branch like their customers (branch_id is where one was recorded), and the supplier
    // and customer ledgers, the shop's account with each (branch_id is where the document was, null for an opening balance).
    $allowed = ['audit_events', 'branch_user', 'customer_ledger', 'document_sequences', 'prescriptions', 'supplier_ledger'];
    $models = modelsByTable();
    $checked = [];
    $unscoped = [];

    foreach (Schema::getTableListing(DB::connection()->getDatabaseName(), schemaQualified: false) as $table) {
        if (in_array($table, $allowed, true) || ! in_array('branch_id', Schema::getColumnListing($table), true)) {
            continue;
        }

        $checked[] = $table;
        $readers = $models[$table] ?? [];
        $scoped = array_filter($readers, fn (string $class): bool => in_array(BelongsToBranch::class, class_uses_recursive($class), true));

        if ($readers === [] || count($scoped) !== count($readers)) {
            $unscoped[] = $table;
        }
    }

    // The fixture table proves the inspection looks at something.
    expect($checked)->toContain('branch_owned_things')
        ->and($unscoped)->toBe([]);
});

test('acrossBranches is called only from Queries', function () {
    $offenders = [];

    foreach (Finder::create()->files()->in(base_path('app'))->name('*.php') as $file) {
        $path = str_replace('\\', '/', $file->getRelativePathname());

        if (preg_match('#^(Modules/[^/]+/Queries|Shared/Branching)/#', $path) !== 1
            && stripos($file->getContents(), 'acrossBranches(') !== false) {
            $offenders[] = $path;
        }
    }

    expect($offenders)->toBe([]);
});

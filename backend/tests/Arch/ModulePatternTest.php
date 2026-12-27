<?php

declare(strict_types=1);

use Symfony\Component\Finder\SplFileInfo;
use Tests\Support\ModuleFiles;

// One shape for every module: Route → FormRequest (who may, and what is accepted) → Controller (hands over) →
// Action (writes) or Query (reads) → the answer.
$controllers = static fn (): array => array_map(
    fn (SplFileInfo $file): string => $file->getContents(),
    ModuleFiles::in('Controllers'),
);

$offenders = static fn (string $pattern): array => array_keys(
    array_filter($controllers(), fn (string $code): bool => preg_match($pattern, $code) === 1),
);

test('every controller is built on the base controller', function () use ($controllers) {
    expect(array_keys(array_filter($controllers(), fn (string $code): bool => ! str_contains($code, 'extends Controller'))))->toBe([]);
});

test('who may do something is decided by the form request, not the controller', function () use ($offenders) {
    expect($offenders('/Gate::|->hasPermission\(|->can\(|abort_(if|unless)\([^;]*403/'))->toBe([]);
});

test('input is checked by the form request, not the controller', function () use ($offenders) {
    expect($offenders('/->validate\(/'))->toBe([]);
});

test('controllers read through queries and write through actions', function () use ($offenders) {
    expect($offenders('/::query\(|\bDB::|->(save|update|delete|forceDelete)\(\s*[\[\)]/'))->toBe([]);
});

test('what changes data and writes it in the log does both or neither', function () {
    // Actions listed here log on purpose outside a transaction.
    // OnboardTenant spans CREATE DATABASE and two databases: it removes what it made instead.
    $onTheirOwn = ['Platform/OnboardTenant.php'];
    $loose = [];
    foreach (ModuleFiles::in('Actions') as $path => $file) {
        $code = $file->getContents();
        $writes = preg_match('/(->|::)(create|update|save|delete|forceDelete|restore|insert|updateOrCreate|firstOrCreate)\(/', $code) === 1;
        $audits = preg_match('/[aA]udit->handle\(/', $code) === 1;
        if ($writes && $audits && preg_match('/DB::(transaction|beginTransaction)\(/', $code) !== 1) {
            $loose[] = $path;
        }
    }
    sort($loose);

    expect(array_values(array_diff($loose, $onTheirOwn)))->toBe([]);
});

test('every answer has the same outside: data, with anything about it under meta', function () use ($controllers) {
    $odd = [];
    foreach ($controllers() as $path => $code) {
        // A bare value would let any keys through.
        if (preg_match('/response\(\)->json\(\s*[^\[\s]/', $code) === 1) {
            $odd[] = "{$path}: not written out";
        }
        preg_match_all('/response\(\)->json\(\s*\[/', $code, $calls, PREG_OFFSET_CAPTURE);
        foreach ($calls[0] as [$call, $at]) {
            for ($i = $at + strlen($call), $depth = 0, $top = ''; $depth >= 0 && $i < strlen($code); $i++) {
                $depth += match ($code[$i]) {
                    '[', '(' => 1,
                    ']', ')' => -1,
                    default => 0,
                };
                if ($depth === 0) {
                    $top .= $code[$i];
                }
            }
            preg_match_all("/'([a-z_]+)'\s*=>/", $top, $keys);
            foreach (array_diff($keys[1], ['data', 'meta', 'message']) as $key) {
                $odd[] = "{$path}: {$key}";
            }
        }
    }

    expect($odd)->toBe([]);
});

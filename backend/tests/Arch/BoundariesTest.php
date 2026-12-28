<?php

declare(strict_types=1);

use Symfony\Component\Finder\SplFileInfo;
use Tests\Support\ModuleFiles;

$matching = static fn (array $files, string $pattern): array => array_keys(
    array_filter($files, fn (SplFileInfo $file): bool => preg_match($pattern, $file->getContents()) === 1),
);

test('write actions take a data object, not an array', function () use ($matching) {
    // Matches an `array $x` parameter of handle(), also as ?array, array|null or ...$x.
    $pattern = '/function\s+handle\s*\((?:[^()]|\((?:[^()])*\))*?\barray\b(?:\|[\w\\\\]+)*\s+(?:&\s*|\.\.\.)?\$/';

    // MoveStock takes a list of Move data objects, which PHP can only type as an array.
    $listsOfData = ['Stock/MoveStock.php'];

    expect(array_values(array_diff($matching(ModuleFiles::in('Actions'), $pattern), $listsOfData)))->toBe([]);
});

test('central modules do not use tenant models and the reverse', function () use ($matching) {
    $platform = ModuleFiles::in(module: 'Platform');
    $tenant = array_diff_key(ModuleFiles::in(), $platform);

    expect($matching($platform, '/App\\\\Modules\\\\(?!Platform\\\\)\w+\\\\Models\b/'))->toBe([])
        ->and($matching($tenant, '/App\\\\Modules\\\\Platform\\\\/'))->toBe([]);
});

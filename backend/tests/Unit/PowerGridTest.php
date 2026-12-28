<?php

declare(strict_types=1);

use App\Modules\Catalog\Support\PowerGrid;

$spec = ['sph_from' => '-1.00', 'sph_to' => '+1.00', 'cyl_from' => '0', 'cyl_to' => '-0.50', 'axis' => '180'];

it('takes every quarter step of both ranges, ends included', function () use ($spec) {
    $entries = PowerGrid::expand($spec);
    $plain = array_values(array_filter($entries, fn (array $e) => $e['cyl'] === null));

    expect($entries)->toHaveCount(27)
        ->and($plain)->toHaveCount(9)
        ->and(array_unique(array_column($plain, 'axis')))->toBe([null])
        ->and(array_column($plain, 'sph'))->toBe(['-1.00', '-0.75', '-0.50', '-0.25', '0.00', '0.25', '0.50', '0.75', '1.00'])
        ->and(array_values(array_unique(array_column($entries, 'cyl'))))->toEqualCanonicalizing([null, '-0.25', '-0.50']);

    foreach ($entries as $entry) {
        foreach (['sph', 'cyl'] as $field) {
            if ($entry[$field] !== null) {
                expect($entry[$field])->toBeString()->toMatch('/^-?\d+\.\d\d$/');
            }
        }

        if ($entry['cyl'] !== null) {
            expect($entry['axis'])->toBe('180');
        }
    }
});

it('gives the same set for a reversed range', function () use ($spec) {
    $reversed = [...$spec, 'sph_from' => '+1.00', 'sph_to' => '-1.00', 'cyl_from' => '-0.50', 'cyl_to' => '0.00'];

    expect(PowerGrid::expand($reversed))->toBe(PowerGrid::expand($spec));
});

it('has one entry per sphere without a cylinder range, carrying add, bc and dia', function () {
    expect(PowerGrid::expand(['sph_from' => '-0.25', 'sph_to' => '0', 'add' => '2', 'bc' => '8.6', 'dia' => '14.2']))->toBe([
        ['sph' => '-0.25', 'cyl' => null, 'axis' => null, 'add' => '2.00', 'bc' => '8.60', 'dia' => '14.2'],
        ['sph' => '0.00', 'cyl' => null, 'axis' => null, 'add' => '2.00', 'bc' => '8.60', 'dia' => '14.2'],
    ]);
});

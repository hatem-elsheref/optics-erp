<?php

declare(strict_types=1);

use App\Shared\Optics\OpticalRanges;
use Brick\Math\Exception\RoundingNecessaryException;

it('gives the range, step and places of a field', function (string $field, string $min, string $max, string $step, int $places) {
    expect(OpticalRanges::spec($field))->toBe(['min' => $min, 'max' => $max, 'step' => $step, 'places' => $places]);
})->with([
    ['sph', '-30.00', '30.00', '0.25', 2],
    ['cyl', '-10.00', '10.00', '0.25', 2],
    ['axis', '1', '180', '1', 0],
    ['add', '0.50', '4.00', '0.25', 2],
    ['prism', '0.25', '10.00', '0.25', 2],
    ['pd', '20.0', '40.0', '0.5', 1],
    ['pd_binocular', '40.0', '80.0', '0.5', 1],
    ['height', '10.0', '40.0', '0.5', 1],
    ['bc', '7.00', '10.00', '0.05', 2],
    ['dia', '12.0', '16.0', '0.1', 1],
]);

it('writes a value with the field\'s places', function (?string $value, string $field, ?string $written) {
    expect(OpticalRanges::format($value, $field))->toBe($written);
})->with([
    ['-2.5', 'sph', '-2.50'],
    ['-0', 'cyl', '0.00'],
    ['14.20', 'dia', '14.2'],
    ['90', 'axis', '90'],
    [null, 'sph', null],
]);

it('does not round a value it cannot write exactly', function () {
    OpticalRanges::format('-2.125', 'sph');
})->throws(RoundingNecessaryException::class);

it('knows no other field', function () {
    OpticalRanges::spec('brand');
})->throws(InvalidArgumentException::class);

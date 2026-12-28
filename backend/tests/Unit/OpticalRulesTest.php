<?php

declare(strict_types=1);

use App\Modules\Prescriptions\Enums\LineKind;
use App\Modules\Prescriptions\Support\OpticalRules;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ClosureValidationRule;
use Tests\TestCase;

// The validator needs the application.
uses(TestCase::class);

/**
 * The rules that failed for one line, by field: ['sph' => ['Between'], …]. Every line carries a plano SPH unless given.
 *
 * @param  array<string, mixed>  $line
 * @return array<string, list<string>>
 */
function opticalFailures(array $line, LineKind $kind = LineKind::Spectacle): array
{
    $validator = Validator::make(['line' => ['sph' => '0.00', ...$line]], OpticalRules::lineRules('line.', $kind));
    $validator->passes();

    $failed = [];
    foreach ($validator->failed() as $field => $rules) {
        $failed[substr($field, 5)] = array_values(array_diff(array_keys($rules), [ClosureValidationRule::class]));
    }
    foreach ($validator->errors()->messages() as $field => $messages) {
        foreach ($messages as $message) {
            if (preg_match('/^[a-z_]+$/', $message) === 1) {
                $failed[substr($field, 5)][] = $message;
            }
        }
    }

    return $failed;
}

// Field, kind, min, max, below, above, off-step (and the rule that refuses it), what else the line needs.
dataset('optical table', [
    'SPH' => ['sph', LineKind::Spectacle, '-30.00', '30.00', '-30.25', '30.25', '-2.10', 'MultipleOf', []],
    'SPH contact' => ['sph', LineKind::Contact, '-30.00', '30.00', '-30.25', '30.25', '1.30', 'MultipleOf', []],
    'CYL' => ['cyl', LineKind::Spectacle, '-10.00', '10.00', '-10.25', '10.25', '-0.30', 'MultipleOf', ['axis' => 90]],
    'AXIS' => ['axis', LineKind::Spectacle, 1, 180, 0, 181, 90.5, 'Integer', ['cyl' => '-1.00']],
    'ADD' => ['add', LineKind::Spectacle, '0.50', '4.00', '0.25', '4.25', '1.10', 'MultipleOf', []],
    'ADD contact' => ['add', LineKind::Contact, '0.50', '4.00', '0.25', '4.25', '1.10', 'MultipleOf', []],
    'Prism' => ['prism', LineKind::Spectacle, '0.25', '10.00', '0.00', '10.25', '0.30', 'MultipleOf', ['prism_base' => 'in']],
    'PD mono' => ['pd', LineKind::Spectacle, '20.0', '40.0', '19.5', '40.5', '31.2', 'MultipleOf', []],
    'Height' => ['height', LineKind::Spectacle, '10.0', '40.0', '9.5', '40.5', '20.3', 'MultipleOf', []],
    'BC' => ['bc', LineKind::Contact, '7.00', '10.00', '6.95', '10.05', '8.62', 'MultipleOf', []],
    'DIA' => ['dia', LineKind::Contact, '12.0', '16.0', '11.9', '16.1', '14.25', 'MultipleOf', []],
]);

it('accepts the minimum and the maximum', function (
    string $field, LineKind $kind, mixed $min, mixed $max, mixed $below, mixed $above, mixed $offStep, string $stepRule, array $with,
) {
    expect(opticalFailures([$field => $min, ...$with], $kind))->toBe([])
        ->and(opticalFailures([$field => $max, ...$with], $kind))->toBe([]);
})->with('optical table');

it('refuses just below and just above the range', function (
    string $field, LineKind $kind, mixed $min, mixed $max, mixed $below, mixed $above, mixed $offStep, string $stepRule, array $with,
) {
    expect(opticalFailures([$field => $below, ...$with], $kind)[$field] ?? [])->toContain('Between')
        ->and(opticalFailures([$field => $above, ...$with], $kind)[$field] ?? [])->toContain('Between');
})->with('optical table');

it('refuses a value off the step', function (
    string $field, LineKind $kind, mixed $min, mixed $max, mixed $below, mixed $above, mixed $offStep, string $stepRule, array $with,
) {
    expect(opticalFailures([$field => $offStep, ...$with], $kind))->toBe([$field => [$stepRule]]);
})->with('optical table');

it('takes numbers as JSON numbers or as strings', function () {
    expect(opticalFailures(['sph' => -2.25, 'cyl' => -0.75, 'axis' => '90']))->toBe([])
        ->and(opticalFailures(['bc' => 8.6, 'dia' => 14.2], LineKind::Contact))->toBe([])
        ->and(opticalFailures(['sph' => 'abc'])['sph'])->toContain('Numeric');
});

it('needs SPH on every line, plano written 0.00', function () {
    $validator = Validator::make(['line' => []], OpticalRules::lineRules('line.', LineKind::Spectacle));

    expect($validator->fails())->toBeTrue()
        ->and(array_keys($validator->failed()['line.sph']))->toBe(['Required'])
        ->and(opticalFailures(['sph' => '0.00']))->toBe([])
        ->and(opticalFailures(['sph' => 0]))->toBe([]);
});

it('ties AXIS to CYL: required with it, refused without it', function () {
    expect(opticalFailures(['cyl' => '-1.00']))->toBe(['axis' => ['RequiredWith']])
        ->and(opticalFailures(['axis' => 90]))->toBe(['axis' => ['ProhibitedIf']])
        ->and(opticalFailures(['cyl' => null, 'axis' => null]))->toBe([]);
});

it('refuses a CYL of zero', function (mixed $zero) {
    expect(opticalFailures(['cyl' => $zero, 'axis' => 90]))->toBe(['cyl' => ['not_zero']]);
})->with(['0', '0.00', '-0.00', 0]);

it('ties the prism base to the prism', function () {
    expect(opticalFailures(['prism' => '1.00']))->toBe(['prism_base' => ['RequiredWith']])
        ->and(opticalFailures(['prism_base' => 'in']))->toBe(['prism_base' => ['ProhibitedIf']])
        ->and(opticalFailures(['prism' => '1.00', 'prism_base' => 'sideways'])['prism_base'])->toBe(['In']);
});

it('keeps spectacle and contact fields to their own kind', function () {
    expect(opticalFailures(['bc' => '8.60', 'dia' => '14.2', 'brand' => 'Acuvue']))
        ->toBe(['bc' => ['Prohibited'], 'dia' => ['Prohibited'], 'brand' => ['Prohibited']])
        ->and(opticalFailures(
            ['add' => '1.00', 'prism' => '1.00', 'prism_base' => 'in', 'va' => '6/6', 'pd' => '31.0', 'height' => '20.0'],
            LineKind::Contact,
        ))
        // ADD belongs to both: multifocal contact lenses.
        ->toBe([
            'prism' => ['Prohibited'], 'prism_base' => ['Prohibited'],
            'va' => ['Prohibited'], 'pd' => ['Prohibited'], 'height' => ['Prohibited'],
        ]);
});

it('limits VA and brand to short text', function () {
    expect(opticalFailures(['va' => '6/6'])['va'] ?? [])->toBe([])
        ->and(opticalFailures(['va' => str_repeat('6', 11)])['va'])->toBe(['Max'])
        ->and(opticalFailures(['brand' => str_repeat('a', 81)], LineKind::Contact)['brand'])->toBe(['Max']);
});

it('checks the binocular PD', function (mixed $value, ?string $rule) {
    $validator = Validator::make(['pd_binocular' => $value], ['pd_binocular' => OpticalRules::binocularPdRules()]);
    $validator->passes();

    expect(array_keys($validator->failed()['pd_binocular'] ?? []))->toBe($rule === null ? [] : [$rule]);
})->with([
    'min' => ['40.0', null],
    'max' => ['80.0', null],
    'below' => ['39.5', 'Between'],
    'above' => ['80.5', 'Between'],
    'off step' => ['62.2', 'MultipleOf'],
    'none' => [null, null],
]);

it('writes stored values with fixed decimals', function (?string $value, ?string $written) {
    expect(OpticalRules::format($value))->toBe($written);
})->with([
    ['-2.25', '-2.25'],
    ['0.00', '0.00'],
    ['-0.00', '0.00'],
    ['30.00', '30.00'],
    ['62.5', '62.5'],
    [null, null],
]);

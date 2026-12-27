<?php

declare(strict_types=1);

use App\Shared\Http\ApiError;
use App\Shared\Http\CursorPage;

/** @param  array<string, mixed>  $parameters */
function encodedCursor(mixed $parameters): string
{
    return rtrim(strtr(base64_encode((string) json_encode($parameters)), '+/', '-_'), '=');
}

it('reads no cursor when none is sent', function () {
    expect(CursorPage::cursor(null, ['name', 'id'], []))->toBeNull();
});

it('reads a cursor that has every key of the order', function () {
    $cursor = CursorPage::cursor(
        encodedCursor(['occurred_at' => '2026-12-20 10:00:00', 'id' => 'abc', '_pointsToNextItems' => false]),
        ['occurred_at', 'id'],
        ['occurred_at'],
    );

    expect($cursor?->parameter('id'))->toBe('abc')
        ->and($cursor->pointsToPreviousItems())->toBeTrue();
});

it('refuses a cursor it cannot use', function (mixed $raw) {
    try {
        CursorPage::cursor($raw, ['occurred_at', 'id'], ['occurred_at']);
        $this->fail('The cursor was accepted.');
    } catch (ApiError $e) {
        expect([$e->field, $e->errorCode, $e->status])->toBe(['cursor', 'invalid', 422]);
    }
})->with(function (): array {
    $good = ['occurred_at' => '2026-12-20 10:00:00', 'id' => 'abc', '_pointsToNextItems' => true];

    return [
        'not base64' => ['%%%'],
        'not json' => [base64_encode('nope')],
        'not an object' => [encodedCursor('text')],
        'no direction' => [encodedCursor(['occurred_at' => '2026-12-20 10:00:00', 'id' => 'abc'])],
        'a key missing' => [encodedCursor(['id' => 'abc', '_pointsToNextItems' => true])],
        'keys of another list' => [encodedCursor(['name' => 'a', 'id' => 'abc', '_pointsToNextItems' => true])],
        'a list as value' => [encodedCursor(['id' => ['a', 'b']] + $good)],
        'null as value' => [encodedCursor(['id' => null] + $good)],
        'not a date' => [encodedCursor(['occurred_at' => 'yesterday'] + $good)],
        'an impossible date' => [encodedCursor(['occurred_at' => '2026-02-30 10:00:00'] + $good)],
        'sent as a list' => [['a']],
    ];
});

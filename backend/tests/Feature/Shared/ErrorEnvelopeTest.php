<?php

declare(strict_types=1);

use App\Shared\Http\ApiError;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;

it('renders a validation failure as code and params', function () {
    Route::post('/api/_test/validate', fn (Request $request) => $request->validate(['name' => 'required']));

    $response = $this->postJson('/api/_test/validate')->assertStatus(422);

    expect($response->json('errors.name.0.code'))->toBe('required')
        ->and($response->json('message'))->toBeString()->not->toBeEmpty();
});

it('renders ApiError with its status and params', function () {
    Route::get('/api/_test/forbidden', fn () => ApiError::make('branch', 'branch_forbidden', [], 403));

    $response = $this->getJson('/api/_test/forbidden')->assertStatus(403);

    expect($response->json('errors.branch.0'))->toBe(['code' => 'branch_forbidden', 'params' => []])
        ->and($response->json('message'))->toBeString()->not->toBeEmpty();
});

it('sends empty params as a JSON object', function () {
    Route::get('/api/_test/forbidden', fn () => ApiError::make('branch', 'branch_forbidden', [], 403));

    expect($this->getJson('/api/_test/forbidden')->getContent())->toContain('"params":{}');
});

it('passes code messages and their params through', function () {
    Route::get('/api/_test/custom', fn () => throw ValidationException::withMessages([
        'email' => 'account_inactive',
        'qty' => [['over_max', ['max' => 20]]],
    ]));

    $errors = $this->getJson('/api/_test/custom')->assertStatus(422)->json('errors');

    expect($errors['email'])->toBe([['code' => 'account_inactive', 'params' => []]])
        ->and($errors['qty'])->toBe([['code' => 'over_max', 'params' => ['max' => 20]]]);
});

it('names the parameters of built-in rules and keeps custom codes beside them', function () {
    Route::post('/api/_test/rules', fn (Request $request) => $request->validate([
        'name' => ['string', 'max:3'],
        'qty' => ['integer', 'between:2,5'],
        'sku' => [fn (string $attribute, mixed $value, Closure $fail) => $fail('sku_taken'), 'min:10'],
    ]));

    $errors = $this->postJson('/api/_test/rules', ['name' => 'abcdef', 'qty' => 9, 'sku' => 'x'])->json('errors');

    expect($errors['name'])->toBe([['code' => 'max', 'params' => ['max' => 3]]])
        ->and($errors['qty'])->toBe([['code' => 'between', 'params' => ['min' => 2, 'max' => 5]]])
        ->and($errors['sku'])->toBe([
            ['code' => 'sku_taken', 'params' => []],
            ['code' => 'min', 'params' => ['min' => 10]],
        ]);
});

it('lists the allowed or related values of list rules', function () {
    Route::post('/api/_test/lists', fn (Request $request) => $request->validate(['id' => 'in:a,b', 'other' => 'required_with:id']));

    $errors = $this->postJson('/api/_test/lists', ['id' => 'z'])->json('errors');

    expect($errors['id'])->toBe([['code' => 'in', 'params' => ['values' => ['a', 'b']]]])
        ->and($errors['other'])->toBe([['code' => 'required_with', 'params' => ['values' => ['id']]]]);
});

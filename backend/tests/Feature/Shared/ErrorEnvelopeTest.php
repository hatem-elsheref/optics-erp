<?php

declare(strict_types=1);

use App\Shared\Http\ApiError;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\Rules\Password;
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

it('does not shift rule names when a built-in rule has a code message', function () {
    Route::post('/api/_test/messages', fn (Request $request) => $request->validate(
        ['e' => ['email', 'max:3']],
        ['e.email' => 'bad_email'],
    ));

    expect($this->postJson('/api/_test/messages', ['e' => 'abcdef'])->json('errors.e'))->toBe([
        ['code' => 'bad_email', 'params' => []],
        ['code' => 'max', 'params' => ['max' => 3]],
    ]);
});

it('names every message of a rule that adds several', function () {
    Route::post('/api/_test/password', fn (Request $request) => $request->validate([
        'secret' => [Password::min(2)->numbers()->symbols(), 'confirmed'],
    ]));

    $errors = $this->postJson('/api/_test/password', ['secret' => 'abc'])->json('errors.secret');

    expect(array_column($errors, 'code'))->toBe(['password', 'password', 'confirmed']);
});

it('keeps rule names right after several failing closures', function () {
    $fails = fn (string $text) => fn (string $attribute, mixed $value, Closure $fail) => $fail($text);
    Route::post('/api/_test/closures', fn (Request $request) => $request->validate([
        'sku' => [$fails('First sentence.'), $fails('Second sentence.'), 'min:10'],
    ]));

    expect($this->postJson('/api/_test/closures', ['sku' => 'x'])->json('errors.sku'))->toBe([
        ['code' => 'invalid', 'params' => []],
        ['code' => 'invalid', 'params' => []],
        ['code' => 'min', 'params' => ['min' => 10]],
    ]);
});

it('puts 401, 403 and 404 in the envelope', function (Closure $throw, int $status, string $field, string $code) {
    Route::get('api/_probe/refused', $throw);

    $this->getJson('/api/_probe/refused')
        ->assertStatus($status)
        ->assertJsonPath("errors.{$field}.0.code", $code)
        ->assertJsonStructure(['message', 'errors']);
})->with([
    'unauthenticated' => [fn () => throw new AuthenticationException, 401, 'auth', 'unauthenticated'],
    'authorization' => [fn () => throw new AuthorizationException, 403, 'auth', 'forbidden'],
    'abort 403' => [fn () => abort(403), 403, 'auth', 'forbidden'],
    'model not found' => [fn () => throw new ModelNotFoundException, 404, 'resource', 'not_found'],
    'abort 404' => [fn () => abort(404), 404, 'resource', 'not_found'],
]);

it('envelopes a throttled request as 429 and keeps Retry-After', function () {
    Route::get('api/_probe/throttled', fn () => 'ok')->middleware('throttle:1,1');

    $this->getJson('/api/_probe/throttled')->assertOk();
    $response = $this->getJson('/api/_probe/throttled')
        ->assertStatus(429)
        ->assertJsonPath('errors.request.0.code', 'too_many_requests')
        ->assertHeader('Retry-After');

    expect((int) $response->headers->get('Retry-After'))->toBeGreaterThan(0);
});

it('envelopes a wrong method as 405 and keeps Allow', function () {
    Route::post('api/_probe/post-only', fn () => 'ok');

    $this->getJson('/api/_probe/post-only')
        ->assertStatus(405)
        ->assertJsonPath('errors.request.0.code', 'method_not_allowed')
        ->assertHeader('Allow', 'POST');
});

it('envelopes an unknown API path as 404', function () {
    $this->getJson('/api/_probe/missing')->assertStatus(404)->assertJsonPath('errors.resource.0.code', 'not_found');
});

it('envelopes a form request that does not authorize as 403', function () {
    Route::post('api/_probe/denied', fn (DeniedRequest $request) => 'ok');

    $this->postJson('/api/_probe/denied')->assertStatus(403)->assertJsonPath('errors.auth.0.code', 'forbidden');
});

class DeniedRequest extends FormRequest
{
    public function authorize(): bool
    {
        return false;
    }
}

<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ClosureValidationRule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * The one error shape of the API: {message, errors: {field: [{code, params}]}}.
 *
 * A validation message is either a code ("account_inactive"), a code with params (['over_max', ['max' => 20]],
 * nested once more in ValidationException::withMessages), or a Laravel rule sentence, which becomes the rule
 * name ("required", "max") with the rule's parameters.
 */
final class ErrorEnvelope
{
    private const CODE = '/^[a-z][a-z0-9_]*$/';

    /** Names of the parameters each rule takes, in order. Rules not listed expose none (e.g. unique/exists). */
    private const PARAMS = [
        'max' => ['max'], 'min' => ['min'], 'size' => ['size'], 'between' => ['min', 'max'],
        'digits' => ['digits'], 'digits_between' => ['min', 'max'], 'max_digits' => ['max'], 'min_digits' => ['min'],
        'decimal' => ['min', 'max'], 'multiple_of' => ['value'], 'date_format' => ['format'],
        'gt' => ['value'], 'gte' => ['value'], 'lt' => ['value'], 'lte' => ['value'],
        'after' => ['date'], 'after_or_equal' => ['date'], 'before' => ['date'], 'before_or_equal' => ['date'], 'date_equals' => ['date'],
        'same' => ['other'], 'different' => ['other'], 'required_if' => ['other', 'value'], 'required_unless' => ['other', 'value'],
    ];

    /** Rules whose parameters are one list. */
    private const LISTS = [
        'in', 'not_in', 'mimes', 'mimetypes', 'extensions', 'starts_with', 'ends_with',
        'required_with', 'required_with_all', 'required_without', 'required_without_all', 'required_array_keys',
    ];

    /** Refusals Laravel raises itself: status => [field, code]. */
    private const REFUSALS = [
        401 => ['auth', 'unauthenticated'],
        403 => ['auth', 'forbidden'],
        404 => ['resource', 'not_found'],
        405 => ['request', 'method_not_allowed'],
        419 => ['auth', 'csrf_mismatch'],
        429 => ['request', 'too_many_requests'],
    ];

    public static function render(ApiError|ValidationException|AuthenticationException|HttpException $e, Request $request): ?JsonResponse
    {
        if ($e instanceof ApiError) {
            return self::response($e->getMessage(), [$e->field => [self::entry($e->errorCode, $e->params)]], $e->status);
        }

        // Web forms keep Laravel's redirect with errors.
        if (! $request->is('api/*') && ! $request->expectsJson()) {
            return null;
        }

        if (! $e instanceof ValidationException) {
            return $e instanceof HttpException
                ? self::refusal($e->getStatusCode(), $e->getHeaders())
                : self::refusal(401);
        }

        return self::response('The given data was invalid.', self::validationErrors($e), $e->status);
    }

    /**
     * Null for a status without a code, which leaves Laravel's own answer.
     *
     * @param  array<string, mixed>  $headers  such as Retry-After and Allow
     */
    private static function refusal(int $status, array $headers = []): ?JsonResponse
    {
        if (! isset(self::REFUSALS[$status])) {
            return null;
        }

        [$field, $code] = self::REFUSALS[$status];

        return self::response('The request could not be completed.', [$field => [self::entry($code, [])]], $status)
            ->withHeaders($headers);
    }

    /**
     * @return array<string, list<array{code: string, params: object}>>
     */
    private static function validationErrors(ValidationException $e): array
    {
        $errors = [];

        foreach ($e->errors() as $field => $messages) {
            foreach ($messages as $message) {
                $errors[$field][] = match (true) {
                    is_array($message) => self::entry($message[0], $message[1] ?? []),
                    preg_match(self::CODE, $message) === 1 => self::entry($message, []),
                    default => self::fromRule($e->validator, $field, $message),
                };
            }
        }

        return $errors;
    }

    /**
     * A rule sentence, named after the rule that produced it.
     *
     * @return array{code: string, params: object}
     */
    private static function fromRule(Validator $validator, string $field, string $message): array
    {
        $source = $validator instanceof CodedValidator ? $validator->sourceOf($field, $message) : null;
        $rule = $source['rule'] ?? null;

        // Closures and anonymous classes have no name to give the client.
        if ($rule === null || $rule === ClosureValidationRule::class || str_contains($rule, '@anonymous')) {
            return self::entry('invalid', []);
        }

        $code = Str::snake(class_basename($rule));

        return self::entry($code, self::params($code, $source['parameters']));
    }

    /**
     * @param  array<int, mixed>  $values
     * @return array<string, mixed>
     */
    private static function params(string $rule, array $values): array
    {
        if ($values === []) {
            return [];
        }

        if (in_array($rule, self::LISTS, true)) {
            return ['values' => array_values($values)];
        }

        $params = [];
        foreach (self::PARAMS[$rule] ?? [] as $i => $name) {
            if (isset($values[$i])) {
                $params[$name] = is_numeric($values[$i]) ? $values[$i] + 0 : $values[$i];
            }
        }

        return $params;
    }

    /**
     * @param  array<string, mixed>  $params
     * @return array{code: string, params: object}
     */
    private static function entry(string $code, array $params): array
    {
        return ['code' => $code, 'params' => (object) $params];
    }

    /**
     * @param  array<string, list<array{code: string, params: object}>>  $errors
     */
    private static function response(string $message, array $errors, int $status): JsonResponse
    {
        return new JsonResponse(['message' => $message, 'errors' => $errors], $status);
    }
}

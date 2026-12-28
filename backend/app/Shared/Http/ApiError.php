<?php

declare(strict_types=1);

namespace App\Shared\Http;

use RuntimeException;

/**
 * A refusal the client can act on, rendered by ErrorEnvelope as {message, errors: {field: [{code, params}]}}.
 * A module may subclass it for a refusal its callers need to catch and read.
 */
class ApiError extends RuntimeException
{
    /**
     * @param  array<string, mixed>  $params
     */
    protected function __construct(
        public readonly string $field,
        public readonly string $errorCode,
        public readonly array $params,
        public readonly int $status,
    ) {
        parent::__construct('The request could not be completed.');
    }

    /**
     * @param  array<string, mixed>  $params
     */
    public static function make(string $field, string $code, array $params = [], int $status = 422): never
    {
        throw new self($field, $code, $params, $status);
    }
}

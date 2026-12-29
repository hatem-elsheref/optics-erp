<?php

declare(strict_types=1);

namespace App\Modules\Stock;

use App\Shared\Http\ApiError;

/**
 * Why MoveStock would not make one of its moves: 422 in the error envelope. `move` is that move's `line` when it has one,
 * else its position in the list given, so a caller with lines can name the line:
 * `throw $e->forField("lines.{$e->move}.quantity")`.
 */
abstract class StockRefusal extends ApiError
{
    /** @param  array<string, mixed>  $params */
    protected function __construct(
        public readonly string $variantId,
        public readonly int $move,
        string $field,
        string $code,
        array $params = [],
    ) {
        parent::__construct($field, $code, $params, 422);
    }

    /** The same refusal under another field of the request. */
    abstract public function forField(string $field): static;
}

<?php

declare(strict_types=1);

namespace App\Modules\Stock\Actions;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\CostExceedsStockValue;
use App\Modules\Stock\CostRequired;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Models\StockLevel;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\StockInsufficient;
use App\Modules\Stock\VariantNotStockable;
use App\Shared\Branching\CurrentBranch;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use LogicException;

/**
 * The only writer of `stock_levels` and `stock_movements`. Call it inside the transaction that saves the document: the
 * levels stay locked until that transaction ends, and a rollback takes the movements with it. Give one document's moves
 * in one call: rows are locked in variant id order, so two documents cannot wait on each other. Let the transaction
 * retry (`DB::transaction(..., attempts: 3)`), as MySQL may still end one of two writers with a deadlock.
 *
 * Average cost (4 places, half up): goods coming in are weighed into it; goods going out leave it as it is, unless they
 * go at their own cost, which is then taken back out (kept when nothing is left, never below zero). A move without a
 * cost is made at the average and leaves it; coming in where nothing is held at no average, it is refused.
 */
final class MoveStock
{
    private const PLACES = 4;

    public function __construct(private readonly CurrentBranch $branch) {}

    /**
     * Makes the moves in the order given, all or none.
     *
     * @param  string  $branchId  the current branch
     * @param  list<Move>  $moves
     * @return list<StockMovement> one per move, in the same order
     *
     * @throws StockInsufficient
     * @throws CostRequired
     * @throws VariantNotStockable
     */
    public function handle(string $branchId, array $moves): array
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('MoveStock must run inside a transaction.');
        }

        if ($branchId !== $this->branch->id()) {
            throw new LogicException('MoveStock moves the current branch only.');
        }

        if ($moves === []) {
            return [];
        }

        $ids = array_values(array_unique(array_map(static fn (Move $move): string => $move->variantId, $moves)));
        sort($ids, SORT_STRING);

        $this->guardStockable($ids, $moves);

        return $this->write($branchId, $moves, $this->lockLevels($branchId, $ids));
    }

    /**
     * @param  list<string>  $ids
     * @param  list<Move>  $moves
     */
    private function guardStockable(array $ids, array $moves): void
    {
        $productIds = ProductVariant::query()->whereKey($ids)->distinct()->pluck('product_id')->all();
        // Shared, so that nothing can be archived under the movements; taken before any level, and the products before
        // their variants, as the catalog locks them. The variants are read locking too: a plain read could still show
        // them as they were before the products were locked.
        $products = Product::query()->whereKey($productIds)->orderBy('id')->sharedLock()->get()->keyBy('id');
        $variants = ProductVariant::query()->whereKey($ids)->orderBy('id')->sharedLock()
            ->get(['id', 'product_id', 'archived_at'])->keyBy('id');

        foreach ($moves as $i => $move) {
            $variant = $variants->get($move->variantId);
            $product = $variant === null ? null : $products->get($variant->product_id);

            if ($variant === null || $product === null) {
                throw new InvalidArgumentException("No variant {$move->variantId}.");
            }

            if (! $product->isStocked()) {
                throw new VariantNotStockable($move->variantId, 'product_ordered_no_stock', $move->line ?? $i);
            }

            // What is left of something archived can still be taken out, and what was sent between branches still arrives
            // (or comes back): it already belongs to the shop.
            if ($move->type->takesArchived()) {
                continue;
            }

            if ($product->archived_at !== null) {
                throw new VariantNotStockable($move->variantId, 'product_archived', $move->line ?? $i);
            }

            if ($variant->archived_at !== null) {
                throw new VariantNotStockable($move->variantId, 'variant_archived', $move->line ?? $i);
            }
        }
    }

    /**
     * @param  list<string>  $ids  sorted
     * @return array<string, array{quantity: int, average: BigDecimal}> what each variant has, locked
     */
    private function lockLevels(string $branchId, array $ids): array
    {
        // Creates the missing rows and locks each either way, as AllocateDocumentNumber does: selecting a missing row
        // FOR UPDATE first would let two first movements both take a gap lock and deadlock on the insert.
        DB::table('stock_levels')->upsert(
            array_map(static fn (string $id): array => ['branch_id' => $branchId, 'variant_id' => $id], $ids),
            ['branch_id', 'variant_id'],
            ['quantity' => DB::raw('stock_levels.quantity')],
        );

        // A locking read sees what is committed now, whatever the transaction has read before.
        $rows = StockLevel::query()->whereIn('variant_id', $ids)->orderBy('variant_id')->lockForUpdate()->get();

        $levels = [];

        foreach ($rows as $row) {
            $levels[$row->variant_id] = ['quantity' => $row->quantity, 'average' => BigDecimal::of($row->avg_cost)];
        }

        return $levels;
    }

    /**
     * @param  list<Move>  $moves
     * @param  array<string, array{quantity: int, average: BigDecimal}>  $levels
     * @return list<StockMovement>
     */
    private function write(string $branchId, array $moves, array $levels): array
    {
        $now = CarbonImmutable::now();
        $rows = [];
        $lineHeld = [];

        // Everything is worked out before anything is written, so a refusal writes no movement.
        foreach ($moves as $i => $move) {
            ['quantity' => $quantity, 'average' => $average] = $levels[$move->variantId];
            // What was there before the line's first move: a line split into moves is refused as a whole.
            $held = $move->line === null ? $quantity : ($lineHeld[$move->line.'|'.$move->variantId] ??= $quantity);
            $signed = $move->type->isInbound() ? $move->quantity : -$move->quantity;
            $after = $quantity + $signed;

            if ($after < 0) {
                throw new StockInsufficient($move->variantId, $held, $move->line ?? $i);
            }

            // Nothing held and no average: there is no cost to come in at.
            if ($move->unitCost === null && $move->type->isInbound() && $quantity === 0 && $average->isZero()) {
                throw new CostRequired($move->variantId, $move->line ?? $i);
            }

            $cost = $move->unitCost === null ? $average : BigDecimal::of($move->unitCost);
            CostExceedsStockValue::check($move, $quantity, $average, $cost, $i);

            // Goods moved at the average leave it unchanged; so does emptying the shelf.
            if ($move->unitCost !== null && $after > 0) {
                $value = $average->multipliedBy($quantity)->plus($cost->multipliedBy($signed));
                $average = $value->isNegative()
                    ? BigDecimal::zero()
                    : $value->dividedBy($after, self::PLACES, RoundingMode::HalfUp);
            }

            $levels[$move->variantId] = ['quantity' => $after, 'average' => $average];
            $rows[] = [
                'branch_id' => $branchId,
                'variant_id' => $move->variantId,
                'type' => $move->type,
                'quantity' => $signed,
                'unit_cost' => (string) $cost->toScale(self::PLACES),
                'quantity_after' => $after,
                'avg_cost_after' => (string) $average->toScale(self::PLACES),
                'source_type' => $move->sourceType,
                'source_id' => $move->sourceId,
                'note' => $move->note,
                'user_id' => Auth::id(),
                'occurred_at' => $now,
            ];
        }

        $this->saveLevels($branchId, $levels, $now);

        return $this->insert($rows);
    }

    /**
     * All of a call's levels in one statement. Every row exists and is locked (lockLevels), so each is an update.
     *
     * @param  array<string, array{quantity: int, average: BigDecimal}>  $levels
     */
    private function saveLevels(string $branchId, array $levels, CarbonImmutable $now): void
    {
        $rows = [];

        foreach ($levels as $variantId => $level) {
            $rows[] = [
                'branch_id' => $branchId,
                'variant_id' => $variantId,
                'quantity' => $level['quantity'],
                'avg_cost' => (string) $level['average']->toScale(self::PLACES),
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($rows, 1000) as $chunk) {
            DB::table('stock_levels')->upsert($chunk, ['branch_id', 'variant_id'], ['quantity', 'avg_cost', 'updated_at']);
        }
    }

    /**
     * Writes all of a call's movements at once: no model events, so what `creating` would fill in is set here.
     *
     * @param  list<array<string, mixed>>  $rows
     * @return list<StockMovement>
     */
    private function insert(array $rows): array
    {
        $movements = array_map(static function (array $row): StockMovement {
            $movement = new StockMovement;

            // In order, so that movements of the same second still sort as they were made.
            return $movement->forceFill(['id' => $movement->newUniqueId(), ...$row, 'created_at' => $row['occurred_at']]);
        }, $rows);

        // Within MySQL's limit of placeholders however long the document.
        foreach (array_chunk($movements, 1000) as $chunk) {
            StockMovement::query()->insert(array_map(static fn (StockMovement $movement): array => $movement->getAttributes(), $chunk));
        }

        foreach ($movements as $movement) {
            $movement->exists = true;
            $movement->wasRecentlyCreated = true;
            $movement->syncOriginal();
        }

        return $movements;
    }
}

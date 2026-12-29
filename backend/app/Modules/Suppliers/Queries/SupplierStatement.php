<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Data\DateRange;
use App\Modules\Suppliers\Data\Statement;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use Brick\Math\BigDecimal;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator as Paginator;
use Illuminate\Support\Facades\DB;

/**
 * A supplier's account, every branch (spec §15.1), by document date then save time (§15.2). The running balance is
 * computed when read, so it differs from `balance_after` (save order) once a document is back-dated: a window sum in SQL
 * over the rows asked for, on top of one SUM of what came before them. A window over the whole range would sort all of
 * it to show one page.
 */
final readonly class SupplierStatement
{
    private const ORDER = 'occurred_on, created_at, id';

    public function __construct(private StatementNumbers $numbers) {}

    public function balances(Supplier $supplier, DateRange $range): Statement
    {
        $opening = $range->from === null ? '0.00' : $this->sum($this->entries($supplier)->where('occurred_on', '<', $range->from));
        // With no end it is the maintained balance, which the ledger adds up to.
        $closing = $range->to === null
            ? $supplier->balance
            : (string) BigDecimal::of($opening)->plus($this->sum($this->within($supplier, $range)));

        return new Statement($opening, $closing);
    }

    /** @return LengthAwarePaginator<int, SupplierLedgerEntry> */
    public function page(Supplier $supplier, DateRange $range, string $opening, int $page, int $perPage): LengthAwarePaginator
    {
        $total = $this->within($supplier, $range)->count();
        $lines = $this->lines($supplier, $range, $opening, ($page - 1) * $perPage, $perPage)->get();

        return new Paginator($lines, $total, $perPage, $page);
    }

    /**
     * `$limit` lines from the `$offset`th on, oldest first, each with its running `balance` and document `number`.
     *
     * @return Builder<SupplierLedgerEntry>
     */
    public function lines(Supplier $supplier, DateRange $range, string $opening, int $offset, int $limit): Builder
    {
        $carried = $opening;

        if ($offset > 0) {
            $earlier = $this->ordered($this->within($supplier, $range))->select('amount')->limit($offset);
            $skipped = (string) DB::query()->fromSub($earlier->toBase(), 'earlier')->sum('amount');
            $carried = (string) BigDecimal::of($opening)->plus($skipped)->toScale(2);
        }

        $slice = $this->ordered($this->within($supplier, $range))->offset($offset)->limit($limit);
        $running = 'cast(? as decimal(16,2)) + sum(amount) over (order by '.self::ORDER.' rows unbounded preceding) as balance';

        return $this->ordered(SupplierLedgerEntry::query()->fromSub($slice->toBase(), 'supplier_ledger'))
            ->with('branch:id,name,code')
            ->select('supplier_ledger.*')
            ->selectRaw($running, [$carried])
            ->afterQuery($this->numbers->attach(...));
    }

    /**
     * @param  Builder<SupplierLedgerEntry>  $entries
     * @return Builder<SupplierLedgerEntry>
     */
    private function ordered(Builder $entries): Builder
    {
        return $entries->orderBy('occurred_on')->orderBy('created_at')->orderBy('id');
    }

    /** @return Builder<SupplierLedgerEntry> */
    private function entries(Supplier $supplier): Builder
    {
        return SupplierLedgerEntry::query()->where('supplier_id', $supplier->id);
    }

    /** @return Builder<SupplierLedgerEntry> */
    private function within(Supplier $supplier, DateRange $range): Builder
    {
        return $this->entries($supplier)
            ->when($range->from, fn (Builder $q, string $from) => $q->where('occurred_on', '>=', $from))
            ->when($range->to, fn (Builder $q, string $to) => $q->where('occurred_on', '<=', $to));
    }

    /** @param  Builder<SupplierLedgerEntry>  $entries */
    private function sum(Builder $entries): string
    {
        return (string) BigDecimal::of((string) $entries->toBase()->sum('amount'))->toScale(2);
    }
}

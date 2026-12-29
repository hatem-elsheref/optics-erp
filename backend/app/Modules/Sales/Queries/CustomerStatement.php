<?php

declare(strict_types=1);

namespace App\Modules\Sales\Queries;

use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Data\CustomerStatementPage;
use App\Modules\Sales\Data\DateRange;
use App\Modules\Sales\Models\CustomerLedgerEntry;
use App\Modules\Sales\Resources\CustomerStatementCsv;
use App\Shared\Http\CsvDownload;
use Brick\Math\BigDecimal;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator as Paginator;
use Illuminate\Support\Facades\DB;

/**
 * A customer's account, every branch, by document date then save time. The running balance is computed when read, so
 * it differs from `balance_after` (save order) once a document is back-dated: a window sum in SQL over the rows asked
 * for, on top of one SUM of what came before them. A window over the whole range would sort all of it to show one page.
 */
final readonly class CustomerStatement
{
    private const ORDER = 'occurred_on, created_at, id';

    public function __construct(private CustomerStatementNumbers $numbers) {}

    /** A page and the balances around it, from one snapshot: they agree even while the account is being written. */
    public function read(Customer $customer, DateRange $range, int $page, int $perPage): CustomerStatementPage
    {
        return $customer->getConnection()->transaction(function () use ($customer, $range, $page, $perPage): CustomerStatementPage {
            // The maintained balance from the same snapshot as the rows (the route read it before the transaction).
            $balance = (string) Customer::query()->whereKey($customer->id)->value('balance');
            [$opening, $closing] = $this->balances($customer, $range, $balance);

            return new CustomerStatementPage($opening, $closing, $this->page($customer, $range, $opening, $page, $perPage));
        });
    }

    /**
     * The rows of the file, oldest first: the brought-forward line when `from` is given, then the lines, at most
     * CsvDownload::MAX_ROWS in all; when more were left out, a last line says the file was cut short. One snapshot.
     *
     * @return list<list<string|null>>
     */
    public function file(Customer $customer, DateRange $range, CustomerStatementCsv $csv): array
    {
        return $customer->getConnection()->transaction(function () use ($customer, $range, $csv): array {
            $opening = $this->opening($customer, $range);
            $room = CsvDownload::MAX_ROWS - ($range->from === null ? 0 : 1);
            $lines = $this->lines($customer, $range, $opening, 0, $room + 1)->get();
            $rows = $lines->take($room)->map(fn (CustomerLedgerEntry $entry): array => $csv->row($entry))->values()->all();

            if ($range->from !== null) {
                array_unshift($rows, $csv->broughtForward($range->from, $opening));
            }

            if ($lines->count() > $room) {
                $rows[] = $csv->cutShort();
            }

            return $rows;
        });
    }

    /** @return array{string, string} owed before `from`, and at the end of `to` (with no end: the maintained balance) */
    private function balances(Customer $customer, DateRange $range, string $balance): array
    {
        $opening = $this->opening($customer, $range);
        $closing = $range->to === null
            ? (string) BigDecimal::of($balance)->toScale(2)
            : (string) BigDecimal::of($opening)->plus($this->sum($this->within($customer, $range)));

        return [$opening, $closing];
    }

    private function opening(Customer $customer, DateRange $range): string
    {
        return $range->from === null ? '0.00' : $this->sum($this->entries($customer)->where('occurred_on', '<', $range->from));
    }

    /** @return LengthAwarePaginator<int, CustomerLedgerEntry> */
    private function page(Customer $customer, DateRange $range, string $opening, int $page, int $perPage): LengthAwarePaginator
    {
        $total = $this->within($customer, $range)->count();
        $lines = $this->lines($customer, $range, $opening, ($page - 1) * $perPage, $perPage)->get();

        return new Paginator($lines, $total, $perPage, $page);
    }

    /**
     * `$limit` lines from the `$offset`th on, oldest first, each with its running `balance` and document `number`.
     *
     * @return Builder<CustomerLedgerEntry>
     */
    private function lines(Customer $customer, DateRange $range, string $opening, int $offset, int $limit): Builder
    {
        $carried = $opening;

        if ($offset > 0) {
            $earlier = $this->ordered($this->within($customer, $range))->select('amount')->limit($offset);
            $skipped = (string) DB::query()->fromSub($earlier->toBase(), 'earlier')->sum('amount');
            $carried = (string) BigDecimal::of($opening)->plus($skipped)->toScale(2);
        }

        $slice = $this->ordered($this->within($customer, $range))->offset($offset)->limit($limit);
        $running = 'cast(? as decimal(16,2)) + sum(amount) over (order by '.self::ORDER.' rows unbounded preceding) as balance';

        return $this->ordered(CustomerLedgerEntry::query()->fromSub($slice->toBase(), 'customer_ledger'))
            ->with('branch:id,name,code')
            ->select('customer_ledger.*')
            ->selectRaw($running, [$carried])
            ->afterQuery($this->numbers->attach(...));
    }

    /**
     * @param  Builder<CustomerLedgerEntry>  $entries
     * @return Builder<CustomerLedgerEntry>
     */
    private function ordered(Builder $entries): Builder
    {
        return $entries->orderBy('occurred_on')->orderBy('created_at')->orderBy('id');
    }

    /** @return Builder<CustomerLedgerEntry> */
    private function entries(Customer $customer): Builder
    {
        return CustomerLedgerEntry::query()->where('customer_id', $customer->id);
    }

    /** @return Builder<CustomerLedgerEntry> */
    private function within(Customer $customer, DateRange $range): Builder
    {
        return $this->entries($customer)
            ->when($range->from, fn (Builder $q, string $from) => $q->where('occurred_on', '>=', $from))
            ->when($range->to, fn (Builder $q, string $to) => $q->where('occurred_on', '<=', $to));
    }

    /** @param  Builder<CustomerLedgerEntry>  $entries */
    private function sum(Builder $entries): string
    {
        return (string) BigDecimal::of((string) $entries->toBase()->sum('amount'))->toScale(2);
    }
}

<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\WithoutTenantTransaction;

/*
 * Timings of the catalog and stock reads on a large shop. Not part of `composer check`; run by hand:
 * `vendor/bin/pest tests/Perf --group=perf`. It prints each read's median of five, then the plan of every query of it
 * that took 20 ms or more. Committed rows (so the optimiser has statistics), in the test tenant, dropped with it.
 */
uses(WithoutTenantTransaction::class);

const PERF_LENS_PRODUCTS = 50;
const PERF_FRAMES = 1950;

/** @param  list<array<string, mixed>>  $rows */
function perfInsert(string $table, array $rows): void
{
    foreach (array_chunk($rows, 2000) as $chunk) {
        DB::table($table)->insert($chunk);
    }
}

/**
 * 50 lens products of 961 powers and 1,950 one-variant frames (50,000 variants); a level for every fifth variant in two
 * branches (20,000), each on one of 200 shelves and the sum of five movements (100,000). A tenth of the levels are
 * empty, a tenth running low.
 *
 * @param  list<string>  $branches
 */
function perfSeed(array $branches): void
{
    $at = now()->toDateTimeString();
    $products = [];
    $variants = [];

    for ($p = 0; $p < PERF_LENS_PRODUCTS + PERF_FRAMES; $p++) {
        $lens = $p < PERF_LENS_PRODUCTS;
        $id = strtolower((string) Str::ulid());
        $name = ($lens ? 'Lens ' : 'Frame ').sprintf('%05d', $p);
        $products[] = [
            'id' => $id, 'code' => sprintf('P-2027-%06d', $p + 1), 'kind' => $lens ? 'spectacle_lens' : 'frame',
            'name' => $name, 'name_search' => mb_strtolower($name), 'price' => '500',
            'reorder_point' => $lens || $p % 2 === 0 ? 2 : null, 'created_at' => $at, 'updated_at' => $at,
        ];

        for ($v = 0, $count = $lens ? 961 : 1; $v < $count; $v++) {
            $n = count($variants) + 1;
            $variants[] = [
                'id' => strtolower((string) Str::ulid()), 'product_id' => $id, 'sku' => sprintf('V-%07d', $n),
                'barcode' => sprintf('2%012d', $n), 'signature' => "s{$v}",
                'sph' => $lens ? (string) ((intdiv($v, 31) - 15) / 4) : null,
                'cyl' => $lens ? (string) (-($v % 31) / 4) : null,
                'created_at' => $at, 'updated_at' => $at,
            ];
        }
    }

    perfInsert('products', $products);
    perfInsert('product_variants', $variants);

    $levels = [];
    $movements = [];

    foreach ($branches as $branch) {
        for ($i = 0; $i < count($variants); $i += 5) {
            $k = intdiv($i, 5);
            $quantity = match ($k % 10) {
                0 => 0,
                1 => 2,
                default => 3 + $k % 20,
            };
            $variant = $variants[$i]['id'];
            $levels[] = [
                'branch_id' => $branch, 'variant_id' => $variant, 'quantity' => $quantity, 'avg_cost' => '100',
                'location' => 'درج '.($k % 200),
            ];
            $after = 0;

            foreach ([$quantity + 4, -1, -1, -1, -1] as $signed) {
                $after += $signed;
                $movements[] = [
                    'id' => strtolower((string) Str::ulid()), 'branch_id' => $branch, 'variant_id' => $variant,
                    'type' => $signed > 0 ? 'opening' : 'damaged', 'quantity' => $signed, 'unit_cost' => '100',
                    'quantity_after' => $after, 'avg_cost_after' => '100', 'source_type' => 'stock_adjustment',
                    'source_id' => str_repeat('1', 26), 'occurred_at' => $at, 'created_at' => $at,
                ];
            }
        }
    }

    perfInsert('stock_levels', $levels);
    perfInsert('stock_movements', $movements);
    DB::select('analyze table products, product_variants, stock_levels, stock_movements');
}

it('times the catalog and stock reads of a large shop', function () {
    $branches = [Branch::factory()->create(['code' => 'A']), Branch::factory()->create(['code' => 'B'])];
    $this->branch = $branches[0];
    perfSeed([$branches[0]->id, $branches[1]->id]);
    $this->actingAs(stockClerk(['products.view', 'costs.view'], $branches), 'sanctum');

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query;
    });

    $reads = [
        'stock page 1 + counts' => '/stock',
        'stock page 2' => '/stock?page=2',
        'stock status=out' => '/stock?status=out',
        'stock status=low' => '/stock?status=low',
        'stock sort=quantity' => '/stock?sort=quantity',
        'stock q=name (100 rows)' => '/stock?q=Frame%2001',
        'stock q=name (most of them)' => '/stock?q=Lens',
        'stock q=name, status=out' => '/stock?q=Frame%2001&status=out',
        'stock q=one letter' => '/stock?q=e',
        'stock q=sku' => '/stock?q=V-0000006',
        'stock q=nothing' => '/stock?q=zzzz',
        'stock q=shelf (50 rows)' => '/stock?q='.urlencode('درج 123'),
        'stock q=shelf (a tenth)' => '/stock?q='.urlencode('درج 1'),
        'dashboard (low_stock_by_branch)' => '/dashboard',
        'products page 1' => '/products',
        'products stock=low' => '/products?stock=low',
    ];
    $out = "\n";

    foreach ($reads as $name => $path) {
        stockGet($path)->assertOk();
        $times = [];

        for ($run = 0; $run < 5; $run++) {
            $queries = [];
            $start = hrtime(true);
            stockGet($path)->assertOk();
            $times[] = (hrtime(true) - $start) / 1e6;
        }

        sort($times);
        $out .= sprintf("%-34s %7.1f ms\n", $name, $times[2]);

        foreach (array_values($queries) as $query) {
            if ($query->time < 20) {
                continue;
            }

            $out .= sprintf("    %.1f ms  %s\n", $query->time, Str::limit($query->sql, 260));

            foreach (DB::select('explain format=traditional '.$query->sql, $query->bindings) as $row) {
                $out .= sprintf(
                    "      %-14s %-6s key=%-40s rows=%-7s %s\n",
                    $row->table,
                    $row->type,
                    $row->key ?? '-',
                    $row->rows,
                    $row->Extra,
                );
            }
        }
    }

    fwrite(STDERR, $out);
})->group('perf');

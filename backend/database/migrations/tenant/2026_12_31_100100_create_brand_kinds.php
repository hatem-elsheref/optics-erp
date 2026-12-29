<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The product kinds as they were when this ran (ProductKind); written here so the backfill never changes. */
    private const KINDS = ['frame', 'sunglasses', 'spectacle_lens', 'contact_lens', 'solution', 'accessory'];

    public function up(): void
    {
        // The product kinds a brand is for: its picker on a frame lists frame brands only. MySQL commits the CREATE at
        // once, so a run that failed in the backfill left the table without its migration row: start again from none.
        Schema::dropIfExists('brand_kinds');
        Schema::create('brand_kinds', function (Blueprint $table): void {
            $table->foreignUlid('brand_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16);
            $table->primary(['brand_id', 'kind']);
            $table->index(['kind', 'brand_id']);
        });

        $this->backfill();
    }

    /**
     * Each brand gets the kinds of the products already using it (archived ones too), so every product's brand still
     * applies; a brand no product uses gets every kind, so nothing disappears from a picker. In batches of brands, each
     * safe to repeat (rows already there are kept, never doubled).
     */
    public function backfill(int $batch = 500): void
    {
        DB::table('brands')->select('id')->orderBy('id')->chunkById($batch, function (Collection $brands): void {
            $ids = $brands->pluck('id')->all();
            DB::table('brand_kinds')->insertOrIgnoreUsing(
                ['brand_id', 'kind'],
                DB::table('products')->select('brand_id', 'kind')->distinct()->whereIn('brand_id', $ids),
            );
            $used = DB::table('products')->whereIn('brand_id', $ids)->distinct()->pluck('brand_id')->all();
            $rows = [];

            foreach (array_diff($ids, $used) as $id) {
                foreach (self::KINDS as $kind) {
                    $rows[] = ['brand_id' => $id, 'kind' => $kind];
                }
            }

            if ($rows !== []) {
                DB::table('brand_kinds')->insertOrIgnore($rows);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('brand_kinds');
    }
};

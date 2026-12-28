/**
 * The two table styles (Settings › Appearance), as class strings shared by `DataTable` and `DataCards`. Classic is the
 * base; the `floating:` variant (`data-table="floating"` on <html>) turns rows into surfaces of their own, and
 * `zebra:` (`data-zebra`, set only with classic) tints every other row. Row height stays `--row-h` (density).
 */
export const look = {
  /** The box: one card (classic), or bare so the rows float on the page. */
  box: 'relative w-full rounded-xl border bg-card [overflow-x:clip] floating:rounded-none floating:border-0 floating:bg-transparent',
  table:
    'w-full border-collapse text-sm floating:-mt-1.5 floating:border-separate floating:border-spacing-x-0 floating:border-spacing-y-1.5',
  /** A quiet muted band (classic) or a light label row on the page's own colour (floating). */
  head: 'z-10 bg-muted [&_th:first-child]:rounded-ss-xl [&_th:last-child]:rounded-se-xl floating:bg-background floating:[&_th]:h-9',
  headRow: 'border-b floating:border-0',
  body: 'transition-opacity duration-150 [&_tr:last-child]:border-0',
  row: [
    'border-b transition-[background-color,translate,filter] duration-150',
    'hover:bg-muted/50 focus-visible:bg-muted/60 data-[state=selected]:bg-primary/8 zebra:even:bg-muted/70 zebra:hover:bg-muted zebra:even:hover:bg-muted zebra:even:data-[state=selected]:bg-primary/8',
    'floating:hover:bg-transparent floating:focus-visible:bg-transparent floating:data-[state=selected]:bg-transparent',
    'floating:hover:-translate-y-px floating:hover:drop-shadow-[0_6px_12px_rgb(var(--shadow-color)/0.22)]',
    'floating:[&>td]:border-y floating:[&>td]:bg-card floating:[&>td]:transition-colors',
    'floating:[&>td:first-child]:rounded-s-xl floating:[&>td:first-child]:border-s',
    'floating:[&>td:last-child]:rounded-e-xl floating:[&>td:last-child]:border-e',
    'floating:hover:[&>td]:border-primary/35 floating:focus-visible:[&>td]:border-primary/35',
    'floating:data-[state=selected]:[&>td]:border-primary floating:data-[state=selected]:[&>td]:bg-primary/6',
  ].join(' '),
  /** The pager: a strip inside the card (classic) or a bar of its own under the rows (floating). */
  footer: 'rounded-b-xl border-t px-3 py-2 sm:px-4 floating:mt-1 floating:rounded-xl floating:border floating:bg-card',
  /** Phone cards: one divided card (classic), or a card per row (floating). */
  cards:
    'relative rounded-xl border bg-card floating:flex floating:flex-col floating:gap-2 floating:rounded-none floating:border-0 floating:bg-transparent',
  cardList: 'flex flex-col divide-y floating:gap-2 floating:divide-y-0',
  card: 'first:rounded-t-xl last:rounded-b-xl zebra:even:bg-muted/50 floating:rounded-xl floating:border floating:bg-card data-[state=selected]:floating:border-primary',
} as const

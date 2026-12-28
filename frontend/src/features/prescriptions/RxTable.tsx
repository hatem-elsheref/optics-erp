import { useTranslation } from 'react-i18next'

import { EmptyValue } from '@/components/ui/empty-value'
import { cn } from '@/lib/utils'

import type { Line } from './api'
import { displayValue, transpose, type OpticalField } from './optical'
import { EYES, type Kind } from './schema'

type Column = Exclude<keyof Line, 'id' | 'eye' | 'kind'>

const CORE: Record<Kind, Column[]> = {
  spectacle: ['sph', 'cyl', 'axis', 'add'],
  contact: ['bc', 'dia', 'sph', 'cyl', 'axis'],
}
const EXTRA: Record<Kind, Column[]> = {
  spectacle: ['prism', 'prism_base', 'va', 'pd', 'height'],
  contact: ['add', 'brand'],
}

/** The core columns of a kind, then any other value one of its lines has. */
function columnsOf(kind: Kind, lines: Line[]): Column[] {
  return [...CORE[kind], ...EXTRA[kind].filter((column) => lines.some((line) => line[column] !== null))]
}

function Cell({ column, value }: { column: Column; value: string | number | null }) {
  const { t } = useTranslation()
  if (value === null) return <EmptyValue />
  if (column === 'prism_base') return <>{t(`prescriptions.bases.${value as 'in'}`)}</>
  if (column === 'va' || column === 'brand') return <bdi>{value}</bdi>
  return <>{displayValue(column as OpticalField, String(value))}</>
}

type Props = {
  kind: Kind
  lines: Line[]
  /** Shown in the other cylinder sign (display only). */
  transposed?: boolean
  className?: string
}

/** One kind's two eyes as a small left-to-right table: a row per eye, a column per value; a value not given is an empty cell. */
export function RxTable({ kind, lines, transposed, className }: Props) {
  const { t, i18n } = useTranslation()
  const ofKind = lines.filter((line) => line.kind === kind)
  const columns = columnsOf(kind, ofKind)
  return (
    // Left to right in every language, as paper prescriptions and labs write them; the caption reads with the page.
    <table dir="ltr" className={cn('w-full text-sm tabular-nums', className)}>
      <caption dir={i18n.dir()} className="pb-1.5 text-start text-xs font-medium text-muted-foreground">
        {t(`prescriptions.kinds.${kind}`)}
      </caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="px-2 py-1 text-start font-medium">
            <span className="sr-only">{t('prescriptions.print.eye')}</span>
          </th>
          {columns.map((column) => (
            <th key={column} scope="col" className="px-1 py-1 text-end font-medium last:pe-2">
              {t(`prescriptions.values.${column}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {EYES.map((eye) => {
          const found = ofKind.find((line) => line.eye === eye)
          const line = found && transposed ? transpose(found) : found
          return (
            <tr key={eye}>
              <th scope="row" dir={i18n.dir()} className="px-2 py-1.5 text-start font-medium whitespace-nowrap">
                {t(`prescriptions.eyesShort.${eye}`)}
              </th>
              {columns.map((column) => (
                <td key={column} className="px-1 py-1.5 text-end last:pe-2">
                  <Cell column={column} value={line ? line[column] : null} />
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

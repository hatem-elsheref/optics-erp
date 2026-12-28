import { useTranslation } from 'react-i18next'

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
  if (value === null) return <span className="text-muted-foreground">—</span>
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

/** One kind's two eyes as a small table: a row per eye, a column per value; a value not given is an em dash. */
export function RxTable({ kind, lines, transposed, className }: Props) {
  const { t } = useTranslation()
  const ofKind = lines.filter((line) => line.kind === kind)
  const columns = columnsOf(kind, ofKind)
  return (
    <table className={cn('w-full text-sm tabular-nums', className)}>
      <caption className="pb-1.5 text-start text-xs font-medium text-muted-foreground">
        {t(`prescriptions.kinds.${kind}`)}
      </caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" className="py-1 pe-2 text-start font-medium">
            <span className="sr-only">{t('prescriptions.print.eye')}</span>
          </th>
          {columns.map((column) => (
            <th key={column} scope="col" className="px-1 py-1 text-end font-medium">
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
              <th scope="row" className="py-1.5 pe-2 text-start font-medium whitespace-nowrap">
                {t(`prescriptions.eyesShort.${eye}`)}
              </th>
              {columns.map((column) => (
                <td key={column} dir="ltr" className="px-1 py-1.5 text-end">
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

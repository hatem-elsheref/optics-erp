import type { Line } from './api'
import { EyeGrid } from './LinesGrid'

/** Contact lenses: BC DIA SPH CYL AXIS and the brand, OD then OS. */
export function ContactLinesGrid({ baseline }: { baseline: Line[] | null }) {
  return <EyeGrid kind="contact" columns={['bc', 'dia', 'sph', 'cyl', 'axis', 'brand']} baseline={baseline} />
}

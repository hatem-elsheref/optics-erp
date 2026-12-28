import { useTranslation } from 'react-i18next'

import type { Line } from './api'
import { EyeGrid } from './LinesGrid'

/** Contact lenses: the power (SPH CYL AXIS, ADD for multifocal lenses), then the lens fit (BC DIA) and the brand. */
export function ContactLinesGrid({ baseline }: { baseline: Line[] | null }) {
  const { t } = useTranslation()
  return (
    <EyeGrid
      kind="contact"
      groups={[
        { title: t('prescriptions.form.groupPower'), columns: ['sph', 'cyl', 'axis', 'add'] },
        { title: t('prescriptions.form.groupLensFit'), columns: ['bc', 'dia', 'brand'] },
      ]}
      baseline={baseline}
    />
  )
}

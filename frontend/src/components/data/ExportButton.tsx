import { DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { apiDownload } from '@/api/http'
import { Button } from '@/components/ui/button'
import { saveFile } from '@/lib/saveFile'

type Props = {
  /** The export endpoint (`/api/users/export`). */
  path: string
  /** The list's filters, as the list request sends them. */
  params: Record<string, string | undefined>
  /** Used when the server names no file. */
  fallbackName: string
}

/** Downloads what the list shows (with its filters) as CSV. Busy keeps the focus and asks once. */
export function ExportButton({ path, params, fallbackName }: Props) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)

  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]))
      const text = query.toString()
      const { blob, filename } = await apiDownload(`${path}${text ? `?${text}` : ''}`, { fallbackName })
      saveFile(blob, filename)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button variant="outline" loading={busy} aria-disabled={busy || undefined} onClick={() => void run()}>
      {!busy && <DownloadIcon aria-hidden />}
      {t('list.export')}
    </Button>
  )
}

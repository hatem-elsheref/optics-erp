import { FileIcon, ImageUpIcon, XIcon } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import i18n from '@/i18n'
import { cn } from '@/lib/utils'

import type { PendingAttachment } from './api'
import { useUploadPending } from './hooks'

/** The server's limits (backend `AttachmentFiles`, `MAX_PER_PRESCRIPTION`), checked here first. */
const MAX_BYTES = 8 * 1024 * 1024
const MAX_FILES = 5
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
const ACCEPT = [...TYPES, '.heic', '.heif'].join(',')

function uploadFailure(error: Error, file: File): string {
  const tooBig = error instanceof ApiError && error.errors.file?.some((entry) => entry.code === 'max')
  if (tooBig) return i18n.t('customers.attachments.tooLarge', { name: file.name })
  return i18n.t('customers.attachments.failed', { name: file.name, reason: errorMessage(error) })
}

type Props = {
  customerId: string
  branchId: string | null
  photos: PendingAttachment[]
  onChange: (update: (photos: PendingAttachment[]) => PendingAttachment[]) => void
}

/**
 * Photos of the paper prescription, uploaded as soon as they are dropped (pending) and linked when the prescription is
 * saved. Taking one off here only leaves it unlinked; the server sweeps unlinked uploads after a day.
 */
export function PhotoDrop({ customerId, branchId, photos, onChange }: Props) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [sending, setSending] = useState<string[]>([])
  const upload = useUploadPending((error, file) => toast.error(uploadFailure(error, file)))

  const send = (files: FileList | null) => {
    if (!files || branchId === null) return
    let room = MAX_FILES - photos.length - sending.length
    for (const file of files) {
      if (room <= 0) {
        toast.error(t('errors.too_many_attachments', { max: MAX_FILES }))
        break
      }
      if (file.size > MAX_BYTES) toast.error(t('customers.attachments.tooLarge', { name: file.name }))
      else if (!TYPES.includes(file.type) && !/\.hei[cf]$/i.test(file.name))
        toast.error(t('customers.attachments.wrongType', { name: file.name }))
      else {
        room -= 1
        setSending((names) => [...names, file.name])
        upload.mutate(
          { customerId, file, branchId },
          {
            onSuccess: ({ data }) => onChange((list) => [...list, data]),
            onSettled: () =>
              setSending((names) => {
                const at = names.indexOf(file.name)
                return at < 0 ? names : [...names.slice(0, at), ...names.slice(at + 1)]
              }),
          },
        )
      }
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    send(event.dataTransfer.files)
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn(
          'flex flex-wrap items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground transition-colors',
          over && 'border-primary bg-primary/6 text-foreground',
        )}
      >
        <ImageUpIcon aria-hidden className="size-5" />
        <span>{t('prescriptions.form.dropHere')}</span>
        <input
          ref={input}
          id="rx-photos"
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={t('prescriptions.form.choosePhotos')}
          onChange={(event) => {
            send(event.target.files)
            event.target.value = ''
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          {t('prescriptions.form.choosePhotos')}
        </Button>
      </div>
      {(photos.length > 0 || sending.length > 0) && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {photos.map((photo) => (
            <li key={photo.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <FileIcon aria-hidden className="size-4 text-muted-foreground" />
              <bdi className="min-w-0 flex-1 truncate">{photo.original_name}</bdi>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('prescriptions.form.removePhoto', { name: photo.original_name })}
                onClick={() => onChange((list) => list.filter((item) => item.id !== photo.id))}
              >
                <XIcon aria-hidden />
              </Button>
            </li>
          ))}
          {sending.map((name, i) => (
            <li key={`${name}-${i}`} className="px-3 py-2 text-sm text-muted-foreground" aria-live="polite">
              {t('prescriptions.form.uploading', { name })}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

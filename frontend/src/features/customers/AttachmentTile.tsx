import { FileTextIcon, ImageIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import i18n from '@/i18n'

import { attachmentUrl, type Attachment } from './api'
import { fileSize } from './format'

const isImage = (attachment: Attachment) => attachment.mime.startsWith('image/')

/**
 * A thumbnail from a signed link asked for when the tile appears. The link lives only in this tile's state and dies
 * with it (5 minutes on the server); it is never put in the query cache.
 */
function Thumbnail({ attachment }: { attachment: Attachment }) {
  const [src, setSrc] = useState<string | null>(null)
  const image = isImage(attachment)

  useEffect(() => {
    if (!image) return
    const controller = new AbortController()
    attachmentUrl(attachment.id, controller.signal).then(
      ({ data }) => setSrc(data.url),
      () => setSrc(null),
    )
    return () => controller.abort()
  }, [attachment.id, image])

  const Icon = image ? ImageIcon : FileTextIcon
  return (
    <span className="grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-t-xl bg-muted text-muted-foreground">
      {src ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          referrerPolicy="no-referrer"
          // Expired or unreadable: the file's icon instead of a broken picture.
          onError={() => setSrc(null)}
        />
      ) : (
        <Icon aria-hidden className="size-8" strokeWidth={1.5} />
      )}
    </span>
  )
}

/**
 * Opens the file in a new tab with a link asked for now. The tab is opened at once (inside the click, so it is not
 * blocked) and sent to the link when it arrives.
 */
async function openFile(attachment: Attachment) {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  try {
    const { data } = await attachmentUrl(attachment.id)
    if (tab) tab.location.href = data.url
    else window.open(data.url, '_blank', 'noopener')
  } catch {
    tab?.close()
    toast.error(i18n.t('customers.attachments.openFailed'))
  }
}

type Props = { attachment: Attachment; onRemove?: (opener: HTMLElement) => void }

export function AttachmentTile({ attachment, onRemove }: Props) {
  const { t } = useTranslation()
  return (
    <li className="flex flex-col rounded-xl border bg-card">
      <button
        type="button"
        onClick={() => void openFile(attachment)}
        aria-label={t('customers.attachments.open', { name: attachment.original_name })}
        className="rounded-t-xl"
      >
        <Thumbnail attachment={attachment} />
      </button>
      <div className="flex items-start gap-2 p-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-sm font-medium" title={attachment.original_name}>
            <bdi>{attachment.original_name}</bdi>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {t('customers.attachments.by', { name: attachment.uploaded_by.name, size: fileSize(attachment.size) })}
          </p>
          {attachment.prescription_id && (
            <Badge tone="outline" className="self-start">
              {t('customers.attachments.prescriptionPhoto')}
            </Badge>
          )}
        </div>
        {onRemove && (
          <Button
            variant="destructive-ghost"
            size="icon-sm"
            aria-label={t('customers.attachments.remove', { name: attachment.original_name })}
            onClick={(event) => onRemove(event.currentTarget)}
          >
            <Trash2Icon aria-hidden />
          </Button>
        )}
      </div>
    </li>
  )
}

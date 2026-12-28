import { FolderOpenIcon, UploadIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { TableFooter } from '@/components/data/TableChrome'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import i18n from '@/i18n'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Attachment, Customer } from './api'
import { AttachmentTile } from './AttachmentTile'
import { ConfirmDialog } from './ConfirmDialog'
import { useAttachments, useRemoveAttachment, useUploadAttachment } from './pageHooks'
import { useDeferredRemoval } from './useDeferredRemoval'

/** The server's limits (backend `AttachmentFiles`), checked here first so a wrong file is named at once. */
export const MAX_BYTES = 8 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
const ACCEPT = [...TYPES, '.heic', '.heif'].join(',')

const isHeic = (file: File) => /\.hei[cf]$/i.test(file.name)

/** Why the server refused a file, in words that name it. Too big reads better than the rule's kilobytes. */
function uploadFailure(error: Error, file: File): string {
  const tooBig = error instanceof ApiError && error.errors.file?.some((entry) => entry.code === 'max')
  if (tooBig) return i18n.t('customers.attachments.tooLarge', { name: file.name })
  return i18n.t('customers.attachments.failed', { name: file.name, reason: errorMessage(error) })
}

type Removing = { attachment: Attachment; opener: HTMLElement }

/** The customer's documents and prescription photos: open, upload, remove with Undo. */
export function AttachmentsPanel({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  // Read once: uploads and removals go to the branch the page was opened in.
  const branchId = useActiveBranch()
  const [page, setPage] = useState(1)
  const [removing, setRemoving] = useState<Removing | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useAttachments(customer.id, page)
  const upload = useUploadAttachment((error, file) => toast.error(uploadFailure(error, file)))
  const removal = useRemoveAttachment()
  const { hidden, remove } = useDeferredRemoval(
    (id, putBack) => branchId !== null && removal.mutate({ id, branchId }, { onError: putBack }),
  )
  const canWrite = can('prescriptions.create')
  const canUpload = canWrite && customer.archived_at === null
  const attachments = list.data?.data.filter((attachment) => !hidden.has(attachment.id))
  const paging = { perPage: 25, setPage, setPerPage: () => {} }

  const send = (files: FileList | null) => {
    if (!files || branchId === null) return
    for (const file of files) {
      if (file.size > MAX_BYTES) toast.error(t('customers.attachments.tooLarge', { name: file.name }))
      else if (!TYPES.includes(file.type) && !isHeic(file))
        toast.error(t('customers.attachments.wrongType', { name: file.name }))
      else
        upload.mutate(
          { customerId: customer.id, file, branchId },
          { onSuccess: () => toast.success(t('customers.attachments.uploaded', { name: file.name })) },
        )
    }
  }

  const uploadButton = canUpload && (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label={t('customers.attachments.upload')}
        onChange={(event) => {
          send(event.target.files)
          event.target.value = ''
        }}
      />
      <Button loading={upload.isPending} onClick={() => input.current?.click()}>
        <UploadIcon aria-hidden />
        {t('customers.attachments.upload')}
      </Button>
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{t('customers.attachments.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('customers.attachments.hint')}</p>
        </div>
        {uploadButton}
      </div>
      {attachments && attachments.length > 0 && (
        <section className="flex flex-col gap-3" aria-label={t('customers.attachments.title')}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {attachments.map((attachment) => (
              <AttachmentTile
                key={attachment.id}
                attachment={attachment}
                onRemove={canWrite ? (opener) => setRemoving({ attachment, opener }) : undefined}
              />
            ))}
          </ul>
          {(list.data?.meta.last_page ?? 1) > 1 && (
            <TableFooter>
              <ListPager list={list} paging={paging} fixedSize />
            </TableFooter>
          )}
        </section>
      )}
      {attachments?.length === 0 && (
        <EmptyState
          icon={FolderOpenIcon}
          title={t('customers.attachments.empty')}
          description={t('customers.attachments.emptyHint')}
        />
      )}
      <ListStatus list={list} paging={paging} columns={3} fixedSize pager={false} />

      {removing && (
        <ConfirmDialog
          title={t('customers.attachments.removeTitle', { name: removing.attachment.original_name })}
          body={t('customers.attachments.removeBody')}
          action={t('customers.attachments.remove', { name: removing.attachment.original_name })}
          returnFocus={removing.opener}
          onClose={() => setRemoving(null)}
          onConfirm={() => remove({ id: removing.attachment.id, name: removing.attachment.original_name })}
        />
      )}
    </div>
  )
}

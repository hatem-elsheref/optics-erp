import { Controller, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { BranchIcon } from '@/components/layout/BranchSwitcher'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'

import { useDestinations } from './transferHooks'
import type { TransferValues } from './transferSchema'

/** Where the goods go: the other active branches of the shop, warehouses marked. Waits, and offers a retry on failure. */
export function TransferDestinationField({ branchId }: { branchId: string }) {
  const { t } = useTranslation()
  const form = useFormContext<TransferValues>()
  const destinations = useDestinations(branchId)
  const list = destinations.data
  const options = (list ?? []).map((branch) => ({
    value: branch.id,
    label: branch.name,
    hint: branch.kind === 'warehouse' ? t('transfers.form.warehouse') : undefined,
    picture: <BranchIcon kind={branch.kind} className="size-4 text-muted-foreground" />,
  }))
  const placeholder = destinations.isPending
    ? t('transfers.form.loadingDestinations')
    : list?.length === 0
      ? t('transfers.form.noDestinations')
      : t('placeholders.transferTo')
  const failed = destinations.isError && !list

  return (
    <Controller
      control={form.control}
      name="to_branch_id"
      render={({ field }) => (
        <Field
          label={t('transfers.form.to')}
          required
          error={failed ? t('transfers.form.destinationsFailed') : form.formState.errors.to_branch_id?.message}
        >
          {(control) => (
            <div className="flex flex-col gap-2">
              <Select
                {...control}
                value={field.value}
                onChange={field.onChange}
                options={options}
                placeholder={placeholder}
                disabled={!list || list.length === 0}
              />
              {failed && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() => void destinations.refetch()}
                >
                  {t('common.retry')}
                </Button>
              )}
            </div>
          )}
        </Field>
      )}
    />
  )
}

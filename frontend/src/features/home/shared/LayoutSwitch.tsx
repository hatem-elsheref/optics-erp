import { CheckIcon, LayoutTemplateIcon } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { HomeLayoutThumb } from '@/components/HomeLayoutThumb'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Hint } from '@/components/ui/tooltip'
import { HOME_LAYOUTS, setAppearance, useAppearance, type HomeLayout } from '@/lib/appearance'

/** Home's quick switch: the same five layouts as Settings > Appearance, chosen in place. */
export function LayoutSwitch() {
  const { t } = useTranslation()
  const { homeLayout } = useAppearance()
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label={t('homeLayout.switch')}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="icon" aria-label={t('homeLayout.switch')}>
            <LayoutTemplateIcon aria-hidden />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent className="w-76 p-2">
        <p className="px-2 pt-1 pb-2 text-sm font-bold">{t('homeLayout.title')}</p>
        <RadioGroup.Root
          aria-label={t('homeLayout.title')}
          value={homeLayout}
          onValueChange={(next) => {
            setAppearance({ homeLayout: next as HomeLayout })
            setOpen(false)
          }}
          className="flex flex-col gap-0.5"
        >
          {HOME_LAYOUTS.map((layout) => (
            <RadioGroup.Item
              key={layout}
              value={layout}
              aria-label={t(`homeLayout.${layout}`)}
              className="group flex items-center gap-3 rounded-lg px-2 py-1.5 text-start transition-colors outline-none hover:bg-muted data-[state=checked]:bg-primary/8"
            >
              <HomeLayoutThumb layout={layout} className="h-10 w-14 shrink-0 p-1" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-medium">{t(`homeLayout.${layout}`)}</span>
                <span className="block truncate text-xs text-muted-foreground">{t(`homeLayout.${layout}Hint`)}</span>
              </span>
              <CheckIcon aria-hidden className="hidden size-4 text-primary group-data-[state=checked]:block" />
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
        <Link
          to="/settings/appearance"
          onClick={() => setOpen(false)}
          className="mt-1 block rounded-lg border-t px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground outline-none hover:text-foreground"
        >
          {t('homeLayout.more')}
        </Link>
      </PopoverContent>
    </Popover>
  )
}

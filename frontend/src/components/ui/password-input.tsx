import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useState, type ComponentProps, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** A password field with a show/hide button and a Caps Lock warning. Not marked dir="ltr": the eye sits on the end side and the padding must follow it. */
export function PasswordInput({
  className,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...props
}: Omit<ComponentProps<typeof Input>, 'type'>) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const track = (event: KeyboardEvent<HTMLInputElement>) => setCaps(event.getModifierState?.('CapsLock') ?? false)

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <Input
          {...props}
          type={shown ? 'text' : 'password'}
          className={cn('pe-11', className)}
          onKeyDown={(event) => (track(event), onKeyDown?.(event))}
          onKeyUp={(event) => (track(event), onKeyUp?.(event))}
          onBlur={(event) => (setCaps(false), onBlur?.(event))}
        />
        <button
          type="button"
          onClick={() => setShown((value) => !value)}
          aria-label={shown ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-pressed={shown}
          className="absolute inset-y-1 end-1 grid w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {shown ? <EyeOffIcon aria-hidden className="size-4" /> : <EyeIcon aria-hidden className="size-4" />}
        </button>
      </div>
      {caps && <p className="text-xs font-medium text-warning">{t('auth.capsLock')}</p>}
    </div>
  )
}

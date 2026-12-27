import { GlassesIcon, HistoryIcon, ShieldCheckIcon, StoreIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** What the product does today (PRODUCT.md, Phase 0). No figures, customers or quotes: none exist. */
const CAPABILITIES = [
  { icon: StoreIcon, text: 'auth.capBranches' },
  { icon: ShieldCheckIcon, text: 'auth.capRoles' },
  { icon: HistoryIcon, text: 'auth.capAudit' },
] as const

/**
 * The brand side of the sign-in page (wide screens). Restraint is the point: one tonal surface in the deep theme
 * colour with a soft light, the mark and the name, a statement, and three true lines divided by hairlines.
 */
export function LoginBrand() {
  const { t } = useTranslation()
  return (
    <aside className="login-brand relative hidden flex-col justify-between p-12 text-white lg:flex xl:p-16">
      <div className="flex items-center gap-3">
        <MarkOnBrand />
        <span className="text-lg font-extrabold tracking-tight">{t('app.name')}</span>
      </div>

      <div className="login-in max-w-[30rem]">
        <p className="text-sm font-medium text-white/70">{t('auth.brandKicker')}</p>
        <p className="mt-4 text-[2.125rem] leading-[1.25] font-extrabold tracking-tight text-balance">
          {t('auth.brandTitle')}
        </p>
        <p className="mt-4 text-base leading-relaxed text-white/75">{t('auth.brandLead')}</p>

        <ul className="mt-10 border-t border-white/12">
          {CAPABILITIES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-4 border-b border-white/12 py-4 text-sm text-white/88">
              <Icon aria-hidden className="size-[18px] shrink-0 text-white/70" strokeWidth={1.75} />
              {t(text)}
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-white/55">{t('common.appName')}</p>
    </aside>
  )
}

/** The phone's version: a band at the top with the mark, the name and the kicker. */
export function LoginBand({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="login-brand text-white lg:hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-10">
        <div className="flex items-center gap-3 pt-1">
          <MarkOnBrand />
          <div className="leading-tight">
            <p className="text-lg font-extrabold tracking-tight">{t('app.name')}</p>
            <p className="mt-0.5 text-xs text-white/70">{t('auth.brandKicker')}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

/** The mark in white on the brand colour. */
function MarkOnBrand() {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-[var(--brand-deep)] shadow-[0_1px_2px_rgb(0_0_0/0.2)]"
    >
      <GlassesIcon className="size-[58%]" strokeWidth={2.25} />
    </span>
  )
}

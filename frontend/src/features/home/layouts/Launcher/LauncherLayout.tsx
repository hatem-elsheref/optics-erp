import { Trans, useTranslation } from 'react-i18next'

import { Avatar } from '@/components/layout/Avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/session'

import type { Dashboard } from '../../api'
import { dayPart, firstName } from '../../greeting'
import { LayoutSwitch } from '../../shared/LayoutSwitch'
import { EventTicker } from './EventTicker'
import { LauncherPanel } from './LauncherPanel'

function Top() {
  const { t } = useTranslation()
  const { me, activeBranch } = useAuth()
  return (
    <div className="flex items-center gap-3">
      <p className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <Avatar name={me.name} className="size-7" />
        <span>{t(`home.launcher.hello.${dayPart()}`, { name: firstName(me.name) })}</span>
        <span aria-hidden>·</span>
        <bdi>{me.tenant.name}</bdi>
        {activeBranch && (
          <>
            <span aria-hidden>·</span>
            <bdi>{activeBranch.name}</bdi>
          </>
        )}
      </p>
      <LayoutSwitch />
    </div>
  )
}

function TrialLeft({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const trial = data.attention.find((item) => item.code === 'trial_ending')
  if (!trial) return null
  const count = trial.params.days ?? 0
  return (
    <Trans
      t={t}
      i18nKey="home.launcher.trialLeft"
      count={count}
      values={{ count }}
      components={{ b: <b className="font-bold text-primary" /> }}
    />
  )
}

const column = 'mx-auto flex w-full max-w-3xl flex-col gap-7 pt-2 sm:pt-6'

/** "What do you want to do?": a big question and the panel that answers it, the day ticking along below. */
export function LauncherLayout({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col gap-8">
      <div className={column}>
        <Top />
        <h1 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">{t('home.launcher.title')}</h1>
        <LauncherPanel data={data} footer={<TrialLeft data={data} />} />
      </div>
      {data.today && (
        <div className="mt-auto">
          <EventTicker today={data.today} />
        </div>
      )}
    </div>
  )
}

export function LauncherSkeleton() {
  return (
    <div className={column}>
      <Top />
      <Skeleton className="mx-auto h-10 w-72" />
      <div aria-hidden className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
        <Skeleton className="h-10 w-full" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-3 py-2">
            <Skeleton className="size-9 rounded-xl" />
            <Skeleton className="h-3.5" width={`${55 - row * 8}%`} />
          </div>
        ))}
      </div>
    </div>
  )
}

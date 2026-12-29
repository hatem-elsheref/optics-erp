import { motion } from 'motion/react'
import { Suspense, type ComponentType } from 'react'

import { lazyNamed } from '@/lib/lazyNamed'
import { Loader } from '@/components/Loader'

import { useAppearance, type HomeLayout } from '@/lib/appearance'
import { appear } from '@/lib/motion'

import type { Dashboard } from './api'
import { useDashboard } from './hooks'
import { HomeError } from './shared/HomeError'

// Only the layout this device chose is downloaded, its skeleton with it.
const branches = () => import('./layouts/Branches/BranchesLayout')
const brief = () => import('./layouts/Brief/BriefLayout')
const classic = () => import('./layouts/Classic/ClassicLayout')
const launcher = () => import('./layouts/Launcher/LauncherLayout')
const timeline = () => import('./layouts/Timeline/TimelineLayout')
// One component for both, so its header (and the add-staff link in it) is not replaced when the data comes.
const ClassicLayout = lazyNamed(classic, 'ClassicLayout')

const LAYOUTS: Record<HomeLayout, { View: ComponentType<{ data: Dashboard }>; Skeleton: ComponentType }> = {
  brief: { View: lazyNamed(brief, 'BriefLayout'), Skeleton: lazyNamed(brief, 'BriefSkeleton') },
  timeline: { View: lazyNamed(timeline, 'TimelineLayout'), Skeleton: lazyNamed(timeline, 'TimelineSkeleton') },
  launcher: { View: lazyNamed(launcher, 'LauncherLayout'), Skeleton: lazyNamed(launcher, 'LauncherSkeleton') },
  branches: { View: lazyNamed(branches, 'BranchesLayout'), Skeleton: lazyNamed(branches, 'BranchesSkeleton') },
  classic: { View: ClassicLayout, Skeleton: ClassicLayout },
}

/**
 * Home, in the layout this device chose (Settings > Appearance, or the switch in each layout's header): a written
 * brief, the day on a time axis, a launcher, the branches as storefronts, or the classic dashboard. One request
 * feeds them all; each degrades by itself when a block is missing for the viewer.
 */
export function HomePage() {
  const { homeLayout } = useAppearance()
  const dashboard = useDashboard()
  const { View, Skeleton } = LAYOUTS[homeLayout]

  if (dashboard.isError && !dashboard.data) return <HomeError dashboard={dashboard} />
  return (
    <motion.div key={homeLayout} {...appear}>
      {/* A layout that fails, to load or to draw, is the screen's: `ScreenBoundary` says so. */}
      <Suspense fallback={<Loader size="sm" />}>
        {dashboard.data ? <View data={dashboard.data} /> : <Skeleton />}
      </Suspense>
    </motion.div>
  )
}

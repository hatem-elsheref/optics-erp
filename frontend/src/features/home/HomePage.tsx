import { motion } from 'motion/react'
import type { ComponentType } from 'react'

import { useAppearance, type HomeLayout } from '@/lib/appearance'
import { appear } from '@/lib/motion'

import type { Dashboard } from './api'
import { useDashboard } from './hooks'
import { BranchesLayout, BranchesSkeleton } from './layouts/Branches/BranchesLayout'
import { BriefLayout, BriefSkeleton } from './layouts/Brief/BriefLayout'
import { ClassicLayout } from './layouts/Classic/ClassicLayout'
import { LauncherLayout, LauncherSkeleton } from './layouts/Launcher/LauncherLayout'
import { TimelineLayout, TimelineSkeleton } from './layouts/Timeline/TimelineLayout'
import { HomeError } from './shared/HomeError'

const LAYOUTS: Record<HomeLayout, { View: ComponentType<{ data: Dashboard }>; Skeleton: ComponentType }> = {
  brief: { View: BriefLayout, Skeleton: BriefSkeleton },
  timeline: { View: TimelineLayout, Skeleton: TimelineSkeleton },
  launcher: { View: LauncherLayout, Skeleton: LauncherSkeleton },
  branches: { View: BranchesLayout, Skeleton: BranchesSkeleton },
  // One component for both, so its header (and the add-staff link in it) is not replaced when the data comes.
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
      {dashboard.data ? <View data={dashboard.data} /> : <Skeleton />}
    </motion.div>
  )
}

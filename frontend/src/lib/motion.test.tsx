import { render } from '@testing-library/react'
import { MotionConfigContext } from 'motion/react'
import { use } from 'react'
import { describe, expect, it } from 'vitest'

import { createQueryClient } from '@/api/queryClient'
import { Providers } from '@/Providers'

import { DURATION, pageEnter, rowEnter, STAGGERED_ROWS } from './motion'

function Read() {
  return <output>{use(MotionConfigContext).reducedMotion}</output>
}

describe('motion', () => {
  it('follows the system "reduce motion" setting everywhere', () => {
    const view = render(
      <Providers client={createQueryClient()}>
        <Read />
      </Providers>,
    )
    expect(view.getByRole('status').textContent).toBe('user')
  })

  it('stays short, and comes in from the reading side', () => {
    expect(Math.max(...Object.values(DURATION))).toBeLessThanOrEqual(0.25)
    expect(pageEnter(true).initial).toMatchObject({ x: -8 })
    expect(pageEnter(false).initial).toMatchObject({ x: 8 })
  })

  it('animates only the first rows of a list', () => {
    expect(rowEnter(0).initial).toMatchObject({ opacity: 0 })
    expect(rowEnter(STAGGERED_ROWS).initial).toBe(false)
  })
})

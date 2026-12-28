import { beforeAll, describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import en from '@/i18n/en.json'

import { roleLabel } from './roles'

const t = i18n.getFixedT('en')

beforeAll(() => i18n.loadLanguages('en'))

describe('roleLabel', () => {
  it('translates a starter role still under its seeded name', () => {
    expect(roleLabel({ slug: 'owner', name: 'المدير' }, t)).toBe(en.roles.defaults.owner)
    expect(roleLabel({ slug: 'optometrist', name: 'أخصائي بصريات' }, t)).toBe(en.roles.defaults.optometrist)
    expect(roleLabel({ slug: 'cashier', name: 'كاشير' }, t)).toBe(en.roles.defaults.cashier)
    expect(roleLabel({ slug: 'storekeeper', name: 'أمين مخزن' }, t)).toBe(en.roles.defaults.storekeeper)
    expect(roleLabel({ slug: 'lab_technician', name: 'فني معمل' }, t)).toBe(en.roles.defaults.lab_technician)
  })

  it('shows a renamed starter role, a role of the shop and a role without a slug as stored', () => {
    expect(roleLabel({ slug: 'cashier', name: 'خزينة' }, t)).toBe('خزينة')
    expect(roleLabel({ slug: 'receptionist', name: 'استقبال' }, t)).toBe('استقبال')
    expect(roleLabel({ name: 'كاشير' }, t)).toBe('كاشير')
  })

  it('keeps the seeded name in Arabic', () => {
    expect(roleLabel({ slug: 'owner', name: 'المدير' }, i18n.getFixedT('ar'))).toBe('المدير')
  })
})

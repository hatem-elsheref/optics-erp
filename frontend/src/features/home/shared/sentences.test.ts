import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '@/i18n'
import { bareDashboard, emptyDashboard, fullDashboard, NOW } from '@/test/dashboard'

import { factsOf } from './facts'
import {
  happenedLines,
  headlinePhrases,
  leadPhrases,
  namesOf,
  needLines,
  timelineClauses,
  type Context,
  type Phrase,
} from './sentences'

const all = () => true
const context = (can: Context['can'] = all): Context => ({ t: i18n.t, language: i18n.language, can })
/** A phrase as a reader sees it: the template filled in, its marks gone. */
const read = (phrase: Phrase) => String(i18n.t(phrase.key as never, phrase.values)).replace(/<\/?[a-z]+>/g, '')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('plurals', () => {
  it.each([
    [0, 'لم تحدث محاولات دخول فاشلة'],
    [1, 'حدثت محاولة دخول فاشلة'],
    [2, 'حدثت محاولتا دخول فاشلتان'],
    [3, 'حدثت 3 محاولات دخول فاشلة'],
    [11, 'حدثت 11 محاولة دخول فاشلة'],
    [100, 'حدثت 100 محاولة دخول فاشلة'],
  ])('words %i failed sign-ins in Arabic', (count, start) => {
    expect(read({ key: 'home.say.failed', values: { count } })).toMatch(new RegExp(`^${start}`))
  })

  it.each([
    [0, '، ولا شيء ينتظرك.'],
    [1, '، وأمر واحد ينتظرك.'],
    [2, '، وأمران ينتظرانك.'],
    [5, '، و5 أمور تنتظرك.'],
    [12, '، و12 أمرًا ينتظرك.'],
  ])('says how many things wait (%i) in Arabic', (count, text) => {
    expect(read({ key: 'home.brief.waiting', values: { count } })).toBe(text)
  })

  it('has English equivalents', async () => {
    await i18n.changeLanguage('en')
    expect(read({ key: 'home.say.failed', values: { count: 1 } })).toBe(
      'There was one failed sign-in in the last 24 hours.',
    )
    expect(read({ key: 'home.say.failed', values: { count: 4 } })).toBe(
      'There were 4 failed sign-ins in the last 24 hours.',
    )
    expect(read({ key: 'home.brief.waiting', values: { count: 0 } })).toBe(', and nothing is waiting for you.')
    expect(read({ key: 'home.brief.lead', values: { count: 20, time: '9:02 AM' } })).toBe(
      'Since 9:02 AM, 20 events have been recorded in the shop.',
    )
  })

  it('joins names in each language, with how many more', async () => {
    expect(namesOf(['منى', 'أحمد', 'كريم'], 3, context(), 3)).toBe('منى وأحمد وكريم')
    expect(namesOf(['منى', 'أحمد', 'كريم'], 5, context(), 2)).toBe('منى وأحمد و3 آخرين')
    await i18n.changeLanguage('en')
    expect(namesOf(['Mona', 'Ahmed'], 3, context(), 2)).toBe('Mona, Ahmed, and one other')
  })
})

describe('the brief', () => {
  it('writes what needs the person from the data, with names and the run of failed attempts', () => {
    const lines = needLines(factsOf(fullDashboard()), context())
    expect(lines.map((line) => line.id)).toEqual(['failed', 'requests', 'unassigned', 'trial'])
    const [failed, requests, unassigned] = lines
    expect(failed!.phrases.map(read).join(' ')).toBe(
      'حدثت 4 محاولات دخول فاشلة خلال آخر 24 ساعة. 3 منها متتالية على حساب سارة حسن بين 9:48 ص و9:51 ص.',
    )
    expect(failed!.link?.to).toBe('/audit?event=auth.login_failed')
    expect(read(requests!.phrases[0]!)).toBe('طلب سارة حسن وهدى محمود استعادة كلمة المرور.')
    expect(read(unassigned!.phrases[0]!)).toBe('لم يُحدَّد فرع بعد لـيوسف علي، فلن يستطيع العمل.')
    expect(unassigned!.link?.to).toBe('/users/01JUSERYOUSSEF')
  })

  it('leaves out a fix the person may not open', () => {
    const lines = needLines(
      factsOf(fullDashboard()),
      context((p) => p !== 'audit.view'),
    )
    expect(lines[0]!.link).toBeUndefined()
  })

  it('heads the page with the part of the day, the mood and how many things wait', () => {
    const facts = factsOf(fullDashboard())
    const needs = needLines(facts, context())
    expect(headlinePhrases(facts, needs, 'morning').map(read).join('')).toBe(
      'صباح يستحق نظرة في بصريات النور، و4 أمور تنتظرك.',
    )
    const calm = factsOf(emptyDashboard())
    expect(headlinePhrases(calm, [], 'evening').map(read).join('')).toBe('مساء هادئ في بصريات النور، ولا شيء ينتظرك.')
  })

  it('leads with the day since its first event, and what happened in sentences', () => {
    const facts = factsOf(fullDashboard())
    expect(leadPhrases(facts, context()).map(read).join(' ')).toBe(
      'منذ 9:02 ص سُجّلت 10 أحداث في المحل. بينها 4 محاولات دخول فاشلة.',
    )
    const happened = happenedLines(facts, context()).map((line) => line.phrases.map(read).join(' '))
    expect(happened).toEqual([
      'دخل أحمد سامي ومنى عادل وكريم فتحي إلى النظام اليوم.',
      'وسُجّل تغييران إداريان، آخرهما «تعديل مستخدم» في 10:20 ص.',
      'آخر نشاط كان «تسجيل دخول» من أحمد سامي في 11:36 ص.',
    ])
  })

  it('writes no sentence for data the server did not send', () => {
    const facts = factsOf(bareDashboard())
    expect(needLines(facts, context())).toEqual([])
    expect(happenedLines(facts, context())).toEqual([])
    expect(leadPhrases(facts, context())).toEqual([])
  })

  it('says a day with nothing in it is quiet', () => {
    const facts = factsOf(emptyDashboard())
    expect(happenedLines(facts, context()).map((line) => line.id)).toEqual(['quiet'])
    expect(leadPhrases(facts, context()).map(read)).toEqual(['لم يُسجَّل أي حدث في المحل اليوم بعد.'])
  })

  it('counts "more than" when the day was cut at 300', () => {
    const data = fullDashboard()
    data.today!.truncated = true
    expect(read(leadPhrases(factsOf(data), context())[0]!)).toBe('منذ 9:02 ص سُجّل أكثر من 10 حدث في المحل.')
    expect(timelineClauses(factsOf(data))[0]!.key).toBe('home.timeline.eventsMore')
  })
})

describe('the timeline headline', () => {
  it('lists the day, what needs review and the trial; or that nothing needs the person', () => {
    expect(timelineClauses(factsOf(fullDashboard())).map(read)).toEqual([
      'اليوم 10 أحداث في المحل',
      '4 محاولات دخول فاشلة تحتاج مراجعة',
      'طلبا كلمة مرور ينتظرانك',
      'باقٍ 14 يومًا في التجربة',
    ])
    expect(timelineClauses(factsOf(bareDashboard())).map(read)).toEqual(['لا شيء يحتاجك الآن'])
  })
})

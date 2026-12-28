import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import ar from '@/i18n/ar.json'
import { isolatedName } from '@/lib/variants'
import { renderApp } from '@/test/render'

import { VariantLabel } from './VariantLabel'

describe('VariantLabel', () => {
  it('writes a lens label left to right in an Arabic page, with a real minus', () => {
    renderApp(<VariantLabel variant={{ label: '-2.00 / -0.50 × 90' }} kind="contact_lens" />)

    const label = screen.getByText('−2.00 / −0.50 × 90')
    expect(label.tagName).toBe('BDI')
    expect(label.getAttribute('dir')).toBe('ltr')
  })

  it('says the default in the page’s own direction', () => {
    renderApp(<VariantLabel variant={{ label: null }} kind="frame" />)

    expect(screen.getByText(ar.catalog.variants.default).getAttribute('dir')).toBeNull()
  })

  it('isolates a label put in a sentence, and leaves the default alone', () => {
    expect(isolatedName({ label: '52□21-145' }, 'frame', 'x')).toBe('\u206652□21-145\u2069')
    expect(isolatedName({ label: null }, 'frame', 'x')).toBe('x')
  })
})

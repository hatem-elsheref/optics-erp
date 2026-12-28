import JsBarcode from 'jsbarcode'
import { useLayoutEffect, useRef } from 'react'

import { isEan13 } from '@/lib/barcode'

/**
 * The bars of a code as SVG, stretched to the width given (bars keep their proportions): EAN-13 when the check digit
 * is right, else CODE128. The side margins are the quiet zones, in bar widths.
 */
export function Barcode({ code, className }: { code: string; className?: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const format = isEan13(code) ? 'EAN13' : 'CODE128'

  useLayoutEffect(() => {
    if (!svg.current) return
    const [left, right] = format === 'EAN13' ? [11, 7] : [10, 10]
    JsBarcode(svg.current, code, {
      format,
      width: 2,
      height: 40,
      displayValue: false,
      margin: 0,
      marginLeft: left * 2,
      marginRight: right * 2,
      background: '#ffffff',
      lineColor: '#000000',
    })
    svg.current.setAttribute('preserveAspectRatio', 'none')
  }, [code, format])

  return <svg ref={svg} role="img" aria-label={code} data-format={format} className={className} />
}

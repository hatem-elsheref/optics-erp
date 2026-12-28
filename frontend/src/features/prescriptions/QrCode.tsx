import { useMemo } from 'react'
import { encode } from 'uqr'

/**
 * A QR code drawn here (uqr, no network) as one SVG path: one square per dark module, inside a quiet zone of 2. Black
 * on white in every theme, so it scans when printed.
 */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const { size, d } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 2 })
    const parts: string[] = []
    qr.data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) parts.push(`M${x} ${y}h1v1h-1z`)
      }),
    )
    return { size: qr.size, d: parts.join('') }
  }, [value])

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
}

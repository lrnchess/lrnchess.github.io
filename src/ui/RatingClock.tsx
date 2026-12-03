import { useEffect, useState } from 'react'
import type { RatingSummary } from '../core/rating.ts'

const MIN = 100, MAX = 3000
const angle = (value: number) => -120 + (Math.max(MIN, Math.min(MAX, value)) - MIN) / (MAX - MIN) * 240
const point = (cx: number, a: number, r: number) => [cx + r * Math.sin(a * Math.PI / 180), 190 - r * Math.cos(a * Math.PI / 180)] as const
const arc = (cx: number, from: number, to: number, r: number) => {
  const [x1, y1] = point(cx, from, r), [x2, y2] = point(cx, to, r)
  return 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'A' + r + ' ' + r + ' 0 ' + (to - from > 180 ? 1 : 0) + ' 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1)
}

/**
 * Two ratings on a tournament clock: the needle points at the estimate, the gold arc covers the 95% range.
 * An unassessed face keeps its needle at rest and says so; nothing is drawn that the data does not support.
 */
export function RatingClock({ left, right }: { left: { label: string; summary: RatingSummary }; right: { label: string; summary: RatingSummary } }) {
  const [set, setSet] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setSet(true)); return () => cancelAnimationFrame(id) }, [])
  const text = (side: typeof left) => side.summary.rating === null ? side.label + ': not assessed yet'
    : side.label + ' ' + side.summary.rating + ', 95% range ' + side.summary.low + ' to ' + side.summary.high + ', ' + side.summary.status
  return <svg className="rating-clock" viewBox="0 0 560 330" role="img" aria-label={text(left) + '. ' + text(right) + '.'}>
    <defs>
      <linearGradient id="clock-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--frame-1)' }} /><stop offset="1" style={{ stopColor: 'var(--frame-2)' }} /></linearGradient>
      <radialGradient id="clock-face" cx=".45" cy=".35"><stop offset="0" stopColor="#fbf4e4" /><stop offset="1" stopColor="#e3d3b2" /></radialGradient>
      <linearGradient id="clock-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6dc9e" /><stop offset=".5" stopColor="#b88a3a" /><stop offset="1" stopColor="#6e4a18" /></linearGradient>
    </defs>
    <rect x="110" y="28" width="70" height="24" rx="6" fill="url(#clock-brass)" />
    <rect x="380" y="40" width="70" height="14" rx="5" fill="url(#clock-brass)" />
    <path d="M30 60h500l20 260H10z" fill="url(#clock-wood)" stroke="rgba(0,0,0,.6)" strokeWidth="2" />
    <path d="M40 70h480" stroke="rgba(255,220,170,.22)" />
    {[[145, left], [415, right]].map(([cx, side]) => <Dial key={cx as number} cx={cx as number} side={side as typeof left} set={set} />)}
  </svg>
}

function Dial({ cx, side, set }: { cx: number; side: { label: string; summary: RatingSummary }; set: boolean }) {
  const { rating, low, high } = side.summary
  const ticks = []
  for (let value = 500; value <= 2500; value += 500) {
    const [x, y] = point(cx, angle(value), 70)
    ticks.push(<text key={value} x={x} y={y + 4} fontSize="11" textAnchor="middle" fill="#6a563d" style={{ fontFamily: 'var(--font-display)' }}>{value}</text>)
  }
  for (let value = MIN; value <= MAX; value += 100) {
    const big = value % 500 === 0, [x1, y1] = point(cx, angle(value), 96), [x2, y2] = point(cx, angle(value), big ? 84 : 90)
    ticks.push(<path key={'t' + value} d={'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1)} stroke="#3a2a1a" strokeWidth={big ? 2.2 : 1} />)
  }
  return <g aria-hidden="true">
    <circle cx={cx} cy="190" r="112" fill="url(#clock-brass)" />
    <circle cx={cx} cy="190" r="102" fill="url(#clock-face)" stroke="#2a1d10" strokeWidth="2" />
    {rating !== null && low !== null && high !== null && <path className="clock-range" d={arc(cx, angle(low), angle(high), 92)} stroke="#c99a44" strokeWidth="10" fill="none" opacity=".8" />}
    {ticks}
    <text x={cx} y="240" textAnchor="middle" style={{ fontFamily: 'var(--font-display)' }} fontSize={rating === null ? 18 : 30} fill="#241a10">{rating ?? 'Not assessed'}</text>
    <text x={cx} y="259" textAnchor="middle" style={{ fontFamily: 'var(--font-ui)' }} fontSize="11.5" fill="#5e4b35">{side.label}{rating !== null ? ' · ' + low + '–' + high : ''}</text>
    <g className="clock-needle" style={{ transformOrigin: cx + 'px 190px', transform: 'rotate(' + (set && rating !== null ? angle(rating) : -120) + 'deg)' }}>
      <path d={'M' + (cx - 3) + ' 198L' + cx + ' 100L' + (cx + 3) + ' 198z'} fill="#8e1f14" />
    </g>
    <circle cx={cx} cy="190" r="7" fill="#d2a650" stroke="#5a3a10" />
  </g>
}

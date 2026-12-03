import { memo, useEffect, useId, useRef } from 'react'
import { usePrefs } from '../data/store.ts'
import { decorativeMotion } from './motion.ts'
import type { CoachPrefs } from '../core/prefs.ts'

export type Mood = 'idle' | 'happy' | 'thinking' | 'surprised' | 'concerned' | 'proud'

const plumage = {
  gold: ['#c9973f', '#f1dcaa', '#f8ecd0', '#2a1d0b'],
  snow: ['#d9dee6', '#ffffff', '#f3f5f8', '#2f3644'],
  ember: ['#c4623a', '#f2c6a6', '#f9e3d2', '#2c120a'],
  slate: ['#5d6c83', '#bcc6d4', '#e2e7ef', '#141a24'],
  moss: ['#647e4d', '#cfdaae', '#eaf0d6', '#172010'],
} as const
export const irises = { amber: '#eaa53a', honey: '#e2bd3c', hazel: '#a8763e', sky: '#58a6e3', jade: '#41b98a', violet: '#9a7fd6' } as const

/**
 * The coach: an original owl drawn for lrnchess. Eyes stay visible in every mood; expressions come from the eyelids,
 * brows and gaze. Blinks are irregular (sometimes double) like a real bird, and stop when motion is reduced.
 */
export const Owl = memo(function Owl({ coach, mood = 'idle', title }: { coach: Pick<CoachPrefs, 'plumage' | 'accessory' | 'eyes'>; mood?: Mood; title?: string }) {
  const [body, belly, disc, line] = plumage[coach.plumage]
  const iris = irises[coach.eyes]
  const ref = useRef<SVGSVGElement>(null)
  const clip = 'owl' + useId().replace(/[^w-]/g, '')
  const { look } = usePrefs()
  const follow = decorativeMotion(look.animation) && !look.performance
  // The eyes follow the pointer. Moves one group directly; React never re-renders for it.
  useEffect(() => {
    if (!follow || mood === 'thinking' || !matchMedia('(pointer: fine)').matches) return
    let frame = 0
    const move = (event: PointerEvent) => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const svg = ref.current
        if (!svg) return
        const box = svg.getBoundingClientRect(), dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height * 0.43)
        const length = Math.hypot(dx, dy) || 1, reach = Math.min(1, length / 300) * 2.4
        const shift = 'translate(' + (dx / length * reach).toFixed(2) + ' ' + (dy / length * reach).toFixed(2) + ')'
        svg.querySelectorAll('.pupils').forEach((pupils) => pupils.setAttribute('transform', shift))
      })
    }
    addEventListener('pointermove', move, { passive: true })
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(frame) }
  }, [follow, mood])
  // Blinking: toggles one attribute on irregular timers; React never re-renders for it. A new mood gets a blink too.
  useEffect(() => {
    const svg = ref.current
    if (!follow || !svg) return
    let timer = 0
    const blink = (times: number) => {
      svg.setAttribute('data-blink', '')
      timer = window.setTimeout(() => { svg.removeAttribute('data-blink'); timer = window.setTimeout(() => times > 1 ? blink(times - 1) : wait(), times > 1 ? 130 : 0) }, 110)
    }
    const wait = () => { timer = window.setTimeout(() => blink(Math.random() < 0.22 ? 2 : 1), 2200 + Math.random() * 4600) }
    timer = window.setTimeout(() => blink(1), 260)
    return () => { clearTimeout(timer); svg.removeAttribute('data-blink') }
  }, [follow, mood])
  const eye = (cx: number, side: 'l' | 'r') => <g className={'eye ' + side} style={{ ['--cx' as string]: cx + 'px' }}>
    <clipPath id={clip + side}><circle cx={cx} cy="43" r="8.2" /></clipPath>
    <circle className="eye-white" cx={cx} cy="43" r="8.2" fill="#fffdf6" />
    <g clipPath={'url(#' + clip + side + ')'}>
      <g className="pupils">
        <circle cx={cx + (side === 'l' ? 0.6 : -0.6)} cy="43.6" r="5.3" fill={iris} stroke="#000" strokeOpacity="0.28" strokeWidth="0.8" />
        <circle cx={cx + (side === 'l' ? 0.8 : -0.8)} cy="43.8" r={mood === 'surprised' ? 2 : mood === 'happy' ? 3.3 : 2.9} fill="#111" />
        <circle cx={cx + 2.4} cy="41.4" r="1.4" fill="#fff" /><circle cx={cx - 1.6} cy="46" r="0.6" fill="#fff" opacity="0.8" />
      </g>
      <circle className="lid top" cx={cx} cy="23.8" r="11" fill={body} stroke={line} strokeWidth="1.2" />
      <circle className="lid bottom" cx={cx} cy="62.2" r="11" fill={disc} stroke={line} strokeWidth="1" strokeOpacity="0.6" />
    </g>
    <circle cx={cx} cy="43" r="8.2" fill="none" stroke={line} strokeWidth="1.2" />
  </g>
  return <svg ref={ref} className="owl" viewBox="0 0 100 100" data-mood={mood} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
    <ellipse cx="50" cy="96" rx="26" ry="3.2" fill="#000" opacity="0.28" />
    <g className="body">
      {/* ear tufts */}
      <path d="M26 30 20 10l15 12zM74 30l6-20-15 12z" fill={body} stroke={line} strokeWidth="1.6" strokeLinejoin="round" />
      {/* body */}
      <path d="M50 16c20 0 31 14 31 34 0 24-12 42-31 42S19 74 19 50c0-20 11-34 31-34z" fill={body} stroke={line} strokeWidth="1.8" />
      {/* wings */}
      <path d="M21 52c-6 10-5 24 5 32 2-11 2-22-5-32zM79 52c6 10 5 24-5 32-2-11-2-22 5-32z" fill={body} stroke={line} strokeWidth="1.4" strokeLinejoin="round" opacity="0.95" />
      {/* belly with feather chevrons */}
      <path d="M50 52c12 0 18 10 18 20s-8 18-18 18-18-8-18-18 6-20 18-20z" fill={belly} />
      <path d="M42 64l4 3 4-3 4 3 4-3M40 72l4 3 4-3 4 3 4-3 4 3M43 80l3.5 2.5 3.5-2.5 3.5 2.5 3.5-2.5" fill="none" stroke={line} strokeOpacity="0.35" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      {/* facial disc */}
      <path d="M50 30c-9-6-24-3-25 12-1 11 8 17 17 16 4 0 7-2 8-4 1 2 4 4 8 4 9 1 18-5 17-16-1-15-16-18-25-12z" fill={disc} stroke={line} strokeWidth="1.4" />
      {/* eyes */}
      {eye(37, 'l')}{eye(63, 'r')}
      {/* brows */}
      <path className="brow" d="M29 33q7-4 14 0" fill="none" stroke={line} strokeWidth="2" strokeLinecap="round" style={{ ['--brow-tilt' as string]: '10deg' }} />
      <path className="brow" d="M57 33q7-4 14 0" fill="none" stroke={line} strokeWidth="2" strokeLinecap="round" style={{ ['--brow-tilt' as string]: '-10deg' }} />
      {/* beak */}
      <path d="M50 47l-3.6 3.4L50 57l3.6-6.6z" fill="#e7a83c" stroke={line} strokeWidth="1.1" strokeLinejoin="round" />
      {(mood === 'happy' || mood === 'proud') && <path d="M46 56q4 3 8 0" fill="none" stroke={line} strokeWidth="1.3" strokeLinecap="round" />}
      {/* feet */}
      <path d="M41 90l-2 4M43 90v4.5M45 90l2 4M55 90l-2 4M57 90v4.5M59 90l2 4" stroke="#e7a83c" strokeWidth="2" strokeLinecap="round" />
      {coach.accessory === 'scarf' && <g>
        <path d="M27 58q23 10 46 0l1 7q-24 10-48 0z" fill="#b8432f" stroke={line} strokeWidth="1.1" />
        <path d="M62 63l3 16 7-2-4-14z" fill="#b8432f" stroke={line} strokeWidth="1.1" />
        <path d="M33 61l2 3M41 63l1 3M49 64v3M57 63l-1 3M65 61l-2 3" stroke="#f3d48e" strokeWidth="1.6" strokeLinecap="round" />
      </g>}
      {coach.accessory === 'bowtie' && <path d="M50 60l-9-5v11zM50 60l9-5v11z" fill="#2c3e78" stroke={line} strokeWidth="1.1" strokeLinejoin="round" />}
      {coach.accessory === 'monocle' && <g fill="none" stroke="#d9b15f" strokeWidth="1.6">
        <circle cx="63" cy="43" r="10" /><path d="M71 49q6 14 1 30" strokeDasharray="1.5 2" />
      </g>}
      {coach.accessory === 'cap' && <g>
        <path d="M30 22 50 13l20 9-20 8z" fill="#1d1d24" stroke="#d9b15f" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M38 25v6q12 5 24 0v-6" fill="#1d1d24" />
        <path d="M68 22v10" stroke="#d9b15f" strokeWidth="1.4" /><circle cx="68" cy="33" r="1.8" fill="#d9b15f" />
      </g>}
      {mood === 'proud' && <g fill="#f0cd80">
        <path d="M84 20l1.4 3.2 3.4.4-2.6 2.2.8 3.4-3-1.8-3 1.8.8-3.4-2.6-2.2 3.4-.4z" />
        <path d="M14 30l1 2.2 2.4.3-1.8 1.5.5 2.4-2.1-1.3-2.1 1.3.5-2.4-1.8-1.5 2.4-.3z" />
      </g>}
      {mood === 'thinking' && <g fill="var(--gold)" opacity="0.9"><circle cx="84" cy="22" r="2" /><circle cx="89" cy="14" r="3" /></g>}
    </g>
  </svg>
})

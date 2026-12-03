import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import type { RatingSummary } from '../core/rating.ts'
import { usePrefs } from '../data/store.ts'
import { Icon } from './icons.tsx'
import { decorativeMotion } from './motion.ts'
import { Owl } from './Owl.tsx'
import type { Mood } from './Owl.tsx'

/** A text input that saves on blur or Enter. While typing, anything goes (empty, trailing spaces); the saved value is trimmed. */
export function DraftInput({ value, onCommit, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => { if (draft !== null) { onCommit(draft.trim()); setDraft(null) } }
  return <input {...rest} value={draft ?? value} onChange={(event) => setDraft(event.target.value)}
    onBlur={(event) => { commit(); rest.onBlur?.(event) }} onKeyDown={(event) => { if (event.key === 'Enter') commit(); rest.onKeyDown?.(event) }} />
}

/**
 * Holds a value locally while the player drags a slider or colour picker. Only the small control re-renders; the
 * saved preference (which re-renders the app and writes storage) updates once they pause, let go, or leave.
 */
export function useDraft<T>(saved: T, commit: (value: T) => void, delay = 350) {
  const [draft, setDraft] = useState(saved)
  const pending = useRef<{ value: T } | null>(null)
  const timer = useRef(0)
  const save = useRef(commit)
  save.current = commit
  // Follow outside changes (a preset, another tab) unless the player is mid-drag.
  useEffect(() => { if (!pending.current) setDraft(saved) }, [saved])
  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (pending.current) { const { value } = pending.current; pending.current = null; save.current(value) }
  }, [])
  const change = useCallback((value: T) => {
    setDraft(value); pending.current = { value }
    clearTimeout(timer.current); timer.current = window.setTimeout(flush, delay)
  }, [flush, delay])
  useEffect(() => flush, [flush])
  return [draft, change, flush] as const
}

export function Ring({ value, size = 84, stroke = 7, children, label }: { value: number; size?: number; stroke?: number; children?: ReactNode; label: string }) {
  const r = (size - stroke) / 2, circumference = 2 * Math.PI * r
  return <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
    <svg width={size} height={size}>
      <circle className="track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle className="value" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke}
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - Math.max(0, Math.min(1, value)))} style={{ ['--c' as string]: circumference }} />
    </svg>
    <div className="label">{children}</div>
  </div>
}

export function Sparkline({ points, width = 160, height = 44, label }: { points: number[]; width?: number; height?: number; label: string }) {
  const id = useId().replace(/:/g, '')
  if (points.length < 2) return null
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1
  const xy = points.map((value, index) => [index / (points.length - 1) * (width - 6) + 3, height - 4 - (value - min) / span * (height - 10)] as const)
  const line = xy.map(([x, y], index) => (index ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('')
  return <svg className="spark" width={width} height={height} viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={label}>
    <defs><linearGradient id={'g' + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--gold)" stopOpacity="0.35" /><stop offset="1" stopColor="var(--gold)" stopOpacity="0" /></linearGradient></defs>
    <path d={line + 'L' + xy.at(-1)![0] + ' ' + height + 'L' + xy[0][0] + ' ' + height + 'Z'} fill={'url(#g' + id + ')'} />
    <path className="line" d={line} />
    <circle cx={xy.at(-1)![0]} cy={xy.at(-1)![1]} r="3.2" />
  </svg>
}

/** A rating shown as a range with a marker, never as false precision. Unassessed shows the honest words instead. */
export function RatingBand({ summary, min = 100, max = 2800, goal, compact }: { summary: RatingSummary; min?: number; max?: number; goal?: number; compact?: boolean }) {
  if (summary.rating === null || summary.low === null || summary.high === null) {
    return <div className="rating-band unassessed">
      <span className="muted">{summary.samples ? 'Collecting evidence (' + summary.samples + ' so far)' : 'Not assessed yet'}</span>
    </div>
  }
  const pos = (value: number) => (Math.max(min, Math.min(max, value)) - min) / (max - min) * 100
  return <div className="rating-band">
    {!compact && <div className="row" style={{ justifyContent: 'space-between' }}>
      <span className="num" style={{ fontSize: '1.6rem', fontWeight: 500 }}><CountUp value={summary.rating} /></span>
      <span className="muted num">{summary.low}–{summary.high} · {summary.status === 'established' ? 'established' : 'provisional'}</span>
    </div>}
    <div className="band" role="img" aria-label={'Estimate ' + summary.rating + ', 95% range ' + summary.low + ' to ' + summary.high}>
      <div className="fill" style={{ width: pos(summary.rating) + '%' }} />
      <div className="range" style={{ left: pos(summary.low) + '%', width: pos(summary.high) - pos(summary.low) + '%' }} />
      <div className="mark" style={{ left: pos(summary.rating) + '%' }} />
      {goal && <div className="goal" style={{ left: pos(goal) + '%' }} data-tip={'Goal ' + goal} />}
    </div>
  </div>
}

export function Segments({ total, done, current = 0 }: { total: number; done: number; current?: number }) {
  return <div className="segments" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
    {Array.from({ length: total }, (_, index) => <span key={index} className={index < done ? 'done' : index === done ? 'now' : ''}
      style={index === done ? { ['--p' as string]: Math.round(current * 100) + '%' } : undefined} />)}
  </div>
}

export interface Reply { label: string; onClick: () => void; pressed?: boolean }
/** The coach speaks in short bubbles and the player answers with quick-reply chips. */
export function Coach({ mood = 'idle', messages, replies, large, live = true }: { mood?: Mood; messages: ReactNode[]; replies?: Reply[]; large?: boolean; live?: boolean }) {
  const { coach } = usePrefs()
  return <div className={'coach' + (large ? ' large' : '')}>
    <div className="owl-wrap"><Owl coach={coach} mood={mood} /></div>
    <div aria-live={live ? 'polite' : undefined}>
      {messages.filter(Boolean).map((message, index) => <div className="bubble" key={index}>{index === 0 && <span className="who">{coach.name}</span>}{message}</div>)}
      {replies && replies.length > 0 && <div className="replies">
        {replies.map((reply) => <button key={reply.label} className="chip" aria-pressed={reply.pressed} onClick={reply.onClick}>{reply.label}</button>)}
      </div>}
    </div>
  </div>
}

export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('button, [href], input, select')?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); previous?.focus() }
  }, [onClose])
  return <div className="sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div ref={ref} className="sheet panel" role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: 'min(960px, 100%)' } : undefined}>
      <header><h2 className="section-title">{title}</h2><button className="btn icon quiet" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
      {children}
    </div>
  </div>
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return <div className="segmented" role="group" aria-label={label}>
    {options.map((option) => <button key={String(option.value)} aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (value: boolean) => void; hint?: string }) {
  return <label className="toggle"><span>{label}{hint && <span className="faint" style={{ display: 'block', fontSize: '0.85rem' }}>{hint}</span>}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} /></label>
}

export const formatDate = (at: number) => new Date(at).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })

const stageGlyph: Record<string, string> = { fundamentals: '♙', tactics: '♘', checkmates: '♚', endgames: '♖', strategy: '♗' }
/** A stage medallion: a progress ring around the stage's piece. */
export function StageMedal({ stage, value, size = 56 }: { stage: string; value: number; size?: number }) {
  return <Ring value={value} size={size} stroke={4} label={Math.round(value * 100) + '% of ' + stage + ' mastered'}><span className="medal-glyph" aria-hidden="true">{stageGlyph[stage]}</span></Ring>
}

/** A number that counts up once when it first appears, like a scoreboard. Static when motion is reduced or off. */
export function CountUp({ value }: { value: number }) {
  const { look } = usePrefs()
  const [shown, setShown] = useState(() => decorativeMotion(look.animation) ? 0 : value)
  useEffect(() => {
    if (!decorativeMotion(look.animation)) { setShown(value); return }
    const start = performance.now(), from = 0
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 900)
      setShown(Math.round(from + (value - from) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return <>{shown}</>
}

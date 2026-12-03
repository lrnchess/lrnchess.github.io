import { useId } from 'react'

const squares = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => ({ x: 8 + col * 16, y: 8 + row * 16, light: (row + col) % 2 === 0 })))

/** The lrnchess mark: a brass-framed corner of the board with the knight's L drawn in gold. Original artwork. */
export function Logo() {
  const id = useId()
  return <>
    <span className="logo-mark" aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <defs>
          <linearGradient id={id + 'b'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6dc9e" /><stop offset=".55" stopColor="#c99a44" /><stop offset="1" stopColor="#7a5520" /></linearGradient>
          <radialGradient id={id + 'g'}><stop offset="0" stopColor="#fff6d8" /><stop offset=".5" stopColor="#f4d48c" /><stop offset="1" stopColor="#f4d48c" stopOpacity="0" /></radialGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="12" fill="#1c140d" stroke={`url(#${id}b)`} strokeWidth="3" />
        {squares.map((s) => <rect key={s.x + '-' + s.y} x={s.x} y={s.y} width="16" height="16" fill={s.light ? 'rgba(240,222,188,.16)' : 'rgba(240,222,188,.05)'} />)}
        <path className="logo-path" d="M16 48V16H48" fill="none" stroke={`url(#${id}b)`} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="48" r="4" fill="#f4d48c" />
        <circle cx="48" cy="16" r="9" fill={`url(#${id}g)`} />
        <path className="logo-glint" d="M48 9l1.8 5.2L55 16l-5.2 1.8L48 23l-1.8-5.2L41 16l5.2-1.8z" fill="#fffbea" />
      </svg>
    </span>
    <span className="logo-word"><span className="lrn">lrn</span><span className="chess">chess</span></span>
  </>
}

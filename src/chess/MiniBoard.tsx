import { memo } from 'react'
import type { ReactElement } from 'react'
import { usePrefs } from '../data/store.ts'
import { boardTheme, pieceSrc } from './themes.ts'

/** A light static thumbnail for lists and recommendations. No chess logic is loaded for it. */
export const MiniBoard = memo(function MiniBoard({ fen, orientation = 'w', size = 120, label, highlight }: { fen: string; orientation?: 'w' | 'b'; size?: number; label: string; highlight?: string[] }) {
  const { look } = usePrefs()
  const theme = boardTheme(look.board)
  const cells: ReactElement[] = []
  const rows = fen.split(' ')[0].split('/')
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const x = (orientation === 'w' ? f : 7 - f) * 10, y = (orientation === 'w' ? r : 7 - r) * 10
    const square = 'abcdefgh'[f] + (8 - r)
    cells.push(<rect key={square} x={x} y={y} width="10" height="10" fill={(f + r) % 2 ? theme.dark : theme.light} />)
    if (highlight?.includes(square)) cells.push(<rect key={'h' + square} x={x} y={y} width="10" height="10" fill="rgba(232,196,92,0.5)" />)
  }
  rows.forEach((row, r) => {
    let f = 0
    for (const char of row) {
      if (/\d/.test(char)) { f += Number(char); continue }
      const x = (orientation === 'w' ? f : 7 - f) * 10, y = (orientation === 'w' ? r : 7 - r) * 10
      cells.push(<image key={'p' + r + f} href={pieceSrc(look.pieces, (char === char.toUpperCase() ? 'w' : 'b') + char.toUpperCase())} x={x} y={y} width="10" height="10" />)
      f += 1
    }
  })
  return <svg className="mini-board" viewBox="0 0 80 80" width={size} height={size} role="img" aria-label={label} style={{ borderRadius: 4, boxShadow: 'var(--shadow-board)', flex: 'none' }}>{cells}</svg>
})

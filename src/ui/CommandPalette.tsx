import { useEffect, useRef, useState } from 'react'
import { navigate, routes } from '../app/router.tsx'
import { Icon } from './icons.tsx'
import type { IconName } from './icons.tsx'

export type Command = { label: string; hint?: string; icon: IconName; run: () => void }

const go = (to: string) => () => navigate(to)
const pages: Command[] = [
  { label: 'Home', icon: 'home', run: go(routes.home) },
  { label: 'Play the computer', icon: 'play', run: go(routes.play) },
  { label: 'Train', icon: 'train', run: go(routes.train) },
  { label: 'Puzzles', hint: 'Train', icon: 'bolt', run: go(routes.puzzles) },
  { label: 'Daily puzzle', hint: 'Train', icon: 'star', run: go(routes.daily) },
  { label: 'Training lab', hint: 'Train', icon: 'dna', run: go(routes.lab) },
  { label: 'Learn', icon: 'learn', run: go(routes.learn) },
  { label: 'Review my games', icon: 'review', run: go(routes.review) },
  { label: 'Analysis board', icon: 'analyze', run: go(routes.analyze) },
  { label: 'Progress and ratings', icon: 'progress', run: go(routes.progress) },
  { label: 'Library', icon: 'library', run: go(routes.library) },
  ...[['profile', 'Profile'], ['coach', 'Coach'], ['goals', 'Goals'], ['look', 'Look and sound'], ['navigation', 'Navigation'], ['data', 'Your data and backups'], ['about', 'About and licences']]
    .map(([id, label]) => ({ label, hint: 'Settings', icon: 'settings' as const, run: go(routes.settings + '?section=' + id) })),
]

/** Ctrl+K: jump anywhere by typing. Matches every word of the query in any order. */
export default function CommandPalette({ actions, onClose }: { actions: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const results = [...actions, ...pages].filter((command) => words.every((word) => (command.label + ' ' + (command.hint ?? '')).toLowerCase().includes(word)))
  const index = Math.min(active, Math.max(results.length - 1, 0))
  const [previous] = useState(() => document.activeElement as HTMLElement | null) // read during render, before autoFocus moves focus
  useEffect(() => () => previous?.focus(), [previous])
  useEffect(() => { list.current?.children[index]?.scrollIntoView({ block: 'nearest' }) }, [index])
  const run = (command?: Command) => { if (!command) return; onClose(); command.run() }

  return <div className="sheet-backdrop palette-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="palette panel" role="dialog" aria-modal="true" aria-label="Go to">
      <label className="palette-search"><Icon name="search" /><span className="sr-only">Search pages and actions</span>
        <input autoFocus value={query} placeholder="Where to? Type a page or an action" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={results.length ? 'palette-' + index : undefined}
          onChange={(event) => { setQuery(event.target.value); setActive(0) }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose()
            else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setActive((index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % Math.max(results.length, 1)) }
            else if (event.key === 'Enter') run(results[index])
          }} />
        <kbd>Esc</kbd></label>
      <ul id="palette-list" ref={list} role="listbox" aria-label="Results">
        {results.map((command, i) => <li key={command.label + command.hint} id={'palette-' + i} role="option" aria-selected={i === index} onMouseMove={() => setActive(i)} onClick={() => run(command)}>
          <Icon name={command.icon} /><span>{command.label}</span>{command.hint && <small>{command.hint}</small>}
        </li>)}
        {!results.length && <li className="palette-empty" role="presentation">Nothing matches “{query}”.</li>}
      </ul>
    </div>
  </div>
}

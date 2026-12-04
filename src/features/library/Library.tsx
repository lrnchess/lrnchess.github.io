import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { conceptState } from '../../core/profile.ts'
import { concepts, stageTitles } from '../../content/concepts.ts'
import { MiniBoard } from '../../chess/MiniBoard.tsx'
import { loadOpenings } from '../../data/content.ts'
import { popularOpenings } from '../../content/popularOpenings.ts'
import type { Opening } from '../../data/content.ts'
import { useProfile } from '../../data/store.ts'
import { Link, routes } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { formatDate } from '../../ui/kit.tsx'
import './library.css'

type Tab = 'concepts' | 'popular' | 'openings' | 'notebook'
const stateLabel = { unassessed: 'Not started', learning: 'Learning', mastered: 'Mastered', review: 'Needs review' } as const

export default function Library() {
  const [tab, setTab] = useState<Tab>('concepts')
  const [query, setQuery] = useState('')
  const profile = useProfile()
  return <div className="library fade-in">
    <header className="stack" style={{ ['--gap' as string]: '10px' }}>
      <h1 className="page-title">The <em>library</em>.</h1>
      <p className="lead">Every concept, every catalogued opening and every mistake you’ve saved, in one place.</p>
    </header>
    <div className="row">
      <div className="chips" role="tablist" aria-label="Library sections">{([['concepts', 'Concepts'], ['popular', 'Popular openings'], ['openings', 'All openings'], ['notebook', 'Mistake notebook (' + profile.cards.length + ')']] as const).map(([id, label]) =>
        <button key={id} role="tab" aria-selected={tab === id} className="chip" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      <span className="spacer" />
      {(tab === 'concepts' || tab === 'openings') && <label className="search"><Icon name="search" /><input className="input" type="search" placeholder={tab === 'concepts' ? 'Search concepts' : 'Search by name or ECO code'} aria-label="Search"
        value={query} onChange={(event) => setQuery(event.target.value)} /></label>}
    </div>
    {tab === 'concepts' && <Concepts query={query} />}
    {tab === 'popular' && <Popular />}
    {tab === 'openings' && <Openings query={query} />}
    {tab === 'notebook' && <Notebook />}
  </div>
}

function Concepts({ query }: { query: string }) {
  const profile = useProfile()
  const needle = query.trim().toLowerCase()
  const list = concepts.filter((concept) => !needle || (concept.title + ' ' + concept.summary + ' ' + concept.spot + ' ' + concept.stage).toLowerCase().includes(needle))
  if (!list.length) return <p className="muted">No concept matches “{query}”.</p>
  return <div className="entries">{list.map((concept) => {
    const state = conceptState(profile.concepts.get(concept.id), Date.now())
    return <article key={concept.id} className="entry panel pad">
      <div className="row" style={{ justifyContent: 'space-between' }}><span className="faint" style={{ fontSize: '0.82rem' }}>{stageTitles[concept.stage]}</span><span className={'tag' + (state === 'mastered' ? ' gold' : state === 'review' ? ' info' : '')}>{stateLabel[state]}</span></div>
      <h2 className="entry-title">{concept.title}</h2>
      <p>{concept.summary}</p>
      <p className="muted"><strong>How to spot it:</strong> {concept.spot}</p>
      {concept.mistakes.length > 0 && <details><summary>Common mistakes</summary><ul>{concept.mistakes.map((item) => <li key={item}>{item}</li>)}</ul></details>}
      <Link to={routes.learn + '/' + concept.id} className="btn small" style={{ justifySelf: 'start' }}>Study it<Icon name="next" /></Link>
    </article>
  })}</div>
}

function Openings({ query }: { query: string }) {
  const [openings, setOpenings] = useState<Opening[] | null>(null)
  const [error, setError] = useState(false)
  const [shown, setShown] = useState(40)
  useEffect(() => { void loadOpenings().then(setOpenings).catch(() => setError(true)) }, [])
  const needle = query.trim().toLowerCase()
  const list = useMemo(() => (openings ?? []).filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.eco.toLowerCase() === needle), [openings, needle])
  useEffect(() => setShown(40), [needle])
  if (error) return <p className="bad-text">The opening catalogue could not be loaded. Check your connection and try again.</p>
  if (!openings) return <p className="faint" role="status">Loading the opening catalogue…</p>
  return <div className="stack">
    <p className="faint" style={{ fontSize: '0.85rem' }}>{list.length.toLocaleString(document.documentElement.lang || undefined)} of {openings.length.toLocaleString(document.documentElement.lang || undefined)} openings, from the Lichess chess-openings catalogue (CC0).</p>
    <ul className="openings">{list.slice(0, shown).map((opening) => <OpeningRow key={opening.id} opening={opening} />)}</ul>
    {list.length > shown && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setShown(shown + 40)}>Show more</button>}
  </div>
}

function Popular() {
  return <div className="stack">
    <p className="faint" style={{ fontSize: '0.85rem' }}>A hand-picked starting list. Open any of them in Analyze to play through the moves, or search the full catalogue under All openings.</p>
    {popularOpenings.map(({ group, openings }) => <section key={group} className="stack" style={{ ['--gap' as string]: '8px' }}>
      <h2>{group}</h2>
      <ul className="openings">{openings.map((opening) => <OpeningRow key={opening.name} opening={{ ...opening, id: 0 }} about={opening.about} />)}</ul>
    </section>)}
  </div>
}

function OpeningRow({ opening, about }: { opening: Opening; about?: string }) {
  const fen = useMemo(() => { const chess = new Chess(); try { chess.loadPgn(opening.pgn) } catch { return null } return chess.fen() }, [opening.pgn])
  if (!fen) return null
  return <li className="opening">
    <MiniBoard fen={fen} size={84} label={opening.name + ' position'} />
    <div><strong>{opening.name}</strong><small className="num">{opening.eco} · {opening.pgn}</small>{about && <small className="muted">{about}</small>}</div>
    <Link to={routes.analyze + '?fen=' + encodeURIComponent(fen)} className="btn small quiet">Analyse</Link>
  </li>
}

function Notebook() {
  const profile = useProfile()
  const cards = [...profile.cards].sort((a, b) => a.due - b.due)
  const due = cards.filter((card) => card.due <= Date.now()).length
  if (!cards.length) return <div className="empty"><p>Your notebook is empty. When you review a game, real mistakes are saved here and come back on a spaced schedule until you’ve learned them.</p>
    <Link to={routes.review} className="btn small">Review a game</Link></div>
  return <div className="stack">
    <div className="row"><p className="muted">{cards.length} saved position{cards.length === 1 ? '' : 's'}, {due} due now.</p><span className="spacer" />{due > 0 && <Link to={routes.train + '/mistakes'} className="btn primary small">Review {due} now</Link>}</div>
    <ul className="notebook">{cards.map((card) => {
      const chess = new Chess(card.mistake.fen)
      let played = card.mistake.played
      try { played = chess.move({ from: played.slice(0, 2), to: played.slice(2, 4), promotion: played[4] }).san } catch { /* keep UCI */ }
      return <li key={card.id} className="panel pad">
        <MiniBoard fen={card.mistake.fen} orientation={card.mistake.fen.split(' ')[1] as 'w' | 'b'} size={120} label="Saved mistake position" />
        <div className="stack" style={{ ['--gap' as string]: '4px' }}>
          <strong>You played {played}</strong>
          {card.mistake.motif && <span className="faint">Missed: {card.mistake.motif.replace(/-/g, ' ')}</span>}
          <span className="faint" style={{ fontSize: '0.85rem' }}>{card.reviews ? card.reviews + ' review' + (card.reviews === 1 ? '' : 's') + ', ' : ''}{card.due <= Date.now() ? 'due now' : 'next ' + formatDate(card.due)}</span>
        </div>
      </li>
    })}</ul>
  </div>
}

import { lazy, Suspense, useMemo, useState } from 'react'
import { currentLevel, gameMotifs, motifConcept, recommend } from '../../core/adaptive.ts'
import type { Recommendation } from '../../core/adaptive.ts'
import type { ConceptStage } from '../../core/events.ts'
import type { Profile } from '../../core/profile.ts'
import { conceptState, ratedAttempts, retentionDue } from '../../core/profile.ts'
import { summarize } from '../../core/rating.ts'
import { SKILL_MIN } from '../../core/skills.ts'
import { conceptById, concepts, conceptsByStage, stages, stageTitles } from '../../content/concepts.ts'
import type { Concept } from '../../content/concepts.ts'
import { setPrefs, usePrefs, useProfile } from '../../data/store.ts'
import { Link, navigate, routes, useLocation } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { Coach, formatDate, RatingBand, Ring, Sheet, StageMedal } from '../../ui/kit.tsx'
import { conceptFamily } from '../train/families.ts'
import { Session } from '../train/Session.tsx'
import { pieceSrc } from '../../chess/themes.ts'
import type { Stage } from '../../content/concepts.ts'
import { recordStage } from './stages.ts'
import './learn.css'

const ConceptLesson = lazy(() => import('./ConceptLesson.tsx'))
const MeetPieces = lazy(() => import('./MeetPieces.tsx'))

/** A concept's own rating, from clean first attempts on its themes. Hidden until there is enough evidence. */
export function conceptRating(profile: Profile, concept: Concept) {
  const themes = 'themes' in concept.practice ? concept.practice.themes : []
  const evidence = ratedAttempts(profile.attempts).filter((attempt) => attempt.concept === concept.id || attempt.themes?.some((theme) => themes.includes(theme)))
    .map((attempt) => ({ at: attempt.at, opponent: attempt.difficulty!, opponentRd: attempt.difficultyRd ?? 75, score: attempt.success ? 1 : 0 }))
  return summarize(evidence, currentLevel(profile), SKILL_MIN)
}

export default function Learn() {
  const { path } = useLocation()
  const id = path.startsWith(routes.learn + '/') ? path.slice(routes.learn.length + 1) : null
  const concept = id ? conceptById.get(id) : undefined
  return concept ? <ConceptPage key={concept.id} concept={concept} /> : <Overview />
}

const stateLabel = { unassessed: 'Not started', learning: 'Learning', mastered: 'Mastered', review: 'Needs review' } as const

function Overview() {
  const profile = useProfile()
  const prefs = usePrefs()
  const ranked = useMemo(() => recommend(profile, prefs, concepts), [profile, prefs])
  const [why, setWhy] = useState<Recommendation | null>(null)
  const recommended = new Set(ranked.filter((item) => item.score > 20).slice(0, 4).map((item) => item.concept.id))
  const path = [...prefs.path.pinned.map((id) => ranked.find((item) => item.concept.id === id)).filter((item): item is Recommendation => Boolean(item)),
    ...ranked.filter((item) => item.score > -100 && !prefs.path.removed.includes(item.concept.id) && !prefs.path.pinned.includes(item.concept.id))].slice(0, 6)
  const mastered = concepts.filter((concept) => profile.concepts.get(concept.id)?.mastered).length
  const target = prefs.goals.target
  return <div className="learn fade-in">
    <header className="learn-hero">
      <div className="stack" style={{ ['--gap' as string]: '14px' }}>
        <h1 className="page-title">Your <em>path</em>{target ? <> to {target}</> : null}.</h1>
        <p className="lead">{prefs.coach.name} builds this from your ratings, your games and your goals, and revises it as you improve. Pin what you want to study; remove what you don’t.</p>
        <ol className="path-list">
          {path.map((item, index) => <li key={item.concept.id} className={'path-step ' + item.state}>
            <span className="path-index">{index + 1}</span>
            <div>
              <Link to={routes.learn + '/' + item.concept.id}><strong>{item.concept.title}</strong></Link>
              <small>{item.reasons[0]?.text ?? stageTitles[item.concept.stage]}</small>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn small quiet" onClick={() => setWhy(item)}>Why this?</button>
              <button className="btn small quiet icon" aria-label={'Remove ' + item.concept.title + ' from my path'}
                onClick={() => setPrefs((p) => ({ ...p, path: { pinned: p.path.pinned.filter((x) => x !== item.concept.id), removed: [...p.path.removed, item.concept.id] } }))}><Icon name="close" /></button>
            </div>
          </li>)}
        </ol>
        {prefs.path.removed.length > 0 && <button className="btn small quiet" style={{ justifySelf: 'start' }} onClick={() => setPrefs((p) => ({ ...p, path: { ...p.path, removed: [] } }))}>Restore {prefs.path.removed.length} removed concept{prefs.path.removed.length === 1 ? '' : 's'}</button>}
      </div>
      <div className="milestones panel pad">
        <Ring value={mastered / concepts.length} size={120} stroke={9} label={mastered + ' of ' + concepts.length + ' concepts mastered'}>
          <div className="display" style={{ fontSize: '2rem' }}>{mastered}</div><div className="faint" style={{ fontSize: '0.8rem' }}>of {concepts.length}</div>
        </Ring>
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          <strong>Mastered concepts</strong>
          <p className="faint" style={{ fontSize: '0.88rem' }}>Mastery means passing a test on unfamiliar positions, without hints. Completing a lesson alone never counts.</p>
          {target && <><span className="muted" style={{ fontSize: '0.9rem' }}>Playing estimate toward your goal of {target}</span><RatingBand summary={profile.playing} goal={target} compact /></>}
        </div>
      </div>
    </header>

    <MasteryBoard profile={profile} next={path[0]?.concept.id} />

    <section className="tree" aria-label="Skill tree">
      {stages.map((stage) => {
        const list = conceptsByStage(stage)
        const done = list.filter((concept) => profile.concepts.get(concept.id)?.mastered).length
        return <div key={stage} className="tree-stage">
          <div className="tree-head"><StageMedal stage={stage} value={done / list.length} /><div><h2>{stageTitles[stage]}</h2><span className="faint">{done} of {list.length} mastered</span></div></div>
          <div className="tree-nodes">
            {list.map((concept) => {
              const state = conceptState(profile.concepts.get(concept.id), Date.now())
              const rating = conceptRating(profile, concept)
              const isRecommended = recommended.has(concept.id) && state !== 'mastered'
              return <Link key={concept.id} to={routes.learn + '/' + concept.id} className={'node ' + state + (isRecommended ? ' recommended' : '')}>
                <span className="node-dot" aria-hidden="true" />
                <span className="node-title">{concept.title}</span>
                <span className="node-meta">{isRecommended && state === 'unassessed' ? 'Recommended' : stateLabel[state]}{rating.rating !== null ? ' · ' + rating.rating : ''}</span>
              </Link>
            })}
          </div>
        </div>
      })}
    </section>
    {why && <Sheet title={'Why ' + why.concept.title.toLowerCase() + '?'} onClose={() => setWhy(null)}>
      <ul className="reasons">{why.reasons.map((reason) => <li key={reason.text}>{reason.text}</li>)}</ul>
      {!why.reasons.length && <p className="muted">Nothing specific is measured yet; it is simply next in order for your level.</p>}
      <div className="row" style={{ marginTop: 16 }}><button className="btn primary" onClick={() => navigate(routes.learn + '/' + why.concept.id)}>Open concept</button>
        <button className="btn" onClick={() => { setPrefs((p) => ({ ...p, path: { ...p.path, pinned: [...new Set([why.concept.id, ...p.path.pinned])] } })); setWhy(null) }}>Pin to the top</button></div>
    </Sheet>}
  </div>
}


const stagePiece: Record<Stage, string> = { fundamentals: 'wP', tactics: 'wN', checkmates: 'wQ', endgames: 'wR', strategy: 'wB' }

/** Knowledge as a position: each concept is a square, and mastering it sets its piece on the board. */
function MasteryBoard({ profile, next }: { profile: Profile; next?: string }) {
  const { look } = usePrefs()
  const [focus, setFocus] = useState<number | null>(null)
  const now = Date.now()
  const order = stages.flatMap((stage) => conceptsByStage(stage))
  const reachedStage = Math.max(0, stages.findIndex((stage) => conceptsByStage(stage).some((concept) => !profile.concepts.get(concept.id)?.mastered)))
  const squares = Array.from({ length: 64 }, (_, index) => {
    const rank = 7 - Math.floor(index / 8), file = index % 8, slot = rank * 8 + file
    const concept = order[slot]
    const state = concept ? conceptState(profile.concepts.get(concept.id), now) : null
    return { slot, rank, file, concept, state, far: concept ? stages.indexOf(concept.stage) > reachedStage + 1 && state === 'unassessed' : true }
  })
  const shown = focus !== null ? squares.find((square) => square.slot === focus) : undefined
  const describe = (square: typeof squares[number]) => !square.concept ? 'Beyond the curriculum for now.'
    : square.concept.id === next && square.state !== 'mastered' ? 'Next on your path. ' + square.concept.summary
    : square.state === 'mastered' ? 'Mastered: you passed its test on positions you had not seen.' : square.state === 'review' ? 'Mastered, and due for a retention check.'
    : square.state === 'learning' ? 'Learning: you have started its practice.' : 'Not started. ' + square.concept.summary
  const mastered = squares.filter((square) => square.state === 'mastered' || square.state === 'review').length
  return <section className="mastery-split" aria-labelledby="mastery-title">
    <div className="mastery-board" onPointerLeave={() => setFocus(null)}>
      {squares.map((square) => {
        const light = (square.rank + square.file) % 2 === 1
        const name = 'abcdefgh'[square.file] + (square.rank + 1)
        const cls = 'mb-sq' + (light ? ' l' : '') + (square.far ? ' fog' : '') + (square.state ? ' ' + square.state : '') + (square.concept?.id === next && square.state !== 'mastered' ? ' next' : '')
        const piece = square.concept && square.state !== 'unassessed' ? <img src={pieceSrc(look.pieces, stagePiece[square.concept.stage])} alt="" style={{ ['--d' as string]: (square.slot % 12) * 70 + 'ms' }} /> : null
        return square.concept
          ? <Link key={square.slot} to={routes.learn + '/' + square.concept.id} className={cls} aria-label={square.concept.title + ', ' + name + ': ' + (square.state ? stateLabel[square.state] : '')}
              onPointerEnter={() => setFocus(square.slot)} onFocus={() => setFocus(square.slot)} onBlur={() => setFocus(null)}>{piece}</Link>
          : <span key={square.slot} className={cls} aria-hidden="true" />
      })}
    </div>
    <div className="stack mastery-copy">
      <h2 id="mastery-title" className="section-title">Your knowledge, set up as a position</h2>
      <p className="muted">Each concept is a square. Master one and its piece takes its place: {mastered} of {order.length} set so far. Ranks your path has not reached stay in shadow.</p>
      <div className="mb-legend"><span className="solid">Mastered</span><span className="ghost">Learning</span><span className="glow">Next for you</span></div>
      <div className="mb-readout" aria-live="polite">{shown?.concept ? <><strong>{shown.concept.title}</strong><span className="faint">{'abcdefgh'[shown.file] + (shown.rank + 1)} · {stageTitles[shown.concept.stage]}</span><p className="muted">{describe(shown)}</p></>
        : <><strong>Point at a square</strong><p className="muted">Or tab through the board. Every square opens its lesson.</p></>}</div>
    </div>
  </section>
}

const cycle: { stage: ConceptStage; title: string; detail: string }[] = [
  { stage: 'learn', title: 'Learn', detail: 'A short lesson, taught the way that works best for you.' },
  { stage: 'guided', title: 'Guided practice', detail: 'Three positions with the coach and hints beside you.' },
  { stage: 'independent', title: 'Independent practice', detail: 'Five positions on your own. 60% to pass.' },
  { stage: 'mastery', title: 'Mastery test', detail: 'Five unseen positions, no hints. Four correct to master it.' },
  { stage: 'retention', title: 'Retention check', detail: 'Three fresh positions after a gap, so it sticks.' },
  { stage: 'transfer', title: 'In your games', detail: 'Whether you find it in real games, from reviewed games.' },
]

function ConceptPage({ concept }: { concept: Concept }) {
  const profile = useProfile()
  const prefs = usePrefs()
  const progress = profile.concepts.get(concept.id)
  const state = conceptState(progress, Date.now())
  const rating = conceptRating(profile, concept)
  const recommendation = recommend(profile, prefs, [concept])[0]
  const [running, setRunning] = useState<ConceptStage | null>(null)
  const [last, setLast] = useState<string | null>(null)
  const motifs = gameMotifs(profile)
  const transfer = Object.entries(motifConcept).filter(([, id]) => id === concept.id).map(([motif]) => motifs.get(motif)).find(Boolean)
  const related = concepts.filter((item) => item.prereqs.includes(concept.id) || concept.prereqs.includes(item.id))

  const lessonDone = () => { recordStage(concept.id, 'learn'); setRunning(null); setLast('Lesson complete. Guided practice is next.') }
  if (running === 'learn' && concept.id === 'piece-moves') return <section className="stage">
    <div className="row"><button className="btn quiet" onClick={() => setRunning(null)}><Icon name="back" />{concept.title}</button></div>
    <Suspense fallback={null}><MeetPieces onDone={lessonDone} /></Suspense>
  </section>
  if (running === 'learn') return <Suspense fallback={null}><ConceptLesson concept={concept} onDone={lessonDone} /></Suspense>
  if (running && running !== 'transfer') {
    const family = conceptFamily(concept.id, running as 'guided')!
    return <Session family={family} title={<div className="stack" style={{ ['--gap' as string]: '4px' }}><span className="tag gold" style={{ justifySelf: 'start' }}>{cycle.find((c) => c.stage === running)!.title}</span><h1 className="section-title">{concept.title}</h1></div>}
      finishLabel="Back to the concept"
      onFinish={(summary) => {
        const event = recordStage(concept.id, running, summary)
        setLast(event?.success ? (running === 'mastery' ? 'Mastery test passed. ' + concept.title + ' is mastered; a retention check is scheduled in 3 days.' : 'Stage passed.') : running === 'mastery' || running === 'retention' ? 'Not passed this time (' + summary.solved + ' of ' + summary.total + '). More practice first, then try again.' : 'Stage completed.')
        setRunning(null)
      }} />
  }
  const doneStages = progress?.stages ?? {}
  return <div className="concept fade-in">
    <Link to={routes.learn} className="btn quiet small" style={{ justifySelf: 'start' }}><Icon name="back" />Your path</Link>
    <header className="concept-head">
      <div className="stack" style={{ ['--gap' as string]: '12px' }}>
        <span className="faint">{stageTitles[concept.stage]} · usually studied around {concept.band[0]}–{concept.band[1]}</span>
        <h1 className="page-title">{concept.title}</h1>
        <p className="lead">{concept.summary}</p>
        <span className={'tag ' + (state === 'mastered' ? 'good' : state === 'review' ? 'gold' : '')} style={{ justifySelf: 'start' }}>{stateLabel[state]}{progress?.masteredAt ? ' since ' + formatDate(progress.masteredAt) : ''}</span>
      </div>
      <div className="panel pad stack" style={{ ['--gap' as string]: '10px' }}>
        <span className="muted">Your rating on this concept</span>
        <RatingBand summary={rating} />
        {last && <Coach mood={last.includes('passed') ? 'proud' : 'idle'} messages={[last]} />}
        {!last && recommendation.reasons.length > 0 && <Coach messages={[recommendation.reasons[0].text]} />}
      </div>
    </header>
    <ol className="cycle">
      {cycle.map((item, index) => {
        const done = (doneStages[item.stage] ?? 0) > 0 || (item.stage === 'mastery' && progress?.mastered)
        const due = item.stage === 'retention' && progress && retentionDue(progress, Date.now())
        return <li key={item.stage} className={'cycle-step' + (done ? ' done' : '') + (due ? ' due' : '')}>
          <span className="cycle-index">{done ? <Icon name="check" /> : index + 1}</span>
          <div><strong>{item.title}</strong><small>{item.stage === 'transfer'
            ? transfer ? 'Found ' + transfer.found + ', missed ' + transfer.missed + ' in your reviewed games.' : 'Measured from your reviewed games when a verified detector exists for this concept.'
            : item.detail}</small></div>
          {item.stage !== 'transfer' && <button className={'btn small' + (due || (!done && index === Object.keys(doneStages).length) ? ' primary' : '')} onClick={() => setRunning(item.stage)}>{done ? 'Again' : 'Start'}</button>}
        </li>
      })}
    </ol>
    <section className="concept-notes">
      <div><h2 className="section-title">How to spot it</h2><p>{concept.spot}</p></div>
      <div><h2 className="section-title">Common mistakes</h2><ul>{concept.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></div>
      {related.length > 0 && <div><h2 className="section-title">Related</h2><div className="chips">{related.map((item) => <Link key={item.id} to={routes.learn + '/' + item.id} className="chip">{item.title}</Link>)}</div></div>}
    </section>
  </div>
}

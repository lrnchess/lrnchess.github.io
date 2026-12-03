import { lazy, Suspense } from 'react'
import { dailyPlan } from '../../core/adaptive.ts'
import type { Skill } from '../../core/events.ts'
import { concepts } from '../../content/concepts.ts'
import { usePrefs, useProfile } from '../../data/store.ts'
import { Link, navigate, routes, useLocation } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { RatingBand } from '../../ui/kit.tsx'
import { familyById, families, labs, skillCheck } from './families.ts'
import type { Lab } from './families.ts'
import { Session } from './Session.tsx'
import './train.css'

const Daily = lazy(() => import('./Daily.tsx'))
const MistakeReview = lazy(() => import('./MistakeReview.tsx'))

export default function Train() {
  const { path } = useLocation()
  if (path === routes.daily) return <Suspense fallback={null}><Daily /></Suspense>
  if (path === routes.train + '/mistakes') return <Suspense fallback={null}><MistakeReview /></Suspense>
  const familyId = path.startsWith(routes.lab + '/') ? path.slice(routes.lab.length + 1) : path === routes.puzzles ? 'adaptive' : null
  const family = !familyId ? undefined : familyId.startsWith('check-') ? skillCheck(familyId.slice(6) as Skill) : familyById.get(familyId)
  if (family) return <Session key={family.id} family={family} onFinish={() => navigate(family.context === 'assessment' ? routes.progress : routes.train)} finishLabel={family.context === 'assessment' ? 'See your profile' : 'Back to training'} />
  return <Hub />
}

function Hub() {
  const profile = useProfile()
  const prefs = usePrefs()
  const plan = dailyPlan(profile, prefs, concepts)
  const minutes = Math.round(plan.reduce((sum, task) => sum + task.minutes, 0))
  const due = profile.cards.filter((card) => card.due <= Date.now()).length
  const groups = (Object.keys(labs) as Lab[]).map((lab) => ({ lab, items: families.filter((family) => family.lab === lab) }))
  return <div className="stack fade-in" style={{ ['--gap' as string]: '8px', maxWidth: 1180, margin: '0 auto' }}>
    <header className="train-hero">
      <div className="stack" style={{ ['--gap' as string]: '14px' }}>
        <h1 className="page-title">Train with <em>purpose</em>.</h1>
        <p className="lead">Every mode here has one job. Daily Training picks the right ones for you; the laboratory lets you choose yourself.</p>
        <div className="row">
          <Link to={routes.daily} className="btn primary"><Icon name="bolt" />Daily training · {minutes} min</Link>
          {due > 0 && <Link to={routes.train + '/mistakes'} className="btn"><Icon name="undo" />Review {due} saved mistake{due === 1 ? '' : 's'}</Link>}
        </div>
      </div>
      <div className="panel pad stack" style={{ ['--gap' as string]: '10px', alignSelf: 'start' }}>
        <span className="muted">Puzzle rating</span>
        <RatingBand summary={profile.puzzle} />
        <p className="faint" style={{ fontSize: '0.85rem' }}>Only first attempts without hints count. Repeats and assisted solves never move it.</p>
      </div>
    </header>
    {groups.map(({ lab, items }) => <section key={lab}>
      <div className="lab-title"><h2>{labs[lab].title}</h2><span className="faint">{labs[lab].purpose}</span></div>
      <div className="hub-grid">
        {items.map((family) => <Link key={family.id} to={routes.lab + '/' + family.id} className="family">
          <h3>{family.title}</h3>
          <p>{family.purpose}</p>
          <div className="meta">
            <span className={'tag ' + (family.context === 'rated' ? 'gold' : '')}>{family.context === 'rated' ? 'Rated' : family.context === 'lesson' ? 'Skill drill' : family.context === 'review' ? 'Review' : 'Practice'}</span>
            {!family.hints && <span className="tag">No hints</span>}
            {family.lives ? <span className="tag">{family.lives} lives</span> : <span className="tag">{family.length} exercises</span>}
          </div>
        </Link>)}
      </div>
    </section>)}
  </div>
}

import { useLearningNow } from '../core/presence.ts'
import { Fragment, lazy, Suspense, useEffect, useState } from 'react'
import type { ComponentType } from 'react'
import type { NavItem } from '../core/prefs.ts'
import { usePrefs, useProfile, useStoreReady } from '../data/store.ts'
import { useT } from '../i18n.ts'
import { boardTheme, pieceSrc } from '../chess/themes.ts'
import { Logo } from '../ui/Logo.tsx'
import { Icon } from '../ui/icons.tsx'
import { decorativeMotion } from '../ui/motion.ts'
import { BackToTop, useScrollReveal } from '../ui/Living.tsx'
import { PageTransition } from './PageTransition.tsx'
import { Link, navigate, routes, useLocation } from './router.tsx'

const Home = lazy(() => import('../features/home/Home'))
const Onboarding = lazy(() => import('../features/onboarding/Onboarding'))
const Train = lazy(() => import('../features/train/Train'))
const Learn = lazy(() => import('../features/learn/Learn'))
const Play = lazy(() => import('../features/play/Play'))
const Review = lazy(() => import('../features/review/Review'))
const Analyze = lazy(() => import('../features/analyze/Analyze'))
const Progress = lazy(() => import('../features/progress/Progress'))
const Library = lazy(() => import('../features/library/Library'))
const Settings = lazy(() => import('../features/settings/Settings'))
const QuickCustomize = lazy(() => import('../features/customize/QuickCustomize'))
const Feedback = lazy(() => import('../features/feedback/Feedback'))
const CommandPalette = lazy(() => import('../ui/CommandPalette'))

// Each destination is a piece, drawn in the player's chosen piece set.
const navPiece: Record<NavItem, string> = { home: 'wK', play: 'wQ', train: 'wN', learn: 'wB', review: 'wR', analyze: 'bN', progress: 'wP', library: 'bB' }
const nav: { id: NavItem; label: string; to: string }[] = [
  { id: 'home', label: 'Home', to: routes.home },
  { id: 'play', label: 'Play', to: routes.play },
  { id: 'train', label: 'Train', to: routes.train },
  { id: 'learn', label: 'Learn', to: routes.learn },
  { id: 'review', label: 'Review', to: routes.review },
  { id: 'analyze', label: 'Analyze', to: routes.analyze },
  { id: 'progress', label: 'Progress', to: routes.progress },
  { id: 'library', label: 'Library', to: routes.library },
]
// The rail groups destinations: practise first, then study your own play.
const practice = new Set<NavItem>(['home', 'play', 'train', 'learn'])
// The phone tab bar keeps five destinations; the rest open from its "More" tab.
const phoneNav = new Set<NavItem>(['home', 'play', 'train', 'learn', 'progress'])

const pages: { prefix: string; page: ComponentType }[] = [
  { prefix: routes.welcome, page: Onboarding }, { prefix: routes.play, page: Play }, { prefix: routes.train, page: Train },
  { prefix: routes.learn, page: Learn }, { prefix: routes.review, page: Review }, { prefix: routes.analyze, page: Analyze },
  { prefix: routes.progress, page: Progress }, { prefix: routes.library, page: Library }, { prefix: routes.settings, page: Settings },
]
// Which page a path belongs to; moving within one page (tabs, sections) is not a page change.
const pageOf = (to: string) => { const path = to.split(/[?#]/)[0]; return pages.find(({ prefix }) => path === prefix || path.startsWith(prefix + '/'))?.prefix ?? '/' }

function useApplyLook() {
  const { look, language } = usePrefs()
  // One effect per concern, keyed on its own fields: changing one choice never rewrites the others (each rewrite
  // invalidates styles for the whole page, which is what made colour dragging lag).
  const root = document.documentElement
  useEffect(() => {
    root.dataset.theme = look.theme
    root.dataset.wallpaper = look.wallpaper
    root.dataset.motion = look.animation === 'full' ? 'full-forced' : look.animation
    root.dataset.performance = String(look.performance)
    root.style.setProperty('--text-scale', String(look.textSize))
  }, [root, look.theme, look.wallpaper, look.animation, look.performance, look.textSize])
  useEffect(() => {
    if (look.background) root.style.setProperty('--page-bg', look.background); else root.style.removeProperty('--page-bg')
    // Hand over from the colour picker's live preview (painted inline while dragging) to the saved colour.
    for (const layer of [document.body, document.querySelector<HTMLElement>('.ambient')]) layer?.style.removeProperty('background-color')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look.background || getComputedStyle(root).getPropertyValue('--ink').trim())
  }, [root, look.background, look.theme])
  useEffect(() => {
    // Board colours are shared with decorative boards (mastery board, the lit nav square).
    const board = boardTheme(look.board)
    root.style.setProperty('--board-light', board.light); root.style.setProperty('--board-dark', board.dark)
  }, [root, look.board])
  useEffect(() => { root.lang = language }, [root, language])
}

// Fixed positions for the specks of dust drifting through the lamp light (deterministic, no layout cost).
const dust = Array.from({ length: 16 }, (_, i) => [42 + ((i * 37) % 55), 18 + ((i * 53) % 70), (i * 1.7) % 14])

/** The lamp drifts toward the pointer. Writes two CSS variables per frame while moving; nothing re-renders. */
function useLamp(on: boolean) {
  useEffect(() => {
    if (!on || !matchMedia('(pointer: fine)').matches) return
    const root = document.documentElement
    let target = [74, -8], current = [74, -8], frame = 0
    const step = () => {
      current = current.map((value, i) => value + (target[i] - value) * 0.06)
      root.style.setProperty('--mx', current[0].toFixed(2) + '%'); root.style.setProperty('--my', current[1].toFixed(2) + '%')
      frame = Math.abs(target[0] - current[0]) + Math.abs(target[1] - current[1]) > 0.1 ? requestAnimationFrame(step) : 0
    }
    const move = (event: PointerEvent) => { target = [event.clientX / innerWidth * 100, event.clientY / innerHeight * 100 - 30]; if (!frame) frame = requestAnimationFrame(step) }
    addEventListener('pointermove', move, { passive: true })
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(frame); root.style.removeProperty('--mx'); root.style.removeProperty('--my') }
  }, [on])
}

function Ambient() {
  const { look } = usePrefs()
  useLamp(decorativeMotion(look.animation) && !look.performance && look.wallpaper !== 'plain')
  return <div className="ambient" aria-hidden="true">
    {look.wallpaper === 'atelier' && !look.performance && <div className="statues">{['wR', 'wK', 'wN'].map((piece) => <img key={piece} src={pieceSrc(look.pieces, piece)} alt="" />)}</div>}
    {look.wallpaper === 'constellation' && <svg className="constellation" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice">
      {/* A knight's tour fragment drawn as a constellation. */}
      <path d="M820 80 880 200 760 260 820 380 700 440 640 320 520 380 580 500" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" />
      {[[820, 80], [880, 200], [760, 260], [820, 380], [700, 440], [640, 320], [520, 380], [580, 500], [140, 120], [260, 60], [90, 420], [380, 160], [930, 520]].map(([x, y], i) =>
        <circle key={i} cx={x} cy={y} r={i < 8 ? 2.4 : 1.4} fill="currentColor" opacity={i < 8 ? 0.7 : 0.35} />)}
    </svg>}
    {look.wallpaper !== 'plain' && !look.performance && <div className="dust">{dust.map(([x, y, d], i) => <span key={i} style={{ left: x + '%', top: y + '%', animationDelay: d + 's' }} />)}</div>}
  </div>
}

export default function App() {
  useApplyLook()
  const { path } = useLocation()
  const prefs = usePrefs()
  const { ready } = useStoreReady()
  const profile = useProfile()
  const t = useT()
  const [sheet, setSheet] = useState<'customize' | 'feedback' | 'palette' | null>(null)
  const [more, setMore] = useState(false)
  const live = useLearningNow()
  const close = () => setSheet(null)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSheet((open) => open === 'palette' ? null : 'palette') } }
    addEventListener('keydown', onKey)
    // Load the palette early so keys typed right after Ctrl+K are not lost.
    const preload = setTimeout(() => { void import('../ui/CommandPalette') }, 4000)
    return () => { removeEventListener('keydown', onKey); clearTimeout(preload) }
  }, [])

  // First visit (or after a factory or learning reset): onboarding. Returning players never repeat it.
  useEffect(() => {
    if (ready && !prefs.onboarding.done && path !== routes.welcome && !path.startsWith(routes.settings)) navigate(routes.welcome, { replace: true })
  }, [ready, prefs.onboarding.done, path])

  const match = pages.find(({ prefix }) => path === prefix || path.startsWith(prefix + '/'))
  const Page = match?.page ?? Home
  const due = profile.cards.filter((card) => card.due <= Date.now()).length
  const onboarding = path === routes.welcome
  const visible = nav.filter((item) => !prefs.nav.hidden.includes(item.id))
  const page = match?.prefix ?? '/'
  const hidden = visible.filter((item) => !phoneNav.has(item.id))
  useEffect(() => setMore(false), [path])
  useEffect(() => {
    if (!more) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMore(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [more])
  useScrollReveal(ready && decorativeMotion(prefs.look.animation) && !prefs.look.performance, page)

  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <Ambient />
    <div className="app" style={onboarding ? { gridTemplateColumns: '1fr' } : undefined}>
      {!onboarding && <nav className="rail" aria-label="Main">
        <div className="rail-head"><Link to={routes.home} className="brand" aria-label="lrnchess home"><Logo /></Link><button type="button" className="beta" onClick={() => setSheet('feedback')} aria-label="lrnchess is in beta. Send feedback">Beta</button></div>
        {visible.map((item, index) => {
          const current = item.to === '/' ? path === '/' : path === item.to || path.startsWith(item.to + '/')
          const divide = index > 0 && practice.has(visible[index - 1].id) && !practice.has(item.id)
          return <Fragment key={item.id}>{divide && <span className="rail-divider" aria-hidden="true" />}<Link to={item.to} data-nav={item.id} className={'nav-item' + (phoneNav.has(item.id) ? '' : ' secondary')} aria-current={current ? 'page' : undefined}>
            <span className={'nav-square ' + (navPiece[item.id][0] === 'w' ? 'dark' : 'light')}><img className="nav-piece" src={pieceSrc(prefs.look.pieces, navPiece[item.id])} alt="" width="28" height="28" /></span><span>{t(item.label)}</span>
            {item.id === 'train' && due > 0 && <span className="count" aria-label={due + ' reviews due'}>{due}</span>}
          </Link></Fragment>
        })}
        <button type="button" className="nav-item more-tab" aria-expanded={more} aria-controls="more-menu" aria-current={hidden.some((item) => path.startsWith(item.to)) ? 'page' : undefined} onClick={() => setMore(!more)}>
          <span className="nav-square dark" aria-hidden="true"><Icon name="plus" /></span><span>{t('More')}</span>
        </button>
        <div className="bottom">
          {live !== null && <p className="rail-live" role="status" aria-label={live + (live === 1 ? ' person' : ' people') + ' learning on lrnchess now'}><span className="dot" aria-hidden="true" /><span className="num">{live}</span><small>learning now</small></p>}
          <button type="button" className="nav-item tool feedback-item" onClick={() => setSheet('feedback')}><Icon name="feedback" /><span>{t('Send feedback')}</span></button>
          <button type="button" className="nav-item tool" onClick={() => setSheet('palette')} aria-keyshortcuts="Control+K"><Icon name="search" /><span>{t('Search')}</span><kbd>Ctrl K</kbd></button>
          <button type="button" className="nav-item tool" onClick={() => setSheet('customize')}><Icon name="brush" /><span>{t('Customize')}</span></button>
          <Link to={routes.settings} className="nav-item tool" aria-current={path.startsWith(routes.settings) ? 'page' : undefined}><Icon name="settings" /><span>{t('Settings')}</span></Link>
        </div>
      </nav>}
      {more && <>
        <button type="button" className="more-backdrop" aria-label={t('Close menu')} onClick={() => setMore(false)} />
        <div id="more-menu" className="more-menu" role="menu">
          {hidden.map((item) => <Link key={item.id} to={item.to} role="menuitem" className="more-link" aria-current={path.startsWith(item.to) ? 'page' : undefined}>
            <span className={'nav-square ' + (navPiece[item.id][0] === 'w' ? 'dark' : 'light')}><img className="nav-piece" src={pieceSrc(prefs.look.pieces, navPiece[item.id])} alt="" width="28" height="28" /></span>{t(item.label)}
          </Link>)}
          <button type="button" role="menuitem" className="more-link" onClick={() => { setMore(false); setSheet('palette') }}><span className="nav-square dark"><Icon name="search" /></span>{t('Search')}</button>
        </div>
      </>}
      <main id="main" className="main" tabIndex={-1}>
        {!onboarding && <div className="mobile-top">
          <div className="rail-head"><Link to={routes.home} className="brand" aria-label="lrnchess home"><Logo /></Link><button type="button" className="beta" onClick={() => setSheet('feedback')} aria-label="lrnchess is in beta. Send feedback">Beta</button></div>
          <div className="row" style={{ gap: 0 }}>
            <button className="btn icon quiet" onClick={() => setSheet('feedback')} aria-label={t('Send feedback')}><Icon name="feedback" /></button>
            <button className="btn icon quiet" onClick={() => setSheet('customize')} aria-label={t('Quick customize')}><Icon name="brush" /></button>
            <Link to={routes.settings} className="btn icon quiet" aria-label={t('Settings')}><Icon name="settings" /></Link>
          </div>
        </div>}
        {ready ? <Suspense fallback={<PageLoading />}><Page key={match?.prefix ?? '/'} /></Suspense> : <PageLoading />}
      </main>
    </div>
    {!onboarding && <PageTransition enabled={decorativeMotion(prefs.look.animation) && !prefs.look.performance && prefs.look.pageTransition} pageOf={pageOf} />}
    <BackToTop />
    <Suspense fallback={null}>
      {sheet === 'customize' && <QuickCustomize onClose={close} />}
      {sheet === 'feedback' && <Feedback onClose={close} />}
      {sheet === 'palette' && <CommandPalette onClose={close} actions={[
        { label: 'Send feedback', hint: 'Beta', icon: 'feedback', run: () => setSheet('feedback') },
        { label: 'Quick customize', hint: 'Board, pieces, theme, sound', icon: 'brush', run: () => setSheet('customize') },
      ]} />}
    </Suspense>
  </>
}

function PageLoading() {
  return <div className="page-loading" role="status" aria-live="polite"><span className="sr-only">Loading</span></div>
}

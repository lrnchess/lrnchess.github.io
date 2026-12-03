import { useEffect, useRef, useState } from 'react'
import { browserName } from '../../core/feedback.ts'
import { navItems } from '../../core/prefs.ts'
import type { NavItem } from '../../core/prefs.ts'
import { allEvents, makeBackup, resetData, restoreBackup, setPrefs, usePrefs } from '../../data/store.ts'
import { navigate, routes, useLocation } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { DraftInput, Segmented, Sheet, Toggle } from '../../ui/kit.tsx'
import { Customize } from '../customize/Customize.tsx'
import { CoachEditor, GoalsEditor } from './editors.tsx'
import './settings.css'

const tabs = [
  { id: 'profile', label: 'Profile' }, { id: 'coach', label: 'Coach' }, { id: 'goals', label: 'Goals' }, { id: 'look', label: 'Look and sound' },
  { id: 'navigation', label: 'Navigation' }, { id: 'data', label: 'Your data' }, { id: 'about', label: 'About' },
] as const
type Tab = typeof tabs[number]['id']
const navNames: Record<NavItem, string> = { home: 'Home', play: 'Play', train: 'Train', learn: 'Learn', review: 'Review', analyze: 'Analyze', progress: 'Progress', library: 'Library' }

export default function Settings() {
  const prefs = usePrefs()
  const section = tabs.find((item) => item.id === useLocation().query.get('section'))?.id
  const [tab, setTab] = useState<Tab>(section ?? 'profile')
  useEffect(() => { if (section) setTab(section) }, [section])
  const [confirm, setConfirm] = useState<'learning' | 'factory' | null>(null)
  const [message, setMessage] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')

  function download() {
    const blob = new Blob([JSON.stringify(makeBackup())], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'lrnchess-backup-' + new Date().toISOString().slice(0, 10) + '.json'
    link.click()
    URL.revokeObjectURL(link.href)
    setMessage('Backup saved to your downloads.')
  }
  async function restore(input: File) {
    try {
      const { added, skipped } = await restoreBackup(JSON.parse(await input.text()), mode)
      setMessage('Restored ' + added + ' records' + (skipped ? '; ' + skipped + ' unreadable records were skipped' : '') + '.')
    } catch (error) { setMessage((error as Error).message || 'That file could not be read.') }
  }
  const report = ['lrnchess bug report', 'Version: ' + __APP_VERSION__, 'Browser: ' + browserName(navigator.userAgent), 'Screen: ' + innerWidth + '×' + innerHeight, 'Language: ' + prefs.language,
    'Theme: ' + prefs.look.theme, 'Stored records: ' + allEvents().length, '', 'What happened:', '', 'What I expected:', ''].join('\n')

  return <div className="settings fade-in">
    <h1 className="page-title">Settings</h1>
    <nav className="settings-tabs" aria-label="Settings sections">{tabs.map((item) => <button key={item.id} className="chip" aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>{item.label}</button>)}</nav>
    {tab === 'profile' && <section className="settings-section">
      <label className="field"><span>Your first name (used only for greetings, stored on this device)</span>
        <DraftInput className="input" value={prefs.name} maxLength={30} onCommit={(name) => setPrefs((p) => ({ ...p, name }))} /></label>
      <div className="field"><span>Language</span><Segmented label="Language" value={prefs.language} onChange={(language) => setPrefs((p) => ({ ...p, language }))} options={[{ value: 'en', label: 'English' }, { value: 'pl', label: 'Polski' }]} />
        <small className="faint">Polish covers the interface; lessons and coach explanations are in English for now.</small></div>
      <div className="row"><button className="btn" onClick={() => { setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, done: false, step: 5, tutorialDone: false } })); navigate(routes.welcome) }}><Icon name="learn" />Replay the tutorial</button>
        <button className="btn" onClick={() => { setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, done: false, step: 0 } })); navigate(routes.welcome) }}>Run the welcome again</button></div>
    </section>}
    {tab === 'coach' && <section className="settings-section"><CoachEditor /></section>}
    {tab === 'goals' && <section className="settings-section"><GoalsEditor /></section>}
    {tab === 'look' && <section className="settings-section"><Customize /></section>}
    {tab === 'navigation' && <section className="settings-section">
      <p className="muted">Hide destinations you don’t use. Home always stays.</p>
      {navItems.filter((item) => item !== 'home').map((item) => <Toggle key={item} label={navNames[item]} checked={!prefs.nav.hidden.includes(item)}
        onChange={(on) => setPrefs((p) => ({ ...p, nav: { hidden: on ? p.nav.hidden.filter((x) => x !== item) : [...p.nav.hidden, item] } }))} />)}
    </section>}
    {tab === 'data' && <section className="settings-section">
      <p className="muted">Everything lives in this browser on this device. Nothing is uploaded, and it does not sync to other devices. Back up to move your progress.</p>
      <div className="row"><button className="btn primary" onClick={download}><Icon name="download" />Download backup</button></div>
      <div className="field"><span>Restore a backup</span>
        <Segmented label="Restore mode" value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Merge with current' }, { value: 'replace', label: 'Replace everything' }]} />
        <div className="row"><button className="btn" onClick={() => file.current?.click()}><Icon name="upload" />Choose file</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(event) => { const f = event.target.files?.[0]; if (f) void restore(f); event.target.value = '' }} /></div></div>
      <hr className="hairline" />
      <div className="danger stack" style={{ ['--gap' as string]: '10px' }}>
        <strong>Learning reset</strong><p className="muted">Deletes ratings, history, mastery, games and analysis, then runs placement again. Your coach, goals, look and sound stay.</p>
        <div className="row"><button className="btn" onClick={() => setConfirm('learning')}>Reset learning</button></div>
        <strong>Factory reset</strong><p className="muted">Deletes everything lrnchess stored in this browser, including preferences. Other websites are not touched.</p>
        <div className="row"><button className="btn" onClick={() => setConfirm('factory')}>Factory reset</button></div>
      </div>
      <hr className="hairline" />
      <div className="field"><span>Report a problem</span><p className="faint" style={{ fontSize: '0.88rem' }}>Copy this report and add what happened. It contains no progress data or personal details.</p>
        <textarea className="input" readOnly rows={7} value={report} style={{ padding: 12, fontFamily: 'ui-monospace, monospace', fontSize: '0.85rem' }} />
        <div className="row"><button className="btn small" onClick={() => { void navigator.clipboard?.writeText(report); setMessage('Report copied.') }}>Copy report</button></div></div>
    </section>}
    {tab === 'about' && <section className="settings-section">
      <p>lrnchess is free and single-player. There are no accounts, ads or paid features.</p>
      <p className="muted">Ratings shown here are lrnchess’s own training estimates with uncertainty. They are not FIDE, Chess.com or Lichess ratings, and official titles require official results.</p>
      <ul className="links">
        <li><a href={import.meta.env.BASE_URL + 'stockfish/NOTICE.txt'} target="_blank" rel="noreferrer">Stockfish 19 (GPLv3): notice and source links</a></li>
        <li><a href={import.meta.env.BASE_URL + 'THIRD_PARTY_NOTICES.txt'} target="_blank" rel="noreferrer">Open-source notices</a></li>
        <li><a href={import.meta.env.BASE_URL + 'data/NOTICE.txt'} target="_blank" rel="noreferrer">Puzzle, opening and tablebase data (Lichess, CC0)</a></li>
        <li><a href={import.meta.env.BASE_URL + 'pieces/NOTICE.txt'} target="_blank" rel="noreferrer">Piece set licences</a></li>
        <li><a href={import.meta.env.BASE_URL + 'audio/NOTICE.txt'} target="_blank" rel="noreferrer">Sound licences</a></li>
        <li><a href={import.meta.env.BASE_URL + 'fonts/OFL.txt'} target="_blank" rel="noreferrer">Outfit font (SIL OFL)</a></li>
      </ul>
    </section>}
    {message && <div className="toast" role="status" onAnimationEnd={() => window.setTimeout(() => setMessage(''), 2600)}>{message}</div>}
    {confirm && <Sheet title={confirm === 'learning' ? 'Reset learning?' : 'Factory reset?'} onClose={() => setConfirm(null)}>
      <p className="muted">{confirm === 'learning' ? 'Your ratings, history, mastery, saved games and analysis will be permanently deleted. Customization stays. Download a backup first if you might want them back.'
        : 'Everything lrnchess stored in this browser will be permanently deleted, including your coach and look. This cannot be undone without a backup.'}</p>
      <div className="row" style={{ marginTop: 18 }}><button className="btn" onClick={download}>Download backup first</button><span className="spacer" />
        <button className="btn quiet" onClick={() => setConfirm(null)}>Cancel</button>
        <button className="btn primary" onClick={async () => { const scope = confirm; setConfirm(null); await resetData(scope); navigate(routes.welcome) }}>Delete permanently</button></div>
    </Sheet>}
  </div>
}

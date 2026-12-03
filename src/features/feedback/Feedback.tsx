import { useEffect, useState } from 'react'
import { browserName, emailPayload, feedbackKinds, feedbackReport, isEmail, issueUrl } from '../../core/feedback.ts'
import type { FeedbackKind } from '../../core/feedback.ts'
import { usePrefs } from '../../data/store.ts'
import { useLocation } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { Segmented, Sheet } from '../../ui/kit.tsx'
import './feedback.css'

// Set by the GitHub Pages workflow to "owner/repo"; without it, reports can only be copied.
// Web3Forms access key for the support inbox; without it the email option is hidden.
const mailKey = /^[\w-]{20,}$/.test(import.meta.env.VITE_FEEDBACK_KEY ?? '') ? import.meta.env.VITE_FEEDBACK_KEY as string : ''
const SENT_AT = 'lrnchess:feedback-sent'
const repo = /^[\w.-]+\/[\w.-]+$/.test(import.meta.env.VITE_FEEDBACK_REPO ?? '') ? import.meta.env.VITE_FEEDBACK_REPO as string : ''

/** Grabs one frame of the screen the player picks, with this dialog hidden. Never leaves the device on its own. */
async function captureScreen() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, preferCurrentTab: true } as DisplayMediaStreamOptions)
  document.documentElement.classList.add('feedback-capturing')
  try {
    const video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true, playsInline: true })
    await video.play()
    await new Promise((done) => setTimeout(done, 350))
    const canvas = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight })
    canvas.getContext('2d')!.drawImage(video, 0, 0)
    return await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  } finally {
    stream.getTracks().forEach((track) => track.stop())
    document.documentElement.classList.remove('feedback-capturing')
  }
}

export default function Feedback({ onClose }: { onClose: () => void }) {
  const { look, language } = usePrefs()
  const { path } = useLocation()
  const [kind, setKind] = useState<FeedbackKind>('bug')
  const [summary, setSummary] = useState('')
  const [details, setDetails] = useState('')
  const [position, setPosition] = useState('')
  const [technical, setTechnical] = useState(true)
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null)
  const [status, setStatus] = useState('')
  const [contact, setContact] = useState('')
  const [consent, setConsent] = useState(false)
  const [trap, setTrap] = useState('')
  const [sending, setSending] = useState(false)
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])

  const meta = { page: path, version: __APP_VERSION__, browser: browserName(navigator.userAgent), screen: innerWidth + '×' + innerHeight, theme: look.theme, language }
  const report = feedbackReport({ kind, summary, details, position, technical }, meta)
  const ready = summary.trim().length > 0 || details.trim().length > 0
  const prompt = feedbackKinds.find((item) => item.id === kind)!.prompt

  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); setStatus(done) } catch { setStatus('Copying was blocked by the browser. Select the preview text and copy it by hand.') }
  }
  const capture = async () => {
    try {
      const blob = await captureScreen()
      if (blob) { setShot({ blob, url: URL.createObjectURL(blob) }); setStatus('Screenshot taken. It stays on this device until you attach it yourself.') }
    } catch { setStatus('No screenshot taken.') }
  }
  const send = async () => {
    // One email a minute per browser keeps a stuck button or a bored visitor from flooding the inbox.
    const wait = 60_000 - (Date.now() - Number(localStorage.getItem(SENT_AT) ?? 0))
    if (wait > 0) { setStatus('Please wait ' + Math.ceil(wait / 1000) + ' seconds before sending another report.'); return }
    if (trap) { setStatus('Report sent. Thank you.'); return } // honeypot filled: a bot, so pretend and drop it
    setSending(true); setStatus('Sending…')
    try {
      const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(emailPayload(mailKey, report, contact)) })
      const result = await response.json().catch(() => ({})) as { success?: boolean; message?: string }
      if (!response.ok || !result.success) throw new Error(result.message || 'HTTP ' + response.status)
      localStorage.setItem(SENT_AT, String(Date.now()))
      setStatus('Report sent. Thank you.' + (isEmail(contact.trim()) ? ' Any reply will go to ' + contact.trim() + '.' : '') + (shot ? ' Screenshots cannot be emailed; download it if you want to share it another way.' : ''))
    } catch (failure) {
      setStatus('Sending failed (' + ((failure as Error).message || 'network error') + '). Nothing was lost: copy the report instead' + (repo ? ' or open a GitHub issue.' : '.'))
    } finally { setSending(false) }
  }
  const copyShot = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': shot!.blob })]); setStatus('Screenshot copied. Paste it into the issue or message.') } catch { setStatus('This browser cannot copy images. Use Download instead.') }
  }

  return <Sheet title="Send feedback" onClose={onClose} wide>
    <div className="feedback">
      <p className="muted">lrnchess is in beta, and your notes shape what gets fixed next. Nothing is sent until you press a button below, and you can preview exactly what goes.</p>
      <Segmented label="Feedback type" value={kind} onChange={setKind} options={feedbackKinds.map((item) => ({ value: item.id, label: item.label }))} />
      <label className="field"><span>Summary</span><input className="input" value={summary} maxLength={120} onChange={(event) => setSummary(event.target.value)} placeholder="One line, for example: hint arrow points at the wrong piece" /></label>
      <label className="field"><span>{prompt}</span><textarea className="input" rows={5} value={details} onChange={(event) => setDetails(event.target.value)} /></label>
      {(kind === 'chess' || kind === 'bug') && <label className="field"><span>Position (FEN), puzzle or lesson, if it helps</span><input className="input" value={position} onChange={(event) => setPosition(event.target.value)} /></label>}
      <label className="toggle"><span>Include technical details (page, version, browser, screen, theme, language)</span><input type="checkbox" checked={technical} onChange={(event) => setTechnical(event.target.checked)} /></label>
      <div className="feedback-shot">
        {'getDisplayMedia' in (navigator.mediaDevices ?? {}) && <button type="button" className="btn" onClick={capture}><Icon name="eye" />{shot ? 'Retake screenshot' : 'Take a screenshot'}</button>}
        {shot && <>
          <img src={shot.url} alt="Your screenshot" />
          <a className="btn quiet" href={shot.url} download={'lrnchess-' + kind + '.png'}><Icon name="download" />Download</a>
          {'ClipboardItem' in window && <button type="button" className="btn quiet" onClick={copyShot}>Copy image</button>}
          <button type="button" className="btn quiet" onClick={() => setShot(null)}>Remove</button>
        </>}
      </div>
      {mailKey && <>
        <label className="field"><span>Your email, if you would like a reply (optional)</span><input className="input" type="email" autoComplete="email" value={contact} maxLength={200} onChange={(event) => setContact(event.target.value)} /></label>
        {contact.trim() && !isEmail(contact.trim()) && <p className="bad-text">That email address does not look complete.</p>}
        <label className="feedback-trap" aria-hidden="true">Leave this empty<input tabIndex={-1} autoComplete="off" value={trap} onChange={(event) => setTrap(event.target.value)} /></label>
        <label className="toggle"><span>Email this report to the lrnchess team through Web3Forms, a form delivery service. It sees only what the preview shows{contact.trim() ? ', plus your email' : ''}.</span><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /></label>
      </>}
      <details className="feedback-preview"><summary>Preview exactly what will be shared</summary><pre>{report.title + '\n\n' + report.body}</pre></details>
      <p className="faint">Your ratings, games and saved progress are never included. Screenshots can show anything on your screen, so check them first.{repo && ' GitHub issues are public.'}</p>
      <div className="feedback-actions">
        {mailKey && <button type="button" className="btn primary" disabled={!ready || !consent || sending || (contact.trim() !== '' && !isEmail(contact.trim()))} onClick={() => void send()}>{sending ? 'Sending…' : 'Send report'}</button>}
        {repo && <a className={'btn' + (mailKey ? '' : ' primary') + (ready ? '' : ' disabled')} aria-disabled={!ready} href={ready ? issueUrl(repo, report) : undefined} target="_blank" rel="noreferrer"
          onClick={() => ready && setStatus('GitHub opened in a new tab with your report filled in. It is sent once you submit it there.' + (shot ? ' Paste or attach your screenshot there.' : ''))}>
          Open as a GitHub issue</a>}
        <button type="button" className={'btn' + (repo || mailKey ? '' : ' primary')} disabled={!ready} onClick={() => copy(report.title + '\n\n' + report.body, 'Report copied. Paste it wherever you send feedback; nothing has been sent yet.')}>Copy report</button>
      </div>
      <p className="feedback-status" role="status" aria-live="polite">{ready ? status : 'Write a summary or some details to continue.'}</p>
    </div>
  </Sheet>
}

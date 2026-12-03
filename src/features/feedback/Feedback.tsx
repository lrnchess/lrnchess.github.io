import { useState } from 'react'
import { browserName, emailPayload, feedbackKinds, feedbackReport, isEmail } from '../../core/feedback.ts'
import type { FeedbackKind } from '../../core/feedback.ts'
import { usePrefs } from '../../data/store.ts'
import { useLocation } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { Segmented, Sheet } from '../../ui/kit.tsx'
import './feedback.css'

// Web3Forms access key for the support inbox, set at build time. Without it this copy of the site cannot send.
const mailKey = /^[\w-]{20,}$/.test(import.meta.env.VITE_FEEDBACK_KEY ?? '') ? import.meta.env.VITE_FEEDBACK_KEY as string : ''
const SENT_AT = 'lrnchess:feedback-sent'
const GAP = 60_000

type State = { step: 'writing' } | { step: 'sending' } | { step: 'sent'; replyTo: string } | { step: 'failed'; reason: string }

/** Sends a report privately to the lrnchess inbox through Web3Forms. Success is shown only after the service confirms it. */
export default function Feedback({ onClose }: { onClose: () => void }) {
  const { look, language } = usePrefs()
  const { path } = useLocation()
  const [kind, setKind] = useState<FeedbackKind>('bug')
  const [summary, setSummary] = useState('')
  const [details, setDetails] = useState('')
  const [position, setPosition] = useState('')
  const [technical, setTechnical] = useState(true)
  const [contact, setContact] = useState('')
  const [consent, setConsent] = useState(false)
  const [trap, setTrap] = useState('')
  const [state, setState] = useState<State>({ step: 'writing' })

  const meta = { page: path, version: __APP_VERSION__, browser: browserName(navigator.userAgent), screen: innerWidth + '×' + innerHeight, theme: look.theme, language }
  const report = feedbackReport({ kind, summary, details, position, technical }, meta)
  const written = summary.trim().length > 0 || details.trim().length > 0
  const reply = contact.trim()
  const replyOk = !reply || isEmail(reply)
  const sending = state.step === 'sending'
  const prompt = feedbackKinds.find((item) => item.id === kind)!.prompt

  const send = async () => {
    // One report a minute per browser keeps a double click or a stuck key from flooding the inbox.
    const wait = GAP - (Date.now() - Number(localStorage.getItem(SENT_AT) ?? 0))
    if (wait > 0) { setState({ step: 'failed', reason: 'You sent a report a moment ago. Please wait ' + Math.ceil(wait / 1000) + ' seconds and try again.' }); return }
    // The hidden field is only ever filled by bots; nothing is sent for them.
    if (trap) { setState({ step: 'failed', reason: 'This report could not be sent.' }); return }
    setState({ step: 'sending' })
    try {
      const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(emailPayload(mailKey, report, reply)) })
      const result = await response.json().catch(() => ({})) as { success?: boolean; message?: string }
      if (!response.ok || !result.success) throw new Error(result.message || 'the service answered ' + response.status)
      localStorage.setItem(SENT_AT, String(Date.now()))
      setState({ step: 'sent', replyTo: replyOk ? reply : '' })
    } catch (failure) {
      const offline = !navigator.onLine || failure instanceof TypeError
      setState({ step: 'failed', reason: offline ? 'You seem to be offline. Your report is still here; send it again when you are connected.' : 'It was not sent (' + (failure as Error).message + '). Your report is still here; please try again in a moment.' })
    }
  }
  const again = () => { setSummary(''); setDetails(''); setPosition(''); setState({ step: 'writing' }) }

  if (state.step === 'sent') return <Sheet title="Send feedback" onClose={onClose} wide>
    <div className="feedback-sent" role="status">
      <span className="feedback-seal" aria-hidden="true"><Icon name="check" /></span>
      <h3>Thank you. Your report reached the lrnchess team.</h3>
      <p className="muted">{state.replyTo ? 'If we have a question or a fix, we will write to ' + state.replyTo + '.' : 'You did not leave an email, so we will not reply, but every report is read.'}</p>
      <div className="feedback-actions"><button type="button" className="btn primary" onClick={onClose}>Close</button><button type="button" className="btn" onClick={again}>Send another</button></div>
    </div>
  </Sheet>

  return <Sheet title="Send feedback" onClose={onClose} wide>
    <form className="feedback" aria-busy={sending} onSubmit={(event) => { event.preventDefault(); void send() }}>
      <p className="muted">lrnchess is in beta, and your notes shape what gets fixed next. Reports go privately to the lrnchess team, never to a public page.</p>
      <fieldset disabled={sending}>
        <Segmented label="Feedback type" value={kind} onChange={setKind} options={feedbackKinds.map((item) => ({ value: item.id, label: item.label }))} />
        <label className="field"><span>Summary</span><input className="input" value={summary} maxLength={120} onChange={(event) => setSummary(event.target.value)} placeholder="One line, for example: hint arrow points at the wrong piece" /></label>
        <label className="field"><span>{prompt}</span><textarea className="input" rows={5} value={details} onChange={(event) => setDetails(event.target.value)} /></label>
        {(kind === 'chess' || kind === 'bug') && <label className="field"><span>Position (FEN), puzzle or lesson, if it helps</span><input className="input" value={position} onChange={(event) => setPosition(event.target.value)} spellCheck={false} /></label>}
        <label className="field"><span>Your email, if you would like a reply (optional)</span><input className="input" type="email" autoComplete="email" value={contact} maxLength={200} onChange={(event) => setContact(event.target.value)} aria-invalid={!replyOk} aria-describedby={replyOk ? undefined : 'feedback-email-error'} /></label>
        {!replyOk && <p id="feedback-email-error" className="bad-text">That email address does not look complete.</p>}
        <label className="feedback-trap" aria-hidden="true">Leave this empty<input tabIndex={-1} autoComplete="off" name="nickname" value={trap} onChange={(event) => setTrap(event.target.value)} /></label>
        <label className="toggle"><span>Include technical details (page, version, browser, screen, theme, language)</span><input type="checkbox" checked={technical} onChange={(event) => setTechnical(event.target.checked)} /></label>
        <details className="feedback-preview"><summary>Preview exactly what will be sent</summary><pre>{report.title + '\n\n' + report.body}{reply && replyOk ? '\n\nReply to: ' + reply : ''}</pre></details>
        <label className="toggle consent"><span>Send this report to the lrnchess team. It is delivered by Web3Forms, an email service, and contains only what the preview shows. Your ratings, games and saved progress are never included.</span><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /></label>
      </fieldset>
      {state.step === 'failed' && <p className="feedback-error" role="alert"><Icon name="close" />{state.reason}</p>}
      {!mailKey && <p className="feedback-error" role="alert">Sending is not set up on this copy of lrnchess.</p>}
      <div className="feedback-actions">
        <button type="submit" className={'btn primary' + (sending ? ' is-sending' : '')} disabled={!mailKey || !written || !consent || !replyOk || sending}>
          {sending ? <><span className="spinner" aria-hidden="true" />Sending…</> : state.step === 'failed' ? 'Try again' : 'Send report'}</button>
        {!written ? <small className="faint">Write a summary or some details first.</small> : !consent ? <small className="faint">Tick the box above to send.</small> : null}
      </div>
    </form>
  </Sheet>
}

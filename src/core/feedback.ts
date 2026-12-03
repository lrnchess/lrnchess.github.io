/**
 * Feedback reports. Nothing is sent without the player pressing Send: they copy the report, open a pre-filled GitHub
 * issue, or (when the site has a Web3Forms key) email it after ticking consent. Reports carry only what the player sees in the preview: no ratings, history or
 * saved data, and the page path without its query string.
 */
export const feedbackKinds = [
  { id: 'bug', label: 'Bug', prompt: 'What happened, and what did you expect?' },
  { id: 'idea', label: 'Suggestion', prompt: 'What would make lrnchess better for you?' },
  { id: 'design', label: 'Design', prompt: 'What looks or feels wrong, and where?' },
  { id: 'chess', label: 'Incorrect chess', prompt: 'Which move, lesson or explanation is wrong, and why?' },
] as const
export type FeedbackKind = typeof feedbackKinds[number]['id']

export type FeedbackInput = { kind: FeedbackKind; summary: string; details: string; position?: string; technical: boolean }
export type FeedbackMeta = { page: string; version: string; browser: string; screen: string; theme: string; language: string }

/** GitHub accepts issue URLs up to about 8 kB; long details are cut so the link always opens. */
export const MAX_DETAILS = 4000

export function feedbackReport(input: FeedbackInput, meta: FeedbackMeta) {
  const kind = feedbackKinds.find((item) => item.id === input.kind)!
  const details = input.details.trim().slice(0, MAX_DETAILS)
  const lines = ['**Type:** ' + kind.label, '', details || '(no details)']
  if (input.position?.trim()) lines.push('', '**Position or puzzle:** `' + input.position.trim().replace(/`/g, '') + '`')
  if (input.technical) lines.push('', '**Technical details**', '- Page: ' + meta.page.split(/[?#]/)[0], '- Version: ' + meta.version,
    '- Browser: ' + meta.browser, '- Screen: ' + meta.screen, '- Theme: ' + meta.theme, '- Language: ' + meta.language)
  return { title: '[' + kind.label + '] ' + (input.summary.trim() || 'Feedback').slice(0, 120), body: lines.join('\n') }
}

export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)

/** Web3Forms body. The key is public by design: it can only deliver mail to the inbox it was made for. */
export const emailPayload = (key: string, report: { title: string; body: string }, contact: string) => ({
  access_key: key, subject: 'lrnchess feedback: ' + report.title, from_name: 'lrnchess feedback', message: report.body,
  ...(isEmail(contact.trim()) ? { email: contact.trim(), replyto: contact.trim() } : {}),
  botcheck: '',
})

export const issueUrl = (repo: string, report: { title: string; body: string }) =>
  'https://github.com/' + repo + '/issues/new?' + new URLSearchParams({ title: report.title, body: report.body }).toString()

/** Browser family and major version only, never the full user-agent string. */
export function browserName(ua: string) {
  // Order matters: Edge and Opera also claim to be Chrome, and Chrome claims to be Safari.
  const match = ['Edg', 'OPR', 'Firefox', 'Chrome', 'Version'].map((name) => new RegExp('(' + name + ')/(\\d+)').exec(ua)).find(Boolean)
  const name = match ? ({ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' } as Record<string, string>)[match[1]] ?? match[1] : 'Unknown browser'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown OS'
  return name + (match ? ' ' + match[2] : '') + ' on ' + os
}

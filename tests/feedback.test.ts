import assert from 'node:assert/strict'
import test from 'node:test'
import { emailPayload, isEmail, browserName, feedbackReport, issueUrl, MAX_DETAILS } from '../src/core/feedback.ts'

const meta = { page: '/train/puzzles?id=abc#x', version: '0.1.0+abc1234', browser: 'Chrome 140 on Windows', screen: '1280×800', theme: 'obsidian', language: 'en' }

test('report keeps the path without query, and leaves technical details out when unticked', () => {
  const with_ = feedbackReport({ kind: 'bug', summary: ' Board froze ', details: 'It froze.', technical: true }, meta)
  assert.equal(with_.title, '[Bug] Board froze')
  assert.match(with_.body, /Page: \/train\/puzzles\n/)
  assert.doesNotMatch(with_.body, /id=abc/)
  const without = feedbackReport({ kind: 'chess', summary: '', details: '', position: 'puzzle `00sHx`', technical: false }, meta)
  assert.equal(without.title, '[Incorrect chess] Feedback')
  assert.doesNotMatch(without.body, /Version|Browser/)
  assert.match(without.body, /`puzzle 00sHx`/)
})

test('long details are cut so the issue link stays openable', () => {
  const report = feedbackReport({ kind: 'idea', summary: 'x', details: 'é'.repeat(20000), technical: true }, meta)
  assert.ok(report.body.length < MAX_DETAILS + 400)
  assert.ok(issueUrl('someone/lrnchess', report).length < 8192 * 4)
  assert.ok(issueUrl('someone/lrnchess', report).startsWith('https://github.com/someone/lrnchess/issues/new?title='))
})

test('browser name never includes the full user agent', () => {
  assert.equal(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'), 'Edge 140 on Windows')
  assert.equal(browserName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari 18 on iOS')
  assert.equal(browserName('weird'), 'Unknown browser on unknown OS')
})

test('email payload carries the report and only a valid reply address', () => {
  const report = { title: '[Bug] x', body: 'details' }
  const plain = emailPayload('k'.repeat(36), report, 'not an email')
  assert.equal(plain.message, 'details'); assert.equal('email' in plain, false); assert.equal(plain.botcheck, '')
  assert.equal(emailPayload('k'.repeat(36), report, ' a@b.co ').replyto, 'a@b.co')
  assert.equal(isEmail('a@b'), false); assert.equal(isEmail('ab@cde'), false); assert.equal(isEmail('a b@c.de'), false); assert.equal(isEmail('sam@mail.de'), true)
})

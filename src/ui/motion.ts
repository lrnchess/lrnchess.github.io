import type { Prefs } from '../core/prefs.ts'

/** Whether decorative, scripted motion (replays, count-ups) should run. "Full" overrides the device's reduced-motion request. */
export function decorativeMotion(animation: Prefs['look']['animation']) {
  if (animation === 'full') return true
  if (animation !== 'system') return false
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

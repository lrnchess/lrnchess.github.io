import assert from 'node:assert/strict'
import test from 'node:test'
import { arrowPath } from '../src/chess/arrows.ts'

const nums = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number)

test('straight arrow: head tip stops 8 units short of the target centre, shaft runs into the head', () => {
  const { shaft, head } = arrowPath([50, 750], [50, 350], false)
  assert.deepEqual(nums(head).slice(0, 2), [50, 358])
  const s = nums(shaft)
  assert.deepEqual(s.slice(0, 2), [50, 726])
  assert.ok(Math.abs(s.at(-1)! - 396) < 1e-9)
  assert.doesNotMatch(shaft, /Q/)
})

test('knight arrow runs the long leg first and turns through a rounded corner', () => {
  const { shaft, head } = arrowPath([150, 750], [250, 550], true) // b1 to c3
  assert.match(shaft, /Q150 550/)
  const tip = nums(head).slice(0, 2)
  assert.ok(Math.abs(tip[0] - 242) < 1e-9 && Math.abs(tip[1] - 550) < 1e-9)
})

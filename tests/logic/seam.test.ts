import { expect, test } from 'vitest'
import { seamRepeats } from '../../src/logic/seam'

test('ミシン目は 22.8 cm ごとに繰り返す', () => {
  expect(seamRepeats(0)).toBe(0)
  expect(seamRepeats(0.228)).toBeCloseTo(1, 10)
  expect(seamRepeats(10.12) - seamRepeats(10.12 - 0.228)).toBeCloseTo(1, 10)
})

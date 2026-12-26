import { expect, test } from 'vitest'
import { formatReport } from '../../src/view/debugLabel'

test('fps、最も長いフレーム、物理計算の時間、計算中の行の数を 2 行で示す', () => {
  expect(formatReport({ fps: 59.7, slowest: 17.4, physics: 1.234 }, 80)).toBe('60 fps 最長 17 ms\n物理 1.23 ms 80 行')
})

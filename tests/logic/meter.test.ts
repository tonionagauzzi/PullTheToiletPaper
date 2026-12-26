import { expect, test } from 'vitest'
import { FrameMeter } from '../../src/logic/meter'

function run(meter: FrameMeter, from: number, interval: number, frames: number, physics = 1) {
  return Array.from({ length: frames }, (_, i) => meter.record(from + i * interval, physics)).filter((report) => report !== null)
}

test('0.5 秒ごとに、fps、最も長いフレーム、物理計算の平均を返す', () => {
  const reports = run(new FrameMeter(), 0, 20, 51, 1.5)
  expect(reports).toHaveLength(2)
  expect(reports[0].fps).toBeCloseTo(50, 6)
  expect(reports[0].slowest).toBeCloseTo(20, 6)
  expect(reports[0].physics).toBeCloseTo(1.5, 6)
})

test('描画が止まっていた時間は数えない', () => {
  const meter = new FrameMeter()
  run(meter, 0, 20, 11)
  meter.pause()
  const reports = run(meter, 60_000, 20, 16)
  expect(reports).toHaveLength(1)
  expect(reports[0].fps).toBeCloseTo(50, 6)
  expect(reports[0].slowest).toBeCloseTo(20, 6)
})

test('ばらついた値から平均と最大を求め、次の集計に持ち越さない', () => {
  const meter = new FrameMeter()
  expect(meter.record(1000, 9)).toBeNull()
  expect(meter.record(1100, 1)).toBeNull()
  expect(meter.record(1400, 2)).toBeNull()
  expect(meter.record(1500, 6)).toEqual({ fps: 6, slowest: 300, physics: 3 })
  expect(meter.record(1750, 1)).toBeNull()
  expect(meter.record(2000, 1)).toEqual({ fps: 4, slowest: 250, physics: 1 })
})

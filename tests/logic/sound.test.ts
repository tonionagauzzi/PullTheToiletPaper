import { expect, test } from 'vitest'
import type { Paper } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'
import { fillNoise, PullMonitor, rubFrequencyAt, rubVolumeAt } from '../../src/logic/sound'

function pull(feed: number, steps: number, frames: number, from = 10) {
  const monitor = new PullMonitor()
  const turns: number[] = []
  let remaining = from
  for (let frame = 1; frame <= frames; frame++) {
    remaining = Math.max(0, from - feed * steps * frame)
    monitor.advance(remaining, steps)
    if (monitor.turned) turns.push(frame * steps)
  }
  return { monitor, turns, remaining }
}

test('こすれる音は、止まっていれば無音で、速いほど大きく高くなり、2.5 m/s で上限に達する', () => {
  expect(rubVolumeAt(0)).toBe(0)
  expect(rubFrequencyAt(0)).toBe(900)
  const speeds = [0, 0.05, 0.2, 0.5, 1, 2, 2.5]
  for (let i = 1; i < speeds.length; i++) {
    expect(rubVolumeAt(speeds[i])).toBeGreaterThan(rubVolumeAt(speeds[i - 1]))
    expect(rubFrequencyAt(speeds[i])).toBeGreaterThan(rubFrequencyAt(speeds[i - 1]))
  }
  for (const speed of [2.5, 3.96, 1000]) {
    expect(rubVolumeAt(speed)).toBeCloseTo(0.25, 10)
    expect(rubFrequencyAt(speed)).toBeCloseTo(3200, 10)
  }
})

test('0.625 m/s では、音量は上限の半分の 0.125、周波数は 1475 Hz になる', () => {
  expect(rubVolumeAt(0.625)).toBeCloseTo(0.125, 10)
  expect(rubFrequencyAt(0.625)).toBeCloseTo(1475, 10)
})

test('雑音は、渡した乱数を -1 から 1 に広げて並べる', () => {
  const values = [0, 0.25, 0.5, 0.75]
  const samples = new Float32Array(4)
  fillNoise(samples, () => values.shift()!)
  expect([...samples]).toEqual([-1, -0.5, 0, 0.5])
})

test.each([1, 2, 5])('1 フレームの刻みが %d 回でも、同じ速さになる', (steps) => {
  expect(pull(1 / 120, steps, 6).monitor.speed).toBeCloseTo(1, 5)
})

test('指の位置が 1 フレームおきに届いても、速さは揺れない', () => {
  const monitor = new PullMonitor()
  for (let frame = 1; frame <= 30; frame++) {
    monitor.advance(10 - Math.ceil(frame / 2) / 60, 1)
    if (frame >= 6) expect(monitor.speed).toBeCloseTo(1, 5)
  }
})

test('紙が止まると、0.05 秒でちょうど 0 になる', () => {
  const { monitor, remaining } = pull(0.01, 2, 5)
  monitor.advance(remaining, 4)
  expect(monitor.speed).toBeGreaterThan(0)
  monitor.advance(remaining, 2)
  expect(monitor.speed).toBe(0)
})

test('4 分の 1 回転ごとに 1 回、出し切るまでに 169 回鳴り、細いロールほど間隔が短い', () => {
  const { turns } = pull(0.002, 1, 5000)
  expect(turns).toHaveLength(169)
  expect(turns[0]).toBe(44)
  expect(turns[1] - turns[0]).toBeGreaterThan(40)
  expect(turns.at(-1)! - turns.at(-2)!).toBeLessThan(18)
})

test.each([1, 2, 4, 5])('最大の速さで出し切っても、1 秒に 30 回までしか鳴らない。1 フレームに %d 刻み', (steps) => {
  const { turns } = pull(0.033, steps, Math.ceil(304 / steps))
  for (let i = 1; i < turns.length; i++) expect(turns[i] - turns[i - 1]).toBeGreaterThanOrEqual(4)
  expect(turns.length).toBeGreaterThan(50)
  expect(turns.length).toBeLessThanOrEqual(76)
})

test('上限で待たせた音は、紙が止まってからでも 1/30 秒以内に 1 回だけ鳴る', () => {
  const late = Array.from({ length: 20 }, (_, i) => {
    const { monitor, remaining } = pull(0.033, 1, i + 1, 1)
    return Array.from({ length: 20 }, () => {
      monitor.advance(remaining, 1)
      return monitor.turned
    })
  })
  expect(late.some((turned) => turned.includes(true))).toBe(true)
  for (const turned of late) {
    expect(turned.filter(Boolean).length).toBeLessThanOrEqual(1)
    expect(turned.slice(3)).not.toContain(true)
  }
})

test('記録を消すと、速さも待たせた音も残らず、次に引いた分から普段どおりに求める', () => {
  const pending = Array.from({ length: 20 }, (_, i) => {
    const { monitor, remaining } = pull(0.033, 1, i + 1, 1)
    expect(monitor.speed).toBeGreaterThan(0)
    monitor.clear()
    expect(monitor).toMatchObject({ speed: 0, turned: false })
    for (let step = 0; step < 20; step++) {
      monitor.advance(remaining, 1)
      expect(monitor).toMatchObject({ speed: 0, turned: false })
    }
    return { monitor, remaining }
  })
  const { monitor, remaining } = pending[0]
  let turns = 0
  for (let step = 1; step <= 30; step++) {
    monitor.advance(remaining - step / 120, 1)
    if (monitor.turned) turns++
  }
  expect(monitor.speed).toBeCloseTo(1, 5)
  expect(turns).toBeGreaterThan(0)
})

test('出し切ったあとと新しいロールに戻るときは鳴らず、次のロールは最初と同じ時機に鳴る', () => {
  const paper: Paper = { settled: true, grab() {}, demand: () => 1, advance() {}, reset() {} }
  const session = new Session(paper)
  const monitor = new PullMonitor()
  const frames = (count: number) =>
    Array.from({ length: count }, () => {
      session.advance(2)
      monitor.advance(session.remaining, 2)
      return { speed: monitor.speed, turned: monitor.turned }
    })
  session.grab({ x: 0, y: 0.3, z: 0.055 })
  const first = frames(152)
  expect(session.state).toBe('empty')
  frames(2)
  const silent = frames(93)
  expect(session).toMatchObject({ state: 'ready', remaining: 10 })
  expect(silent.every(({ speed, turned }) => speed === 0 && !turned)).toBe(true)
  session.grab({ x: 0, y: 0.3, z: 0.055 })
  expect(frames(152)).toEqual(first)
})

import { describe, expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import { FrameLoop, Stepper } from '../../src/logic/frame'
import { Session } from '../../src/logic/session'

describe('経過時間を刻みに分ける', () => {
  test('60 fps では 1 フレームに 2 回進める', () => {
    const stepper = new Stepper()
    expect([1, 2, 3].map(() => stepper.advance(1 / 60))).toEqual([2, 2, 2])
  })

  test('端数を持ち越すので、8 ms 間隔でも 1 秒でほぼ 120 回になる', () => {
    const stepper = new Stepper()
    let steps = 0
    for (let i = 0; i < 125; i++) steps += stepper.advance(0.008)
    expect(Math.abs(steps - 120)).toBeLessThanOrEqual(1)
  })

  test('長く間が空いても 5 回までとし、残りは捨てる', () => {
    const stepper = new Stepper()
    expect(stepper.advance(3)).toBe(5)
    expect(stepper.advance(0)).toBe(0)
  })
})

test.each([8, 16, 1000 / 60, 33])('%d ms 間隔でも、出た長さは約 0.377 m になる', (interval) => {
  const session = new Session(new Cloth())
  const stepper = new Stepper()
  const duration = 0.528
  session.grab({ x: 0, y: 0.3, z: 0.055 })
  for (let time = 0; time < duration - 1e-9; ) {
    time += interval / 1000
    session.moveHand({ x: 0, y: 0.3 - 0.5 * Math.min(time, duration), z: 0.055 })
    session.advance(stepper.advance(interval / 1000))
  }
  expect(session.pulled).toBeCloseTo(0.264, 3)
  session.release(false)
  for (let i = 0; i < 200; i++) session.advance(stepper.advance(interval / 1000))
  expect(session.state).toBe('ready')
  expect(Math.abs(session.pulled - 0.3767)).toBeLessThan(0.012)
})

describe('描画のループ', () => {
  function setup(onFrame: (steps: number, resumed: boolean) => boolean) {
    const pending = new Map<number, (time: number) => void>()
    let nextId = 1
    const loop = new FrameLoop(
      (callback) => {
        pending.set(nextId, callback)
        return nextId++
      },
      (id) => pending.delete(id),
      onFrame,
    )
    const tick = (time: number) => {
      const callbacks = [...pending.values()]
      pending.clear()
      for (const callback of callbacks) callback(time)
    }
    return { loop, pending, tick }
  }

  test('最初のフレームは 0 回、次からは経過時間の分だけ進める', () => {
    const steps: number[] = []
    const { loop, tick } = setup((count) => steps.push(count) > 0)
    loop.wake()
    tick(5000)
    tick(5020)
    expect(steps).toEqual([0, 2])
  })

  test('false を返すと止まり、wake で再開する', () => {
    const { loop, pending, tick } = setup(() => false)
    loop.wake()
    tick(0)
    expect(pending.size).toBe(0)
    loop.wake()
    expect(pending.size).toBe(1)
  })

  test('続けて wake を呼んでも、二重に動かない', () => {
    const { loop, pending } = setup(() => true)
    loop.wake()
    loop.wake()
    expect(pending.size).toBe(1)
  })

  test('wake の直後のフレームだけ、再開したことを伝える', () => {
    const frames: boolean[] = []
    const { loop, tick } = setup((_, resumed) => frames.push(resumed) > 0)
    loop.wake()
    tick(0)
    tick(1)
    loop.sleep()
    loop.wake()
    tick(60000)
    expect(frames).toEqual([true, false, true])
  })

  test('隠れている間に経過した時間は捨てる', () => {
    const steps: number[] = []
    const { loop, pending, tick } = setup((count) => steps.push(count) > 0)
    loop.wake()
    tick(0)
    loop.sleep()
    expect(pending.size).toBe(0)
    loop.wake()
    tick(60000)
    expect(steps).toEqual([0, 0])
  })
})

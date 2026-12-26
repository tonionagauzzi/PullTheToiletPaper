import { describe, expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import type { Vec3 } from '../../src/logic/paper'
import { radiusAt } from '../../src/logic/roll'
import type { Session } from '../../src/logic/session'
import { PullMonitor } from '../../src/logic/sound'
import { expectOutsideObstacles, feed, hang, rest, startSession, stretchOf, surfaceOf } from './clothHelpers'

const TOP = 0.49

// 画面でなぞる指と同じ、下へ行くほど手前に出る平面の上を動かす
function handAt(from: Vec3, y: number): Vec3 {
  return { x: 0, y, z: from.z - Math.tan(Math.PI / 18) * (y - from.y) }
}

function hold(remaining: number, row: number) {
  const cloth = new Cloth()
  feed(cloth, 10, remaining, 0.02)
  if (remaining < 10) rest(cloth, remaining, 300)
  const from = cloth.rows()[row]
  cloth.grab(from)
  let last = from.y
  const moveTo = (y: number, steps: number, onStep = () => {}) => {
    const start = last
    for (let step = 1; step <= steps; step++) {
      last = start + ((y - start) * step) / steps
      cloth.advance({ feed: 0, remaining, hand: handAt(from, last) })
      onStep()
    }
  }
  return { cloth, from, moveTo }
}

function lift({ cloth, session }: { cloth: Cloth; session: Session }, row: number) {
  const from = cloth.rows()[row]
  session.grab(from)
  let last = from.y
  const moveTo = (y: number, steps: number, onStep = () => {}) => {
    const start = last
    for (let step = 1; step <= steps; step++) {
      last = start + ((y - start) * step) / steps
      session.moveHand(handAt(from, last))
      session.advance(1)
      onStep()
    }
  }
  return { from, moveTo }
}

const degrees = (cloth: Cloth) => (cloth.exitAngle * 180) / Math.PI

describe('紙の離れる所', () => {
  test('手がロールの中心より上に出ない間は、紙は手前から出る', () => {
    const { cloth, moveTo } = hold(10, 5)
    moveTo(0.36, 120, () => expect(cloth.exitAngle).toBe(0))
    moveTo(0.1, 60, () => expect(cloth.exitAngle).toBe(0))
  })

  test.each([
    [0.38, 21],
    [0.4, 45],
    [0.42, 95],
    [0.44, 120],
    [TOP, 147],
  ])('手の高さを %d m で止めると、手前から %d 度の所に落ち着く', (y, angle) => {
    const started = startSession()
    const { moveTo } = lift(started, 5)
    moveTo(y, 60)
    moveTo(y, 120)
    expect(Math.abs(degrees(started.cloth) - angle)).toBeLessThan(2)
  })

  test.each([10, 5, 0.1])('残り %d m で手をロールより上へ上げると、紙はロールに接する所から手へ向かう', (remaining) => {
    const { cloth, from, moveTo } = hold(remaining, 6)
    moveTo(TOP, 60)
    moveTo(TOP, 180)
    const [, y, z] = surfaceOf(cloth).at(0, 2)
    const [outwardY, outwardZ] = [Math.sin(cloth.exitAngle), Math.cos(cloth.exitAngle)]
    expect(cloth.exitAngle).toBeGreaterThan(Math.PI / 2)
    expect(cloth.exitAngle).toBeLessThan(Math.PI)
    expect(y).toBeCloseTo(0.36 + radiusAt(remaining) * outwardY, 6)
    expect(z).toBeCloseTo(radiusAt(remaining) * outwardZ, 6)
    const surface = radiusAt(remaining) + 0.002
    const hand = handAt(from, TOP)
    expect((hand.y - 0.36) * outwardY + Math.max(0, hand.z) * outwardZ).toBeCloseTo(surface, 4)
  })

  test('ロールの手前に離れた手が中心の高さをわずかに越えても、出口は大きく動かない', () => {
    const { cloth } = hold(9.7, 12)
    for (const y of [0.359, 0.361, 0.363]) {
      for (let step = 0; step < 60; step++) cloth.advance({ feed: 0, remaining: 9.7, hand: { x: 0, y, z: 0.2 } })
      expect(degrees(cloth)).toBeLessThan(5)
    }
  })

  test('持ち上げて張った紙は、ロールの表面にある上端から手まで、伸びも曲がりもしない', () => {
    const { cloth, moveTo } = hold(10, 5)
    moveTo(TOP, 60)
    moveTo(TOP, 120)
    const { at } = surfaceOf(cloth)
    const [exit, held] = [at(0, 2), at(6, 2)]
    expect(Math.hypot(held[1] - exit[1], held[2] - exit[2])).toBeCloseTo(0.1, 2)
    expect(stretchOf(cloth)).toBeLessThan(0.03)
    // 最初の状態では、最初の行がちょうど出口にある
    at(1, 2).forEach((value, axis) => expect(value).toBeCloseTo(exit[axis], 4))
    for (let line = 2; line < 6; line++) {
      const ratio = (line - 1) / 5
      const [, y, z] = at(line, 2)
      expect(Math.hypot(y - exit[1] - (held[1] - exit[1]) * ratio, z - exit[2] - (held[2] - exit[2]) * ratio)).toBeLessThan(0.003)
    }
  })

  test('持ち上げたまま引くと、紙は動いた出口から続けて出て、伸びも跳ねもしない', () => {
    const started = startSession()
    const { cloth, session } = started
    const { moveTo } = lift(started, 5)
    moveTo(TOP, 60)
    moveTo(TOP, 120)
    const rows = cloth.rowCount
    let before = cloth.rows()
    moveTo(TOP + 0.2, 120, () => {
      const after = cloth.rows()
      const added = after.length - before.length
      for (let row = 0; row < 5; row++) {
        const [from, to] = [before[row], after[row + added]]
        expect(Math.hypot(to.y - from.y, to.z - from.z)).toBeLessThan(0.0025)
      }
      before = after
      expect(stretchOf(cloth)).toBeLessThan(0.05)
      const [exit, first, second] = [0, 1, 2].map((line) => surfaceOf(cloth).at(line, 2))
      const along = (point: number[]) => Math.hypot(point[1] - exit[1], point[2] - exit[2])
      expect(along(first)).toBeLessThan(along(second))
    })
    expect(cloth.rowCount).toBeGreaterThan(rows + 5)
    expect(session.pulled).toBeGreaterThan(0.15)
  })

  test('手をゆっくり上げると、下がることも飛ぶこともなく、ロールの上へ移る', () => {
    const { cloth, moveTo } = hold(9.7, 8)
    let previous = 0
    moveTo(TOP, 360, () => {
      expect(cloth.exitAngle).toBeGreaterThanOrEqual(previous - 1e-9)
      expect(cloth.exitAngle - previous).toBeLessThan(0.1)
      previous = cloth.exitAngle
    })
    expect(previous).toBeGreaterThan(2)
  })

  test('手を一瞬で上げても 1 刻みでは移りきらず、下ろすときは上げるときより速く戻る', () => {
    const { cloth, from, moveTo } = hold(9.7, 8)
    const stepsTo = (y: number, reached: () => boolean) => {
      let steps = 0
      while (!reached() && steps < 240) {
        moveTo(y, 1)
        steps++
      }
      return steps
    }
    const up = stepsTo(TOP, () => degrees(cloth) > 100)
    moveTo(TOP, 120)
    const down = stepsTo(from.y, () => degrees(cloth) < 47)
    expect(up).toBeGreaterThan(3)
    expect(down).toBeGreaterThan(1)
    expect(down).toBeLessThan(up)
  })
})

describe('持ち上げて下ろす', () => {
  // 座標を 32 ビットで持つので、触れて離すだけでも、行によってはごくわずかに紙が出る
  const pulledByTouch = (row: number) => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[row])
    session.advance(120)
    session.release(false)
    return session.pulled
  }

  describe.each([1, 12, 60, 240])('新しいロールで %d 刻みで上げて下ろす', (steps) => {
    test.each([
      [1, 0.4],
      [2, 0.4],
      [3, 0.43],
      [4, 0.45],
      [5, 0.46],
      [6, TOP],
    ])('%d 行目を紙が張らない %d m まで上げても、出る紙は触れて離すだけのときと変わらない', (row, top) => {
      const started = startSession()
      const { cloth, session } = started
      const { from, moveTo } = lift(started, row)
      const check = () => expectOutsideObstacles(cloth, session.remaining)
      moveTo(top, steps, check)
      moveTo(top, 60, check)
      expect(cloth.exitAngle).toBeGreaterThan(0.5)
      moveTo(from.y, steps, check)
      moveTo(from.y, 60, check)
      expect(cloth.exitAngle).toBe(0)
      session.release(false)
      expect(Math.abs(session.pulled - pulledByTouch(row))).toBeLessThan(1e-9)
    })
  })

  test.each([1, 3, 4])('丸め誤差の出ない %d 行目では、上げて下ろしてもロールは手つかずのまま', (row) => {
    const started = startSession()
    const { from, moveTo } = lift(started, row)
    moveTo(0.4, 30)
    moveTo(from.y, 30)
    started.session.release(false)
    expect(started.session.remaining).toBe(10)
    expect(started.session.fresh).toBe(true)
  })

  test.each([1, 12, 60, 240])('長く垂れた紙を %d 刻みで上げて下ろしても、紙は出ず、音も鳴らない', (steps) => {
    const started = hang()
    const { cloth, session } = started
    const monitor = new PullMonitor()
    monitor.advance(session.remaining, 1)
    monitor.clear()
    const before = session.remaining
    const { from, moveTo } = lift(started, 16)
    const check = () => {
      monitor.advance(session.remaining, 1)
      expect(session.remaining).toBe(before)
      expect(monitor.speed).toBe(0)
      expect(monitor.turned).toBe(false)
      expectOutsideObstacles(cloth, session.remaining)
    }
    moveTo(TOP, steps, check)
    moveTo(TOP, 60, check)
    moveTo(from.y, steps, check)
    moveTo(from.y, 60, check)
  })

  test('持ち上げて紙が張ったあとは、上げた分だけ紙が出る', () => {
    const started = startSession()
    const { from, moveTo } = lift(started, 3)
    moveTo(TOP, 60)
    moveTo(TOP, 60)
    const surface = radiusAt(started.session.remaining) + 0.002
    const hand = handAt(from, TOP)
    expect(started.session.pulled).toBeCloseTo(Math.sqrt((TOP - 0.36) ** 2 + hand.z ** 2 - surface ** 2) - 0.06, 4)
  })

  test.each([
    [2, 16, 8],
    [0.3, 12, 10],
    [0.3, 25, 3],
    [0.3, 20, 14],
    [0.3, 6, 5],
  ])('残り %d m で %d 行目をつかんで上げ、%d 刻みで下ろしても、行の間隔が 5 割を超えて伸びない', (remaining, row, steps) => {
    const { cloth, from, moveTo } = hold(remaining, row)
    moveTo(TOP, steps)
    moveTo(TOP, 180)
    const check = () => expect(stretchOf(cloth)).toBeLessThan(0.5)
    moveTo(from.y, steps, check)
    moveTo(from.y, 60, check)
  })
})

describe('ロールの奥', () => {
  test.each([9.7, 2, 0.3])('残り %d m で持ち上げている間、出口より奥へ行くのは出口から手までの紙だけで、出口の奥行きまでに収まる', (remaining) => {
    const { cloth, from, moveTo } = hold(remaining, 8)
    let behind = 0
    const check = () => {
      expectOutsideObstacles(cloth, remaining)
      const { at, lines, columns } = surfaceOf(cloth)
      const exit = (radiusAt(remaining) + 0.002) * Math.cos(cloth.exitAngle)
      const held = 9
      const tooDeep: number[][] = []
      for (let line = 1; line < lines; line++) {
        for (let c = 0; c < columns; c++) {
          const [, y, z] = at(line, c)
          if (y <= 0.36) continue
          if (!(z > (line < held ? Math.min(0, exit) : 0) - 1e-6)) tooDeep.push([line, c, z])
          if (z < -0.01) behind++
        }
      }
      expect(tooDeep).toEqual([])
    }
    moveTo(TOP, 30, check)
    moveTo(TOP, 120, check)
    moveTo(from.y, 30, check)
    expect(behind).toBeGreaterThan(0)
  })

  test.each([[2, 16], [0.3, 16], [0.1, 16], [9.5, 20]])('残り %d m で %d 行目をつかんで速く持ち上げても、余った紙はロールの裏ではなく手前にたるむ', (remaining, row) => {
    const { cloth, moveTo } = hold(remaining, row)
    moveTo(TOP, 5)
    moveTo(TOP, 200)
    const between = cloth.rows().slice(0, row)
    for (const { y, z } of between) if (y < 0.355) expect(z).toBeGreaterThan(-0.01)
  })
})

describe('持ち上げたまま終わる', () => {
  test.each([9.7, 0.3])('残り %d m で離すと、紙はロールの手前へ落ち、出口も手前に戻ってから静かになる', (remaining) => {
    const { cloth, moveTo } = hold(remaining, 8)
    moveTo(TOP, 40)
    moveTo(TOP, 60)
    let steps = 0
    for (; steps < 1200 && !cloth.settled; steps++) {
      rest(cloth, remaining, 1)
      expectOutsideObstacles(cloth, remaining)
    }
    expect(cloth.settled).toBe(true)
    expect(cloth.exitAngle).toBe(0)
    for (const { y, z } of cloth.rows()) {
      expect(y).toBeLessThan(0.361)
      expect(z).toBeGreaterThan(0)
    }
  })

  test('持ち上げている途中で最初の状態に戻すと、出口も紙も最初の形になる', () => {
    const { cloth, moveTo } = hold(9.7, 8)
    moveTo(TOP, 60)
    expect(cloth.exitAngle).toBeGreaterThan(1)
    cloth.reset()
    expect(cloth.exitAngle).toBe(0)
    expect(cloth.settled).toBe(true)
    expect(surfaceOf(cloth).all).toEqual(surfaceOf(new Cloth()).all)
  })

  test('持ち上げたまま出し切ると、芯だけになって出口は手前に戻り、紙は手に付いて垂れ、離すと落ちる', () => {
    const { cloth, from, moveTo } = hold(0.02, 5)
    moveTo(TOP, 60)
    expect(cloth.exitAngle).toBeGreaterThan(2)
    const hand = handAt(from, TOP)
    for (let step = 0; step < 120; step++) {
      cloth.advance({ feed: step === 0 ? 0.02 : 0, remaining: 0, hand })
      expectOutsideObstacles(cloth, 0)
    }
    expect(cloth.exitAngle).toBe(0)
    expect(Math.max(...surfaceOf(cloth).all.map(([, y]) => y))).toBeGreaterThan(0.45)
    rest(cloth, 0, 90)
    expect(Math.max(...surfaceOf(cloth).all.map(([, y]) => y))).toBeLessThan(0)
  })
})

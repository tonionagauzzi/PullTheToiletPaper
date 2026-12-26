import { describe, expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import type { Vec3 } from '../../src/logic/paper'
import type { Session } from '../../src/logic/session'
import { expectOutsideObstacles, feed, hang, rest, startSession, stretchOf, surfaceOf } from './clothHelpers'

function pullAll(session: Session, onStep: () => void): void {
  const finished = () => session.state === 'empty'
  while (!finished()) {
    session.grab({ x: 0, y: 0.36, z: 0.057 })
    session.moveHand({ x: 0, y: -0.44, z: 0.19 })
    for (let step = 0; step < 26 && !finished(); step++) {
      session.advance(1)
      onStep()
    }
    session.release(false)
  }
}

describe('つかむ', () => {
  const grabbed = (row = 3) => {
    const cloth = new Cloth()
    const point = cloth.rows()[row]
    cloth.grab(point)
    return { cloth, point }
  }

  test('つかんだ点から動かなければ何も求めず、下へ動かした分だけ求める', () => {
    const { cloth, point } = grabbed()
    expect(cloth.demand(point)).toBeCloseTo(0, 6)
    expect(cloth.demand({ ...point, y: point.y - 0.05 })).toBeCloseTo(0.05, 6)
  })

  test('指を上へ戻しても求めず、たるんだ分を過ぎてから再び求める', () => {
    const { cloth, point } = grabbed()
    const hand = { ...point, y: point.y - 0.1 }
    cloth.advance({ feed: 0.1, remaining: 9.9, hand })
    expect(cloth.demand({ ...point, y: point.y - 0.02 })).toBe(0)
    expect(cloth.demand({ ...point, y: point.y - 0.13 })).toBeCloseTo(0.03, 3)
  })

  test.each([0, 1, 2, 3, 4, 5, 6])('最初の状態で %d 行目に触れて離すだけなら、紙は出ず、手つかずのまま', (row) => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[row])
    session.advance(30)
    session.release(false)
    expect(session.remaining).toBe(10)
    expect(session.fresh).toBe(true)
  })

  test('ロールの上へ持ち上げるときは、ロールに接する所から指までの長さを求める', () => {
    const { cloth } = grabbed(0)
    expect(cloth.demand({ x: 0, y: 0.42, z: 0 })).toBeCloseTo(Math.sqrt(0.06 ** 2 - 0.057 ** 2), 6)
  })

  test('つかんだ行は、届く範囲で指と同じ位置に来る', () => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[3])
    const hand: Vec3 = { x: 0.05, y: 0.1, z: 0.1 }
    session.moveHand(hand)
    session.advance(60)
    const nearest = Math.min(...cloth.rows().map(({ x, y, z }) => Math.hypot(x - hand.x, y - hand.y, z - hand.z)))
    expect(nearest).toBeLessThan(0.001)
  })

  test('左右に速く振っても、伸びは 10% 未満で、ロールと壁を突き抜けず、離すと静かになる', () => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[4])
    for (let step = 1; step <= 360; step++) {
      const time = step / 120
      session.moveHand({ x: 0.13 * Math.sin(20 * time), y: 0.28 - 0.3 * Math.min(1, time), z: 0.1 })
      session.advance(1)
      expect(stretchOf(cloth)).toBeLessThan(0.1)
      expectOutsideObstacles(cloth, session.remaining)
    }
    session.release(false)
    for (let step = 0; step < 1200 && !session.idle; step++) session.advance(1)
    expect(session.idle).toBe(true)
  })

  test.each([
    ['たるませて', { x: 0.1, y: 0.25, z: 0.12 }],
    ['張って', { x: 0.13, y: 0.05, z: 0.1 }],
  ])('%s持ったまま指を止めると、紙は 4 秒以内に動かなくなる', (_, hand) => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[4])
    session.moveHand({ x: 0, y: 0, z: 0.1 })
    session.advance(60)
    session.moveHand(hand)
    for (let step = 0; step < 480; step++) session.advance(1)
    const before = surfaceOf(cloth).all
    session.advance(1)
    surfaceOf(cloth).all.forEach(([x, y, z], i) => {
      expect(Math.hypot(x - before[i][0], y - before[i][1], z - before[i][2])).toBeLessThan(0.00005)
    })
  })

  test('長く垂れた紙を上下左右に激しく振っても、先端は画面の下の外に留まる', () => {
    const { cloth, session } = hang()
    session.grab(cloth.rows()[12])
    let highest = -1
    for (let step = 1; step <= 360; step++) {
      const time = step / 120
      session.moveHand({ x: 0.1 * Math.sin(9 * time), y: 0.15 + 0.3 * Math.sin(12 * time), z: 0.08 })
      session.advance(1)
      highest = Math.max(highest, cloth.rows().at(-1)!.y)
    }
    expect(highest).toBeLessThan(-0.25)
  })

  test('指がロールの奥や中に入っても、紙はロールの手前に留まる', () => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[4])
    for (const hand of [{ x: 0, y: 0.36, z: -0.05 }, { x: 0.05, y: 0.5, z: -0.3 }, { x: 0, y: 0.3, z: -0.8 }, { x: 0, y: 0.1, z: -0.8 }]) {
      session.moveHand(hand)
      for (let step = 0; step < 60; step++) {
        session.advance(1)
        expectOutsideObstacles(cloth, session.remaining)
      }
    }
  })

  test('紙が送られないまま指が離れていっても、つかんだ行は紙の長さの内に留まる', () => {
    const { cloth, point } = grabbed()
    for (let step = 0; step < 120; step++) {
      cloth.advance({ feed: 0, remaining: 10, hand: { ...point, y: -0.3 } })
      expect(stretchOf(cloth)).toBeLessThan(0.1)
    }
    expect(cloth.rows()[3].y).toBeCloseTo(0.3, 3)
  })

  test('ロールの下で指を奥へ動かしても、手前でつかんだ紙はロールの中心より奥へ行かない', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 9.7)
    cloth.grab(cloth.rows()[15])
    for (let step = 0; step < 120; step++) cloth.advance({ feed: 0, remaining: 9.7, hand: { x: 0, y: 0.1, z: -0.07 } })
    const held = cloth.rows().reduce((a, b) => (Math.abs(b.y - 0.1) < Math.abs(a.y - 0.1) ? b : a))
    expect(held.y).toBeCloseTo(0.1, 3)
    expect(held.z).toBeGreaterThan(-0.005)
  })
})

describe('引き出し続ける', () => {
  test('最大の速さで 10 m を出し切っても、値が壊れず、計算する行は 96 を超えない', () => {
    const { cloth, session } = startSession()
    pullAll(session, () => {
      expect(cloth.rowCount).toBeLessThanOrEqual(96)
      expectOutsideObstacles(cloth, session.remaining)
    })
    expect(session.pulled).toBe(10)
  })

  test('同じ入力なら、同じ結果になる', () => {
    const run = () => {
      const { cloth, session } = startSession()
      session.grab(cloth.rows()[3])
      for (let step = 0; step < 240; step++) {
        session.moveHand({ x: 0.1 * Math.sin(step / 9), y: 0.3 - step / 500, z: 0.08 })
        session.advance(1)
      }
      session.release(false)
      session.advance(240)
      return surfaceOf(cloth)
    }
    expect(run().all).toEqual(run().all)
  })
})

describe('使い切る', () => {
  test('紙の終わりがロールから離れて落ち、画面から消えたあと、最初の形に戻る', () => {
    const { cloth, session } = startSession()
    pullAll(session, () => {})
    expect(cloth.rows()).toEqual([])
    const topOf = () => surfaceOf(cloth).at(0, 2)[1]
    const start = topOf()
    session.advance(30)
    expect(topOf()).toBeLessThan(start - 0.05)
    session.advance(90)
    expect(topOf()).toBeLessThan(-0.44)
    expect(session.state).toBe('empty')
    session.advance(60)
    expect(session.state).toBe('ready')
    expect(surfaceOf(cloth).all).toEqual(surfaceOf(new Cloth()).all)
    expect(cloth.settled).toBe(true)
  })

  test('つかんだまま出し切ると紙は指に付いて垂れ、離すと落ちる', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 0.05)
    cloth.grab(cloth.rows()[5])
    const hand = { x: 0, y: 0.1, z: 0.1 }
    for (let step = 0; step < 120; step++) cloth.advance({ feed: step === 0 ? 0.05 : 0, remaining: 0, hand })
    const highest = () => Math.max(...surfaceOf(cloth).all.map(([, y]) => y))
    expect(highest()).toBeGreaterThan(0.09)
    expect(highest()).toBeLessThan(0.25)
    rest(cloth, 0, 60)
    expect(highest()).toBeLessThan(-0.2)
  })
})

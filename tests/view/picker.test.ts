import { describe, expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import type { ScreenPoint, Vec3 } from '../../src/logic/paper'
import { radiusAt } from '../../src/logic/roll'
import { Session } from '../../src/logic/session'
import { createCamera, fitCamera } from '../../src/view/camera'
import { DragPlane, pickPaper, toScreen, type Viewport } from '../../src/view/picker'
import { feed, hang } from '../logic/clothHelpers'

function viewportOf(width: number, height: number): Viewport {
  const camera = createCamera()
  fitCamera(camera, width, height)
  return { camera, width, height }
}

const rows = new Cloth().rows()
const tip = rows[rows.length - 1]

describe.each([[390, 844], [320, 900], [844, 390]])('%d × %d の画面', (width, height) => {
  const viewport = viewportOf(width, height)
  const pick = (x: number, y: number) => pickPaper({ x, y }, rows, 0.055, viewport)

  test('触れた場所に最も近い行をつかむ', () => {
    const at = toScreen(rows[3], viewport)
    expect(pick(at.x, at.y)).toEqual(rows[3])
  })

  test('左右は紙の端から 24 px 外側までつかめる', () => {
    const left = toScreen({ ...tip, x: -0.057 }, viewport)
    const right = toScreen({ ...tip, x: 0.057 }, viewport)
    expect(pick(left.x - 23, left.y)).toEqual(tip)
    expect(pick(left.x - 25, left.y)).toBeNull()
    expect(pick(right.x + 23, right.y)).toEqual(tip)
    expect(pick(right.x + 25, right.y)).toBeNull()
  })

  test('紙が画面で傾いて見えても、触れた高さの行を端までつかめる', () => {
    for (const row of rows) {
      for (const x of [-0.057, -0.03, 0.03, 0.057]) {
        const at = toScreen({ ...row, x }, viewport)
        expect(pick(at.x, at.y)).toEqual(row)
      }
    }
  })

  test('先端の下は、左右の端でも 24 px までつかめる', () => {
    for (const x of [-0.057, 0.057]) {
      const at = toScreen({ ...tip, x }, viewport)
      expect(pick(at.x, at.y + 23)).toEqual(tip)
      expect(pick(at.x, at.y + 25)).toBeNull()
    }
  })

  test('先端の下も 24 px までつかめ、その先の背景ではつかめない', () => {
    const { x, y } = toScreen(tip, viewport)
    expect(pick(x, y + 23)).toEqual(tip)
    expect(pick(x, y + 25)).toBeNull()
  })

  test('ロールの正面に触れると、出口の行をつかむ', () => {
    const front = toScreen({ x: 0, y: 0.4, z: 0.03 }, viewport)
    expect(pick(front.x, front.y)).toEqual(rows[0])
    expect(pick(front.x, 0)).toBeNull()
  })

  test('見えている側の端の面に触れると出口の行をつかみ、その外の背景ではつかめない', () => {
    for (const [y, z] of [[0.36, -0.05], [0.4, 0], [0.4, -0.02]]) {
      const at = toScreen({ x: 0.057, y, z }, viewport)
      expect(pick(at.x, at.y)).toEqual(rows[0])
    }
    const outside = toScreen({ x: 0.057, y: 0.31, z: -0.05 }, viewport)
    expect(pick(outside.x + 25, outside.y)).toBeNull()
  })

  test('つかんだ瞬間の指は、つかんだ点と同じ位置になる', () => {
    const at = toScreen(rows[3], viewport)
    const offCenter = { x: at.x + 30, y: at.y + 5 }
    const hand = new DragPlane(rows[3], offCenter, viewport).toWorld(offCenter, viewport)
    expect(hand.x).toBeCloseTo(rows[3].x, 6)
    expect(hand.y).toBeCloseTo(rows[3].y, 6)
    expect(hand.z).toBeCloseTo(rows[3].z, 6)
  })

  test('下へ動かすと、10 度の傾きで手前に出る', () => {
    const at = toScreen(rows[3], viewport)
    const hand = new DragPlane(rows[3], at, viewport).toWorld({ x: at.x, y: at.y + 100 }, viewport)
    expect(hand.y).toBeLessThan(rows[3].y)
    expect((hand.z - rows[3].z) / (rows[3].y - hand.y)).toBeCloseTo(0.17633, 4)
  })
})

describe.each([[375, 812], [390, 844], [360, 800], [360, 880], [320, 568], [844, 390]])('%d × %d の画面の下の端', (width, height) => {
  const viewport = viewportOf(width, height)

  function pull(fromY: number, pixels: number): number {
    const paper = new Cloth()
    const session = new Session(paper)
    session.grab(paper.rows()[0])
    session.moveHand({ x: 0, y: -0.44, z: 0.1 })
    session.advance(40)
    session.release(true)
    session.advance(360)
    const before = session.pulled
    const start = { x: toScreen({ x: 0, y: 0.1, z: 0.05 }, viewport).x, y: fromY }
    const grabbed = pickPaper(start, paper.rows(), radiusAt(session.remaining), viewport)!
    const plane = new DragPlane(grabbed, start, viewport)
    session.grab(grabbed)
    session.moveHand(plane.toWorld({ x: start.x, y: fromY + pixels }, viewport))
    session.advance(120)
    return session.pulled - before
  }

  test('画面のどこでつかんでも、同じ画素数だけ下げれば同じくらい出る', () => {
    const pixels = height / 5
    const top = pull(height * 0.3, pixels)
    const bottom = pull(height - pixels, pixels)
    expect(top).toBeGreaterThan(0.05)
    expect(bottom / top).toBeGreaterThan(0.75)
    expect(bottom / top).toBeLessThan(1.5)
  })

  test('垂れた紙を上でつかんで画面の下の端まで引くと、指の動いた分だけ途切れずに出る', () => {
    const fromY = height * 0.3
    const nearly = pull(fromY, height * 0.65)
    const whole = pull(fromY, height * 0.7)
    expect(whole - nearly).toBeGreaterThan(0.02)
  })
})

test('帯がないときはつかめない', () => {
  const viewport = viewportOf(390, 844)
  expect(pickPaper(toScreen(rows[0], viewport), [], 0.02, viewport)).toBeNull()
})

test.each([
  ['視線が平面に当たらない位置', { x: 195, y: 100_000 }, viewportOf(390, 844)],
  ['大きさが 0 のキャンバス', { x: 0, y: 0 }, { ...viewportOf(390, 844), width: 0, height: 0 }],
])('%s では、手は直前の位置に留まる', (_, at, broken) => {
  const viewport = viewportOf(390, 844)
  const start = toScreen(rows[3], viewport)
  const plane = new DragPlane(rows[3], start, viewport)
  const last = plane.toWorld({ x: start.x, y: start.y + 50 }, viewport)
  expect(plane.toWorld(at, broken)).toEqual(last)
  expect(Object.values(last).every(Number.isFinite)).toBe(true)
})

test('大きさが 0 のキャンバスではつかめない', () => {
  expect(pickPaper({ x: 0, y: 0 }, rows, 0.055, { ...viewportOf(390, 844), width: 0, height: 0 })).toBeNull()
})

test('横へずれて揺れている紙は、見えている場所でつかめ、元の場所ではつかめない', () => {
  const viewport = viewportOf(390, 844)
  const swung = Array.from({ length: 20 }, (_, i) => ({ x: 0.006 * i, y: 0.36 - 0.02 * i, z: 0.06 }))
  const low = swung[18]
  const seen = toScreen(low, viewport)
  expect(pickPaper(seen, swung, 0.055, viewport)).toEqual(low)
  const left = toScreen({ ...low, x: low.x - 0.057 }, viewport)
  expect(pickPaper({ x: left.x - 40, y: left.y }, swung, 0.055, viewport)).toBeNull()
})

test('持ち上げて折れ返した紙は、先端より下に垂れた輪でもつかめる', () => {
  const viewport = viewportOf(390, 844)
  const looped = [0.36, 0.3, 0.24, 0.18, 0.12, 0.18, 0.24, 0.3].map((y, i) => ({ x: 0, y, z: 0.06 + 0.01 * i }))
  expect(pickPaper(toScreen(looped[4], viewport), looped, 0.055, viewport)).toEqual(looped[4])
})

test('画面で同じ高さに 2 か所ある紙は、高さが近い方ではなく、触れた場所にある方をつかむ', () => {
  const viewport = viewportOf(390, 844)
  const touched = { x: 0.15, y: 0.2, z: 0.06 }
  const right = toScreen({ ...touched, x: 0.207 }, viewport)
  const at = { x: right.x, y: right.y + 10 }
  const beside = Array.from({ length: 21 }, (_, i) => ({ x: 0, y: 0.3 - 0.01 * i, z: 0.06 }))
  const heights = beside.map((row) => Math.abs(toScreen({ ...row, x: 0.057 }, viewport).y - at.y))
  expect(Math.min(...heights)).toBeLessThan(10)
  expect(pickPaper(at, [...beside, touched], 0.055, viewport)).toEqual(touched)
})

test.each([[375, 812], [390, 844], [360, 880], [320, 568], [320, 900]])('%d × %d の画面で、下の端でつかんで上の端まで持ち上げても、紙の先端が見えない', (width, height) => {
  const viewport = viewportOf(width, height)
  const cloth = new Cloth()
  const session = new Session(cloth)
  hang(cloth, session)
  const start = { x: width / 2, y: height * 0.99 }
  const point = pickPaper(start, cloth.rows(), radiusAt(session.remaining), viewport)!
  const plane = new DragPlane(point, start, viewport)
  session.grab(point)
  for (let frame = 1; frame <= 120; frame++) {
    const y = start.y + (height * 0.02 - start.y) * Math.min(1, frame / 12)
    session.moveHand(plane.toWorld({ x: start.x, y }, viewport))
    session.advance(2)
    expect(toScreen(cloth.rows().at(-1)!, viewport).y).toBeGreaterThan(height)
  }
})

describe.each([[1080, 1920], [1440, 2560]])('行の間隔が広く見える %d × %d の画面', (width, height) => {
  const viewport = viewportOf(width, height)

  function hanging(): { rows: readonly Vec3[]; radius: number } {
    const cloth = new Cloth()
    const session = new Session(cloth)
    hang(cloth, session)
    return { rows: cloth.rows(), radius: radiusAt(session.remaining) }
  }

  function midway(a: Vec3, b: Vec3, x: number): ScreenPoint {
    const [from, to] = [a, b].map((row) => toScreen({ ...row, x: row.x + x }, viewport))
    return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  }

  describe.each([
    ['最初の紙', () => ({ rows, radius: 0.055 })],
    ['長く垂らした紙', hanging],
  ])('%s', (_, create) => {
    const paper = create()
    const pairs = paper.rows.slice(1).map((below, i) => [paper.rows[i], below])
    const pick = (at: ScreenPoint) => pickPaper(at, paper.rows, paper.radius, viewport)

    test('行と行の間に触れても、紙の幅のどこでも、上下どちらかの行をつかむ', () => {
      expect(pairs.length).toBeGreaterThan(5)
      for (const pair of pairs) {
        for (const x of [-0.057, -0.03, 0, 0.03, 0.057]) {
          expect(pair).toContain(pick(midway(pair[0], pair[1], x)))
        }
      }
    })

    test('行と行の間でも、紙の端から 24 px より外ではつかめない', () => {
      for (const [above, below] of pairs) {
        const left = midway(above, below, -0.057)
        expect(pick({ x: left.x - 23, y: left.y })).not.toBeNull()
        expect(pick({ x: left.x - 26, y: left.y })).toBeNull()
      }
      const [above, below] = pairs[pairs.length - 1]
      const right = midway(above, below, 0.057)
      expect(pick({ x: right.x + 23, y: right.y })).not.toBeNull()
      expect(pick({ x: right.x + 26, y: right.y })).toBeNull()
    })
  })

  test('行の間に触れると、近い方の行をつかむ', () => {
    const [above, below] = [toScreen(rows[3], viewport), toScreen(rows[4], viewport)]
    const between = (ratio: number) => ({ x: above.x + (below.x - above.x) * ratio, y: above.y + (below.y - above.y) * ratio })
    expect(pickPaper(between(0.4), rows, 0.055, viewport)).toBe(rows[3])
    expect(pickPaper(between(0.6), rows, 0.055, viewport)).toBe(rows[4])
  })

  test('ロールから出たばかりで、まだ行のない部分に触れると、出口の行をつかむ', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 9.981)
    const fed = cloth.rows()
    const exit = { x: 0, y: 0.36, z: 0.055 }
    expect(exit.y - fed[0].y).toBeGreaterThan(0.015)
    for (const x of [-0.057, 0, 0.057]) {
      expect(pickPaper(midway(exit, fed[0], x), fed, radiusAt(9.981), viewport)).toBe(fed[0])
    }
  })
})

test('横へ大きくずれた行の間でも、見えている紙の端までつかめる', () => {
  const viewport = viewportOf(1440, 2560)
  const sheared = Array.from({ length: 10 }, (_, i) => ({ x: 0.014 * i, y: 0.3 - 0.014 * i, z: 0.06 }))
  for (let i = 1; i < sheared.length; i++) {
    for (const x of [-0.057, 0, 0.057]) {
      const center = { x: sheared[i].x - 0.007 + x, y: sheared[i].y + 0.007, z: 0.06 }
      expect([sheared[i - 1], sheared[i]]).toContain(pickPaper(toScreen(center, viewport), sheared, 0.055, viewport))
    }
  }
})

test('折り返して重なって見える紙でも、触れた場所にある行をつかむ', () => {
  const viewport = viewportOf(1080, 1920)
  const looped = [0.36, 0.3, 0.24, 0.18, 0.12, 0.18, 0.24, 0.3].map((y, i) => ({ x: 0, y, z: 0.06 + 0.01 * i }))
  for (const row of looped) {
    expect(pickPaper(toScreen(row, viewport), looped, 0.055, viewport)).toBe(row)
  }
})

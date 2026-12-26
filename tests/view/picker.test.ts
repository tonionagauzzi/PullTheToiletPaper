import { describe, expect, test } from 'vitest'
import { Session } from '../../src/logic/session'
import { Strip } from '../../src/logic/strip'
import { createCamera, fitCamera } from '../../src/view/camera'
import { DragPlane, pickPaper, toScreen, type Viewport } from '../../src/view/picker'

function viewportOf(width: number, height: number): Viewport {
  const camera = createCamera()
  fitCamera(camera, width, height)
  return { camera, width, height }
}

const rows = new Strip().rows()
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
    const paper = new Strip()
    const session = new Session(paper)
    paper.advance({ feed: 1, remaining: 9, hand: null })
    const start = { x: toScreen({ x: 0, y: 0.1, z: 0.05 }, viewport).x, y: fromY }
    const grabbed = pickPaper(start, paper.rows(), 0.05, viewport)!
    const plane = new DragPlane(grabbed, start, viewport)
    session.grab(grabbed)
    session.moveHand(plane.toWorld({ x: start.x, y: fromY + pixels }, viewport))
    session.advance(120)
    return session.pulled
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

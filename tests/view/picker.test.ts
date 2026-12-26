import { describe, expect, test } from 'vitest'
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
    const edge = toScreen({ ...tip, x: 0.057 }, viewport)
    expect(pick(edge.x + 23, edge.y)).toEqual(tip)
    expect(pick(edge.x + 25, edge.y)).toBeNull()
    expect(pick(width - edge.x - 23, edge.y)).toEqual(tip)
    expect(pick(width - edge.x - 25, edge.y)).toBeNull()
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

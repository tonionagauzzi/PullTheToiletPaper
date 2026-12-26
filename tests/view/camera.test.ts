import { Vector3 } from 'three'
import { describe, expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import { createCamera, fitCamera } from '../../src/view/camera'

const STATUS_BAR_HEIGHT = 0.08

function cameraOf(width: number, height: number) {
  const camera = createCamera()
  fitCamera(camera, width, height)
  return camera
}

function project(width: number, height: number, x: number, y: number, z: number) {
  const point = new Vector3(x, y, z).project(cameraOf(width, height))
  return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 }
}

test('カメラは注視点のまわりを右へ 30 度回った位置から見る', () => {
  const { x, z } = cameraOf(390, 844).position
  expect(Math.atan2(x, z)).toBeCloseTo(Math.PI / 6, 6)
})

test('ロールの右の端の面だけがカメラを向く', () => {
  const { x } = cameraOf(390, 844).position
  expect(x).toBeGreaterThan(0.057)
  const front = project(390, 844, 0.057, 0.36, 0.055).x
  const back = project(390, 844, 0.057, 0.36, -0.055).x
  expect(back - front).toBeGreaterThan(0.1)
})

describe.each([[375, 812], [390, 844], [360, 800], [360, 880], [320, 568], [844, 390]])('%d × %d の画面', (width, height) => {
  const at = (x: number, y: number, z: number) => project(width, height, x, y, z)

  test('ロールの中心は横の中央付近で、上から 2 割から 3 割の位置に来る', () => {
    const center = at(0, 0.36, 0)
    expect(center.x).toBeGreaterThan(0.42)
    expect(center.x).toBeLessThan(0.58)
    expect(center.y).toBeGreaterThan(0.2)
    expect(center.y).toBeLessThan(0.3)
  })

  test('ロール、ホルダー、最初に垂れている紙の先端が画面に収まる', () => {
    for (const x of [-0.057, 0.057]) {
      for (const y of [0.305, 0.415]) for (const z of [-0.055, 0.055]) expectInside(at(x, y, z))
      expectInside(at(x, 0.24, 0.055))
    }
    for (const x of [-0.08, 0.08]) for (const y of [0.335, 0.385]) expectInside(at(x, y, -0.08))
  })

  test.each([9.3, 5, 0.01])('残り %d m のとき、垂れた紙の下端は画面の下の外にある', (remaining) => {
    const cloth = new Cloth()
    for (let left = 10; left > remaining; ) {
      const feed = Math.min(0.02, left - remaining)
      left -= feed
      cloth.advance({ feed, remaining: left, hand: null })
    }
    for (let step = 0; step < 240; step++) cloth.advance({ feed: 0, remaining, hand: null })
    const { y, z } = cloth.rows().at(-1)!
    for (const x of [-0.057, 0.057]) expect(at(x, y, z).y).toBeGreaterThan(1.1)
  })

  test('ロールの上端は、画面の上から 8% のステータスバーや切り欠きにかからない', () => {
    for (let degrees = 0; degrees < 360; degrees += 10) {
      const angle = (degrees * Math.PI) / 180
      for (const x of [-0.057, 0.057]) {
        const { y } = at(x, 0.36 + 0.055 * Math.sin(angle), 0.055 * Math.cos(angle))
        expect(y).toBeGreaterThan(STATUS_BAR_HEIGHT)
      }
    }
  })
})

function expectInside({ x, y }: { x: number; y: number }): void {
  expect(x).toBeGreaterThan(0.02)
  expect(x).toBeLessThan(0.98)
  expect(y).toBeGreaterThan(0)
  expect(y).toBeLessThan(1)
}

test('縦長の画面で、紙の幅は画面の幅の 3 割以上になる', () => {
  const width = project(390, 844, 0.057, 0.24, 0.055).x - project(390, 844, -0.057, 0.24, 0.055).x
  expect(width).toBeGreaterThan(0.3)
})

test('細長い画面では、注視点で横に 0.24 m 見えるまで後ろへ下がる', () => {
  const right = new Vector3().setFromMatrixColumn(cameraOf(320, 900).matrixWorld, 0).multiplyScalar(0.12)
  expect(project(320, 900, right.x, 0.205 + right.y, right.z).x).toBeCloseTo(1, 6)
})

test('横向きでは縦の見え方を保つ', () => {
  expect(project(844, 390, 0, 0.36, 0).y).toBeCloseTo(project(390, 844, 0, 0.36, 0).y, 6)
  expect(project(844, 390, 0, 0.24, 0.055).y).toBeCloseTo(project(390, 844, 0, 0.24, 0.055).y, 6)
})

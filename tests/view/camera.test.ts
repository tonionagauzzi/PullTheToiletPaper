import { Vector3 } from 'three'
import { expect, test } from 'vitest'
import { createCamera, fitCamera } from '../../src/view/camera'

function project(width: number, height: number, x: number, y: number, z: number) {
  const camera = createCamera()
  fitCamera(camera, width, height)
  const point = new Vector3(x, y, z).project(camera)
  return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 }
}

test('縦長の画面で、ロールの中心は上から約 22%、壁と床の境目は約 67% に来る', () => {
  expect(project(390, 844, 0, 0.36, 0).y).toBeCloseTo(0.216, 3)
  expect(project(390, 844, 0, 0, -0.08).y).toBeCloseTo(0.674, 3)
})

test('縦長の画面で、紙の幅は画面の幅の約 4 割になる', () => {
  const width = project(390, 844, 0.057, 0.24, 0.055).x - project(390, 844, -0.057, 0.24, 0.055).x
  expect(width).toBeCloseTo(0.421, 2)
})

test('細長い画面では、注視点で横に 0.24 m 見えるまで後ろへ下がる', () => {
  expect(project(320, 900, 0.12, 0.2, 0.05).x).toBeCloseTo(1, 6)
})

test('横向きでは縦の見え方を保つ', () => {
  expect(project(844, 390, 0, 0.36, 0).y).toBeCloseTo(0.216, 3)
  expect(project(844, 390, 0, 0, -0.08).y).toBeCloseTo(0.674, 3)
})

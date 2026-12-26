import { DataTexture, MathUtils, type Mesh, type MeshLambertMaterial, Raycaster, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import { radiusAt, rotationAt } from '../../src/logic/roll'
import { createPaperMesh } from '../../src/view/paperMesh'
import { createRollMesh } from '../../src/view/rollMesh'
import { feed } from '../logic/clothHelpers'
import { cameraOf } from './viewHelpers'

const LENGTHS = [10, 9.99, 9.943, 9.7, 7.31, 5, 2.047, 0.5, 0.05, 0.001]
// 模様の切れ目はちょうど出口にあるので、わずかに上を測る
const JUST_ABOVE = 0.00001

function setup() {
  const roll = createRollMesh()
  const paper = roll.object.getObjectByName('paper') as Mesh
  const map = (paper.material as MeshLambertMaterial).map as DataTexture
  const show = (remaining: number, exitAngle = 0) => {
    roll.update(remaining, exitAngle)
    roll.object.updateMatrixWorld(true)
    map.updateMatrix()
  }
  const hitAt = (angle: number, x = 0) => {
    const outward = new Vector3(0, Math.sin(angle), Math.cos(angle))
    const from = new Vector3(x, 0.36, 0).add(outward)
    const uv = new Raycaster(from, outward.clone().negate()).intersectObject(paper)[0].uv!
    return uv.clone().applyMatrix3(map.matrix)
  }
  const lengthAt = (angle: number) => hitAt(angle).y * 0.228
  return { roll, paper, map, show, hitAt, lengthAt }
}

function hangingPaper() {
  const cloth = new Cloth()
  const paper = createPaperMesh(cloth)
  const mesh = paper.object as Mesh
  const { position, uv } = mesh.geometry.attributes
  return { cloth, paper, mesh, top: (column: number) => new Vector3().fromBufferAttribute(position, column), topLength: () => uv.getY(2) * 0.228 }
}

test('出口では、ロールの表面と垂れた紙の上端が、紙の同じ位置を示す', () => {
  const { show, lengthAt } = setup()
  const { cloth, paper, topLength } = hangingPaper()
  let last = 10
  for (const remaining of LENGTHS) {
    feed(cloth, last, remaining, 0.02)
    last = remaining
    paper.update()
    show(remaining)
    const angle = 0.001
    const beyond = angle * radiusAt(remaining)
    expect(Math.abs(lengthAt(angle) - beyond - topLength()), `残り ${remaining} m`).toBeLessThan(0.0001)
  }
})

test('行を送り出す前後でも、出口の模様の位置は出した長さだけ進む', () => {
  const { show, lengthAt } = setup()
  const { cloth, paper, topLength } = hangingPaper()
  show(10)
  paper.update()
  const start = lengthAt(JUST_ABOVE)
  const rows = cloth.rowCount
  for (let step = 1; step <= 60; step++) {
    const remaining = 10 - 0.003 * step
    cloth.advance({ feed: 0.003, remaining, hand: null })
    paper.update()
    show(remaining)
    expect(lengthAt(JUST_ABOVE) - start).toBeCloseTo(0.003 * step, 5)
    expect(lengthAt(JUST_ABOVE) - topLength()).toBeCloseTo(0, 5)
  }
  expect(cloth.rowCount).toBeGreaterThan(rows + 5)
})

test.each([
  ['縦長', 390, 844],
  ['横向き', 844, 390],
])('%sの画面で、垂れた紙の上端のすぐ上に見えるロールは、紙の続きの位置を示す', (_, width, height) => {
  const { paper, map, show } = setup()
  const hanging = hangingPaper()
  const camera = cameraOf(width, height)
  let last = 10
  for (const remaining of LENGTHS) {
    feed(hanging.cloth, last, remaining, 0.02)
    last = remaining
    hanging.paper.update()
    show(remaining)
    for (const column of [1, 2, 3]) {
      const above = hanging.top(column).add(new Vector3(0, 0.0001, 0))
      const ray = new Raycaster(camera.position, above.sub(camera.position).normalize())
      const seen = ray.intersectObject(paper)[0].uv!.applyMatrix3(map.matrix)
      expect(Math.abs(seen.y * 0.228 - hanging.topLength() - 0.0001), `残り ${remaining} m`).toBeLessThan(0.0001)
      expect(Math.abs(seen.x - column / 4) * 0.114, `残り ${remaining} m の横位置`).toBeLessThan(0.0002)
    }
  }
})

test.each([10, 5, 0.05])('残り %d m のとき、ロールのミシン目は 0.228 m を半径で割った角度ごとに並ぶ', (remaining) => {
  const { map, show, lengthAt } = setup()
  show(remaining)
  const spacing = 0.228 / radiusAt(remaining)
  expect((2 * Math.PI) / map.repeat.y).toBeCloseTo(spacing, 6)
  expect((lengthAt(4) - lengthAt(1)) / 0.228).toBeCloseTo(3 / spacing, 2)
})

test('ロールのミシン目は、紙を出すとロールの回転と同じだけ出口へ近づく', () => {
  const { show, lengthAt } = setup()
  for (const remaining of [10, 5, 1]) {
    show(remaining)
    const mark = lengthAt(0.5)
    const turned = rotationAt(remaining - 0.01) - rotationAt(remaining)
    show(remaining - 0.01)
    expect(Math.abs(lengthAt(0.5 - turned) - mark)).toBeLessThan(0.0002)
  }
})

test('破線の向きと並びは、ロールと垂れた紙で同じになる', () => {
  const { map, show, hitAt } = setup()
  const { paper, mesh } = hangingPaper()
  paper.update()
  show(10)
  const { position, uv } = mesh.geometry.attributes
  for (let c = 1; c < 4; c++) expect(Math.abs(hitAt(0.5, position.getX(c)).x - uv.getX(c)) * 0.114).toBeLessThan(0.0002)
  const hangingMap = (mesh.material as MeshLambertMaterial).map as DataTexture
  expect(map.image.data).toEqual(hangingMap.image.data)
  expect(map.wrapT).toBe(hangingMap.wrapT)
})

test('ロールの表面の模様の切れ目は出口だけにあり、1 周の間は途切れない', () => {
  const { show, lengthAt } = setup()
  show(5)
  for (let degrees = 1; degrees < 357; degrees++) {
    const step = lengthAt(MathUtils.degToRad(degrees + 1)) - lengthAt(MathUtils.degToRad(degrees))
    expect(step, `${degrees} 度`).toBeGreaterThan(0)
    expect(step, `${degrees} 度`).toBeLessThan(0.001)
  }
})

test('最初の状態では、出口にもロールの見える側にもミシン目がない', () => {
  const { show, lengthAt } = setup()
  show(10)
  for (let degrees = 0; degrees <= 120; degrees++) {
    const fromSeam = lengthAt(MathUtils.degToRad(degrees)) - 0.057
    const distance = Math.abs(fromSeam - 0.228 * Math.round(fromSeam / 0.228))
    expect(distance, `${degrees} 度`).toBeGreaterThan(0.03)
  }
})

test('ロールに残っていない長さの位置に、ミシン目を描かない', () => {
  const { show, lengthAt } = setup()
  for (const remaining of [0.12, 0.05, 0.001]) {
    show(remaining)
    const shown = Math.floor((lengthAt(MathUtils.degToRad(357)) - 0.057) / 0.228)
    expect(0.057 + 0.228 * shown).toBeLessThan(10.12)
  }
})

test('芯だけになるとロールにミシン目がなく、新しいロールでは最初と同じ位置に戻る', () => {
  const { roll, paper, map, show } = setup()
  show(10)
  const first = map.matrix.clone()
  const turn = paper.rotation.x
  show(0)
  expect(paper.visible).toBe(false)
  roll.object.traverseVisible((object) => {
    const material = (object as Mesh).material as MeshLambertMaterial | undefined
    expect(material?.map ?? null, object.name).toBeNull()
  })
  show(10)
  expect(paper.visible).toBe(true)
  expect(map.matrix.equals(first)).toBe(true)
  expect(paper.rotation.x).toBe(turn)
})

test.each([10, 5, 0.1])('残り %d m で紙を持ち上げて下ろし、離しても、出口ではロールと紙がつながり、側面の渦も一緒に回る', (remaining) => {
  const { roll, show, lengthAt } = setup()
  const { cloth, paper, mesh, top, topLength } = hangingPaper()
  feed(cloth, 10, remaining, 0.02)
  const { normal } = mesh.geometry.attributes
  const spiral = roll.object.getObjectByName('spiral')!
  show(remaining)
  const still = spiral.rotation.x
  cloth.grab(cloth.rows()[5])
  const cycle = 120
  let furthest = 0
  for (let step = 1; step <= 3 * cycle; step++) {
    const y = 0.26 + 0.23 * Math.abs(Math.sin((Math.PI * step) / cycle))
    cloth.advance({ feed: 0, remaining, hand: step <= 2.5 * cycle ? { x: 0, y, z: 0.03 } : null })
    paper.update()
    show(remaining, cloth.exitAngle)
    furthest = Math.max(furthest, cloth.exitAngle)
    const outward = new Vector3(0, Math.sin(cloth.exitAngle), Math.cos(cloth.exitAngle))
    const exit = outward.clone().multiplyScalar(radiusAt(remaining)).add(new Vector3(0, 0.36, 0))
    expect(Math.abs(lengthAt(cloth.exitAngle + JUST_ABOVE) - topLength())).toBeLessThan(0.0001)
    expect(top(2).distanceTo(exit)).toBeLessThan(1e-6)
    expect(new Vector3().fromBufferAttribute(normal, 2).dot(outward)).toBeCloseTo(1, 5)
    expect(still - spiral.rotation.x).toBeCloseTo(cloth.exitAngle, 6)
  }
  expect(furthest).toBeGreaterThan(2)
  expect(cloth.exitAngle).toBe(0)
})

import { Box3, MathUtils, type Mesh, type Object3D, Raycaster, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { radiusAt, rotationAt } from '../../src/logic/roll'
import { createHolder } from '../../src/view/holder'
import { createRollMesh } from '../../src/view/rollMesh'
import { cameraOf } from './viewHelpers'

test('紙を出すと、端の面の渦の手前側が下へ動き、ロールが細くなる', () => {
  const roll = createRollMesh()
  const paper = roll.object.getObjectByName('paper')!
  const spiral = roll.object.getObjectByName('spiral')!
  const front = () => {
    roll.object.updateMatrixWorld(true)
    return spiral.localToWorld(new Vector3(0, 0, 0.055))
  }
  roll.update(10, 0)
  expect(front().y).toBeCloseTo(0.36, 6)
  expect(front().z).toBeCloseTo(0.055, 6)
  roll.update(9.99, 0)
  expect(front().y).toBeCloseTo(0.3501, 3)
  roll.update(5, 0)
  expect(paper.scale.y).toBeCloseTo(0.0413824, 6)
  expect(paper.scale.z).toBeCloseTo(0.0413824, 6)
})

test('ロールの表面には紙のほかに何も重ねず、どの向きから見ても紙だけがある', () => {
  const { object, update } = createRollMesh()
  update(10, 0)
  object.updateMatrixWorld(true)
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const outward = new Vector3(0, Math.sin(MathUtils.degToRad(degrees)), Math.cos(MathUtils.degToRad(degrees)))
    const from = outward.clone().add(new Vector3(0, 0.36, 0))
    const hit = new Raycaster(from, outward.clone().negate()).intersectObject(object)[0]
    expect(hit.object.name, `${degrees} 度`).toBe('paper')
  }
})

function hitFromRight(object: Object3D, y: number, z: number): string | undefined {
  object.updateMatrixWorld(true)
  return new Raycaster(new Vector3(1, 0.36 + y, z), new Vector3(-1, 0, 0)).intersectObject(object)[0]?.object.name
}

test.each([10, 5, 0.1])('残り %d m のとき、端の面は芯の外側から紙の表面まで広がり、芯の穴は抜けている', (remaining) => {
  const roll = createRollMesh()
  roll.update(remaining, 0)
  const radius = radiusAt(remaining)
  expect(hitFromRight(roll.object, 0, 0)).toBeUndefined()
  expect(hitFromRight(roll.object, 0.0185, 0)).toBe('core')
  expect(['end', 'spiral']).toContain(hitFromRight(roll.object, (0.02 + radius) / 2, 0))
  expect(hitFromRight(roll.object, radius + 0.001, 0)).toBeUndefined()
})

test('左右の端の面の渦はロールの回転に合わせて回り、細くなった紙からはみ出さない', () => {
  const roll = createRollMesh()
  const spirals = roll.object.getObjectsByProperty('name', 'spiral') as Mesh[]
  const [spiral] = spirals
  expect(spirals).toHaveLength(2)
  for (const remaining of [10, 7, 3, 0.5]) {
    roll.update(remaining, 0)
    roll.object.updateMatrixWorld(true)
    const angle = rotationAt(remaining)
    for (const { matrixWorld } of spirals) {
      const front = new Vector3(0, 0, 1).applyMatrix4(matrixWorld)
      expect(front.y - 0.36).toBeCloseTo(-Math.sin(angle), 6)
      expect(front.z).toBeCloseTo(Math.cos(angle), 6)
    }
    const { position } = spiral.geometry.attributes
    const index = spiral.geometry.index!
    const { start, count } = spiral.geometry.drawRange
    let outermost = 0
    for (let i = start; i < Math.min(start + count, index.count); i++) {
      const vertex = index.getX(i)
      outermost = Math.max(outermost, Math.hypot(position.getY(vertex), position.getZ(vertex)))
    }
    expect(outermost).toBeGreaterThan(radiusAt(remaining) - 0.002)
    expect(outermost).toBeLessThanOrEqual(radiusAt(remaining) + 1e-6)
  }
})

test('出し切ると、紙も端の面も消えて芯だけが残り、戻すと現れる', () => {
  const roll = createRollMesh()
  roll.update(0, 0)
  expect(hitFromRight(roll.object, 0.0185, 0)).toBe('core')
  expect(roll.object.getObjectByName('core')!.visible).toBe(true)
  expect(roll.object.getObjectByName('paper')!.visible).toBe(false)
  expect(roll.object.getObjectByName('ends')!.visible).toBe(false)
  roll.update(10, 0)
  expect(roll.object.getObjectByName('paper')!.visible).toBe(true)
  expect(roll.object.getObjectByName('ends')!.visible).toBe(true)
})

function radiiOf(mesh: Mesh): { smallest: number; largest: number } {
  const { position } = mesh.geometry.attributes
  const radii = Array.from({ length: position.count }, (_, i) => Math.hypot(position.getY(i), position.getZ(i)))
  return { smallest: Math.min(...radii), largest: Math.max(...radii) }
}

test('ホルダーの棒は芯の穴より細く、穴の半径の 9 割以上の太さがある', () => {
  const bar = createHolder().getObjectByName('bar') as Mesh
  const core = createRollMesh().object.getObjectByName('core') as Mesh
  const hole = radiiOf(core).smallest
  expect(hole).toBeCloseTo(0.017, 6)
  expect(radiiOf(bar).largest).toBeLessThan(hole)
  expect(radiiOf(bar).largest).toBeGreaterThanOrEqual(0.9 * hole)
})

test('ホルダーの腕は、芯の端に食い込まない', () => {
  const arms = createHolder().getObjectsByProperty('name', 'arm')
  expect(arms).toHaveLength(2)
  for (const arm of arms) {
    const { min, max } = new Box3().setFromObject(arm)
    expect(Math.min(Math.abs(min.x), Math.abs(max.x))).toBeGreaterThan(0.058)
  }
})

test('手前のホルダーの腕と棒が隠すのは、端の面の 1 割までに収まる', () => {
  const camera = cameraOf(390, 844)
  const holder = createHolder()
  holder.updateMatrixWorld(true)
  let total = 0
  let hidden = 0
  for (let y = -0.054; y <= 0.054; y += 0.002) {
    for (let z = -0.054; z <= 0.054; z += 0.002) {
      const radius = Math.hypot(y, z)
      if (radius < 0.02 || radius > 0.055) continue
      const point = new Vector3(0.057, 0.36 + y, z)
      const toPoint = point.clone().sub(camera.position)
      const hits = new Raycaster(camera.position, toPoint.clone().normalize(), 0, toPoint.length()).intersectObject(holder)
      total++
      if (hits.length > 0) hidden++
    }
  }
  expect(hidden).toBeGreaterThan(0)
  expect(hidden / total).toBeLessThan(0.1)
})

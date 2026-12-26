import { Box3, MathUtils, type Mesh, type MeshLambertMaterial, type Object3D, Raycaster, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { radiusAt } from '../../src/logic/roll'
import { createHolder } from '../../src/view/holder'
import { createRollMesh } from '../../src/view/rollMesh'
import { cameraOf } from './viewHelpers'

test('紙を出すと、ロールが細くなる', () => {
  const roll = createRollMesh()
  const paper = roll.object.getObjectByName('paper')!
  roll.update(10, 0)
  expect(paper.scale.y).toBeCloseTo(0.055, 6)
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
  expect(hitFromRight(roll.object, (0.02 + radius) / 2, 0)).toBe('end')
  expect(hitFromRight(roll.object, radius + 0.001, 0)).toBeUndefined()
})

test('左右の端の面は無地で、面のほかに何も描かれず、紙を出しても持ち上げても回らない', () => {
  const { object, update } = createRollMesh()
  for (const [remaining, exitAngle] of [[10, 0], [9.99, 0], [5, 2], [0.5, 0.7]]) {
    update(remaining, exitAngle)
    object.updateMatrixWorld(true)
    const drawn: Mesh[] = []
    object.getObjectByName('ends')!.traverse((child) => {
      if ((child as Mesh).isMesh) drawn.push(child as Mesh)
    })
    expect(drawn.map(({ name }) => name)).toEqual(['end', 'end'])
    for (const { geometry, material } of drawn) {
      expect((material as MeshLambertMaterial).map).toBeNull()
      expect((material as MeshLambertMaterial).vertexColors).toBe(false)
      expect(geometry.attributes.color).toBeUndefined()
    }
    const middle = (0.02 + radiusAt(remaining)) / 2
    for (const side of [1, -1]) {
      for (let degrees = 0; degrees < 360; degrees += 5) {
        const angle = MathUtils.degToRad(degrees)
        const from = new Vector3(side, 0.36 + middle * Math.sin(angle), middle * Math.cos(angle))
        const [first] = new Raycaster(from, new Vector3(-side, 0, 0)).intersectObject(object)
        expect(first.object.name, `${degrees} 度`).toBe('end')
        expect(first.point.x).toBeCloseTo(side * 0.057, 6)
      }
    }
    for (const { matrixWorld } of drawn) {
      const front = new Vector3(0, 0, 1).applyMatrix4(matrixWorld)
      expect(front.y).toBeCloseTo(0.36, 6)
      expect(front.z).toBeCloseTo(1, 6)
    }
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

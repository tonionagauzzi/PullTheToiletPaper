import { Box3, MathUtils, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { Strip } from '../../src/logic/strip'
import { createPaperMesh } from '../../src/view/paperMesh'
import { createRollMesh } from '../../src/view/rollMesh'

test('紙を出すと、ロールの手前の面が下へ動き、細くなる', () => {
  const roll = createRollMesh()
  const paper = roll.object.getObjectByName('paper')!
  const front = () => {
    roll.object.updateMatrixWorld(true)
    return paper.localToWorld(new Vector3(0, 0, 1))
  }
  roll.update(10)
  expect(front().y).toBeCloseTo(0.36, 6)
  expect(front().z).toBeCloseTo(0.055, 6)
  roll.update(9.99)
  expect(front().y).toBeCloseTo(0.3501, 3)
  roll.update(5)
  expect(paper.scale.y).toBeCloseTo(0.0413824, 6)
  expect(paper.scale.z).toBeCloseTo(0.0413824, 6)
})

test('出し切ると紙が消えて芯だけが残り、戻すと紙が現れる', () => {
  const roll = createRollMesh()
  roll.update(0)
  expect(roll.object.getObjectByName('paper')!.visible).toBe(false)
  expect(roll.object.getObjectByName('core')!.visible).toBe(true)
  roll.update(10)
  expect(roll.object.getObjectByName('paper')!.visible).toBe(true)
})

test('帯は出口から先端まで、紙の幅で張る', () => {
  const paper = createPaperMesh()
  paper.update(new Strip().rows())
  const box = new Box3().setFromObject(paper.object)
  expect(box.max.y).toBeCloseTo(0.36, 6)
  expect(box.min.y).toBeCloseTo(0.24, 6)
  expect(box.max.x - box.min.x).toBeCloseTo(0.114, 6)
  expect(box.max.z).toBeCloseTo(0.055, 6)
  paper.update([])
  expect(paper.object.visible).toBe(false)
})

test('最初の状態では、紙の出口から 20 度以内にロールの線がない', () => {
  const roll = createRollMesh()
  roll.update(10)
  roll.object.updateMatrixWorld(true)
  const lines = roll.object.getObjectByName('paper')!.children
  expect(lines).toHaveLength(4)
  for (const line of lines) {
    const { y, z } = line.getWorldPosition(new Vector3())
    expect(Math.abs(MathUtils.radToDeg(Math.atan2(y - 0.36, z)))).toBeGreaterThan(20)
  }
})

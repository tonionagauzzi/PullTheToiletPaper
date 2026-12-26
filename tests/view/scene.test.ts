import { Box3, Color, Mesh } from 'three'
import { expect, test } from 'vitest'
import { createHolder } from '../../src/view/holder'
import { createScene } from '../../src/view/scene'

test('背景は壁の色だけで塗る', () => {
  const { background } = createScene()
  expect(background).toBeInstanceOf(Color)
  expect((background as Color).getHexString()).toBe('dff1f7')
})

test('ホルダーのほかにメッシュがなく、床を描かない', () => {
  const scene = createScene()
  const meshesOf = (object: typeof scene | ReturnType<typeof createHolder>) => {
    let count = 0
    object.traverse((child) => {
      if (child instanceof Mesh) count++
    })
    return count
  }
  const holder = createHolder()
  expect(meshesOf(scene)).toBe(meshesOf(holder))
  expect(new Box3().setFromObject(scene)).toEqual(new Box3().setFromObject(holder))
})

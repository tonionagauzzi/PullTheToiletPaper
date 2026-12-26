import { expect, test } from 'vitest'
import type { Vec3 } from '../../src/logic/paper'
import { Strip } from '../../src/logic/strip'

const at = (y: number): Vec3 => ({ x: 0, y, z: 0.055 })

test('最初はロールの手前側から 0.12 m 垂れている', () => {
  const rows = new Strip().rows()
  expect(rows).toHaveLength(7)
  expect(rows[0]).toEqual({ x: 0, y: 0.36, z: 0.055 })
  expect(rows[6].y).toBeCloseTo(0.24, 10)
})

test('出た分だけ先端が下がり、床の高さで切れる', () => {
  const strip = new Strip()
  strip.advance({ feed: 0.1, remaining: 9.9, hand: null })
  expect(strip.rows().at(-1)!.y).toBeCloseTo(0.14, 10)
  strip.advance({ feed: 4.9, remaining: 5, hand: null })
  expect(strip.rows().at(-1)!.y).toBeCloseTo(0, 10)
  expect(strip.rows()[0].z).toBeCloseTo(0.0413824, 6)
})

test('つかんだ点より下へ動かした分だけ求める', () => {
  const strip = new Strip()
  strip.grab(at(0.3))
  expect(strip.demand(at(0.3), 10)).toBeCloseTo(0, 10)
  expect(strip.demand(at(0.25), 10)).toBeCloseTo(0.05, 10)
})

test('指を上へ戻しても巻き戻らず、たるんだ分を過ぎてから再び出る', () => {
  const strip = new Strip()
  strip.grab(at(0.3))
  strip.advance({ feed: 0.1, remaining: 9.9, hand: at(0.2) })
  expect(strip.demand(at(0.2), 9.9)).toBeCloseTo(0, 10)
  expect(strip.demand(at(0.28), 9.9)).toBe(0)
  expect(strip.demand(at(0.17), 9.9)).toBeCloseTo(0.03, 10)
})

test('出し切ると帯が消え、初期化すると元に戻る', () => {
  const strip = new Strip()
  strip.advance({ feed: 10, remaining: 0, hand: null })
  expect(strip.rows()).toEqual([])
  strip.reset()
  expect(strip.rows()).toEqual(new Strip().rows())
})

import { describe, expect, test } from 'vitest'
import { Cloth, type ClothSettings } from '../../src/logic/cloth'
import { expectOutsideObstacles, feed, rest, stretchOf, surfaceOf } from './clothHelpers'

describe('垂れる', () => {
  test('最初はロールの手前側から 0.12 m、まっすぐ垂れて静かにしている', () => {
    const cloth = new Cloth()
    const rows = cloth.rows()
    expect(rows).toHaveLength(7)
    expect(rows[0].y).toBeCloseTo(0.36, 6)
    expect(rows[6].y).toBeCloseTo(0.24, 6)
    for (const { x, z } of rows) {
      expect(x).toBeCloseTo(0, 6)
      expect(z).toBeCloseTo(0.057, 6)
    }
    expect(cloth.settled).toBe(true)
  })

  test('垂らして 2 秒進めると、伸びは 3% 未満で、紙の長さの分だけ下がる', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 9)
    rest(cloth, 9, 240)
    expect(stretchOf(cloth)).toBeLessThan(0.03)
    expect(cloth.rows().at(-1)!.y).toBeCloseTo(0.36 - 1.12, 2)
  })

  test('出し終えて 5 秒以内に静かになり、震え続けない', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 9)
    expect(cloth.settled).toBe(false)
    rest(cloth, 9, 600)
    expect(cloth.settled).toBe(true)
    const before = cloth.rows()
    rest(cloth, 9, 120)
    cloth.rows().forEach(({ x, y, z }, i) => {
      expect(Math.hypot(x - before[i].x, y - before[i].y, z - before[i].z)).toBeLessThan(0.001)
    })
  })

  test.each([9.5, 0.5])('残り %d m からゆっくり出しても、行を送り出す瞬間に紙が跳ねない', (start) => {
    const cloth = new Cloth()
    feed(cloth, 10, start, 0.02)
    rest(cloth, start, 600)
    let remaining = start
    for (let step = 0; step < 240; step++) {
      const before = surfaceOf(cloth)
      remaining -= 0.001
      cloth.advance({ feed: 0.001, remaining, hand: null })
      const after = surfaceOf(cloth)
      const added = Math.round((after.lengths[1] - before.lengths[1]) / 0.02)
      for (let line = 1; line < 11; line++) {
        const [, y, z] = before.at(line, 2)
        const [, nextY, nextZ] = after.at(line + added, 2)
        expect(y - nextY).toBeGreaterThan(-0.0005)
        expect(y - nextY).toBeLessThan(0.0025)
        expect(Math.abs(nextZ - z)).toBeLessThan(0.0015)
      }
    }
  })
})

describe('引き出し続ける', () => {
  test('行は 0.02 m おきに抜けも重複もなく並び、80 行を超えた分は先端側から外れる', () => {
    const cloth = new Cloth()
    let tip = 0
    for (let remaining = 10; remaining > 5; remaining -= 0.02) {
      cloth.advance({ feed: 0.02, remaining, hand: null })
      const { lengths, lines } = surfaceOf(cloth)
      for (let line = 2; line < lines; line++) expect(lengths[line - 1] - lengths[line]).toBeCloseTo(0.02, 5)
      expect(lengths[lines - 1]).toBeGreaterThanOrEqual(tip)
      tip = lengths[lines - 1]
    }
    rest(cloth, 5, 240)
    expect(cloth.rowCount).toBe(80)
    expect(tip).toBeGreaterThan(3)
  })
})

describe('軽くする設定', () => {
  test.each<[string, Partial<ClothSettings>]>([
    ['反復 5 回', { iterations: 5 }],
    ['目安 64 行', { targetRows: 64 }],
    ['横 3 点', { columns: 3 }],
    ['刻み 1/60 秒', { timeStep: 1 / 60 }],
    ['すべて', { iterations: 5, targetRows: 64, columns: 3, timeStep: 1 / 60 }],
  ])('%s でも、伸びは 3% 未満で静かになる', (_, settings) => {
    const cloth = new Cloth(settings)
    feed(cloth, 10, 8)
    rest(cloth, 8, 600)
    expect(stretchOf(cloth)).toBeLessThan(0.03)
    expect(cloth.settled).toBe(true)
    expectOutsideObstacles(cloth, 8)
  })
})

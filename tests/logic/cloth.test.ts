import { describe, expect, test } from 'vitest'
import { Cloth, type ClothSettings } from '../../src/logic/cloth'
import { expectOutsideObstacles, feed, hang, rest, startSession, stretchOf, surfaceOf } from './clothHelpers'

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
    for (let step = 1; step <= 250; step++) {
      cloth.advance({ feed: 0.02, remaining: 10 - step * 0.02, hand: null })
      const { lengths, lines } = surfaceOf(cloth)
      for (let line = 2; line < lines; line++) expect(lengths[line - 1] - lengths[line]).toBeCloseTo(0.02, 5)
      expect(lengths[lines - 1]).toBeGreaterThanOrEqual(tip)
      tip = lengths[lines - 1]
    }
    rest(cloth, 5, 240)
    expect(cloth.rowCount).toBe(80)
    expect(tip).toBeGreaterThan(3)
  })

  test('行の上限に達しても、上限を超えず、値が壊れない', () => {
    const cloth = new Cloth({ maxRows: 20 })
    let most = 0
    for (let step = 1; step <= 200; step++) {
      const remaining = 10 - step * 0.03
      cloth.advance({ feed: 0.03, remaining, hand: null })
      most = Math.max(most, cloth.rowCount)
      expectOutsideObstacles(cloth, remaining)
    }
    expect(most).toBe(20)
  })

  test('速く出し続けても、出口のすぐ下の紙はたるまない', () => {
    const cloth = new Cloth()
    for (let step = 1; step <= 240; step++) {
      cloth.advance({ feed: 0.03, remaining: 10 - step * 0.03, hand: null })
      if (step < 120) continue
      const { at, lengths } = surfaceOf(cloth)
      const [, exitY, exitZ] = at(0, 2)
      const [, y, z] = at(5, 2)
      expect(lengths[0] - lengths[5] - Math.hypot(y - exitY, z - exitZ)).toBeLessThan(0.005)
    }
  })
})

describe('ぶつかる', () => {
  test('長く垂れた紙を前後に大きく振っても、壁を突き抜けない', () => {
    const { cloth, session } = hang()
    session.grab(cloth.rows()[12])
    for (let step = 1; step <= 240; step++) {
      session.moveHand({ x: 0, y: 0.12, z: 0.3 + 0.3 * Math.cos(step / 15) })
      session.advance(1)
      expectOutsideObstacles(cloth, session.remaining)
    }
  })

  test('ロールの上で前後に振っても、紙は出口より奥へ回り込まず、離すとロールの手前へ戻る', () => {
    const { cloth, session } = startSession()
    session.grab(cloth.rows()[5])
    for (let step = 1; step <= 240; step++) {
      session.moveHand({ x: 0, y: 0.5, z: 0.1 + 0.2 * Math.cos(step / 12) })
      session.advance(1)
      const { all, at } = surfaceOf(cloth)
      const exit = at(0, 2)[2]
      for (const [, y, z] of all) if (y > 0.36) expect(z).toBeGreaterThan(Math.min(0, exit) - 0.003)
    }
    session.release(true)
    session.advance(600)
    for (const [, , z] of surfaceOf(cloth).all) expect(z).toBeGreaterThan(0.04)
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

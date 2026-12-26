import { describe, expect, test } from 'vitest'
import { coast, lengthAtExit, radiusAt, rotationAt } from '../../src/logic/roll'

describe('半径と回転角', () => {
  test('新品は 0.055 m、残り 5 m で約 0.04138 m、出し切ると芯の 0.02 m になる', () => {
    expect(radiusAt(10)).toBeCloseTo(0.055, 10)
    expect(radiusAt(5)).toBeCloseTo(0.0413824, 6)
    expect(radiusAt(0)).toBeCloseTo(0.02, 10)
  })

  test('回転角は 0 から始まり、出し切るまでに約 266.67 rad 回る', () => {
    expect(rotationAt(10)).toBeCloseTo(0, 10)
    expect(rotationAt(5)).toBeCloseTo(103.75342, 4)
    expect(rotationAt(0)).toBeCloseTo(266.66667, 4)
  })

  test('1 mm ずつ出して足し込んだ回転角が、式の値とほぼ一致する', () => {
    let sum = 0
    for (let i = 0; i < 10000; i++) sum += 0.001 / radiusAt(10 - (i + 0.5) * 0.001)
    expect(sum).toBeCloseTo(266.66667, 3)
  })

  test.each([5, 20])('1 ロールを %d m にしても、始まりと終わりの半径は変わらない', (length) => {
    expect(radiusAt(length, length)).toBeCloseTo(0.055, 10)
    expect(radiusAt(0, length)).toBeCloseTo(0.02, 10)
  })
})

test('出口にある紙の位置は、最初から垂れている 0.12 m に、引き出した長さを足した値になる', () => {
  expect(lengthAtExit(10)).toBeCloseTo(0.12, 10)
  expect(lengthAtExit(9.97)).toBeCloseTo(0.15, 10)
  expect(lengthAtExit(0)).toBeCloseTo(10.12, 10)
})

describe('勢いの減衰', () => {
  test.each([
    { speed: 0.5, seconds: 0.5493, distance: 0.1127 },
    { speed: 1, seconds: 0.8047, distance: 0.2988 },
    { speed: 2.5, seconds: 1.1989, distance: 0.9503 },
  ])('$speed m/s は約 $seconds 秒で約 $distance m 出て止まる', ({ speed, seconds, distance }) => {
    let current = speed
    let total = 0
    let steps = 0
    while (current > 0 && steps < 1000) {
      const next = coast(current, 1 / 120)
      expect(next.speed).toBeLessThan(current)
      expect(next.distance).toBeGreaterThanOrEqual(0)
      current = next.speed
      total += next.distance
      steps++
    }
    expect(current).toBe(0)
    expect(Math.abs(steps / 120 - seconds)).toBeLessThan(1 / 120)
    expect(total).toBeCloseTo(distance, 3)
  })
})

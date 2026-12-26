import { expect } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import type { Vec3 } from '../../src/logic/paper'
import { radiusAt } from '../../src/logic/roll'
import { Session } from '../../src/logic/session'

export function surfaceOf(cloth: Cloth) {
  const { columns } = cloth
  const points = new Float32Array(cloth.maxLines * columns * 3)
  const lengths = new Float32Array(cloth.maxLines)
  const lines = cloth.writeSurface(points, lengths)
  const at = (line: number, column: number) => [...points.subarray((line * columns + column) * 3, (line * columns + column) * 3 + 3)]
  const all = Array.from({ length: lines * columns }, (_, i) => at(Math.floor(i / columns), i % columns))
  return { lines, lengths: [...lengths.subarray(0, lines)], at, all, columns }
}

export function stretchOf(cloth: Cloth): number {
  const { lines, at, columns } = surfaceOf(cloth)
  let most = 0
  for (let line = lines - cloth.rowCount; line < lines - 1; line++) {
    for (let c = 0; c < columns; c++) {
      const [a, b] = [at(line, c), at(line + 1, c)]
      most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.02 - 1)
    }
  }
  return most
}

export function expectOutsideObstacles(cloth: Cloth, remaining: number): void {
  const inside = remaining > 0 ? radiusAt(remaining) - 1e-6 : -1
  // 点ごとに expect を呼ぶと、毎刻み確かめるテストが CI で時間切れになる
  const wrong = surfaceOf(cloth).all.filter(([x, y, z]) => !(Number.isFinite(x + y + z) && z > -0.08 && Math.hypot(y - 0.36, z) > inside))
  expect(wrong).toEqual([])
}

export function feed(cloth: Cloth, from: number, to: number, step = 0.01): void {
  for (let remaining = from; remaining > to; ) {
    const length = Math.min(step, remaining - to)
    remaining = remaining - length < to + 1e-9 ? to : remaining - length
    cloth.advance({ feed: length, remaining, hand: null })
  }
}

export function rest(cloth: Cloth, remaining: number, steps: number, hand: Vec3 | null = null): void {
  for (let step = 0; step < steps; step++) cloth.advance({ feed: 0, remaining, hand })
}

export function startSession() {
  const cloth = new Cloth()
  return { cloth, session: new Session(cloth) }
}

export function hang(pulls = 3) {
  const { cloth, session } = startSession()
  for (let pull = 0; pull < pulls; pull++) {
    session.grab(cloth.rows()[0])
    session.moveHand({ x: 0, y: -0.44, z: 0.1 })
    session.advance(40)
    session.release(true)
    session.advance(120)
  }
  return { cloth, session }
}

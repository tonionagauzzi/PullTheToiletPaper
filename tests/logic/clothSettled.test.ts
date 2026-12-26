import { expect, test, vi } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import { rest } from './clothHelpers'

// 今の速さでは出口が必ず紙より先に戻るので、出口だけが動いている間を作れない
vi.mock('../../src/config', async (importOriginal) => ({ ...(await importOriginal<object>()), EXIT_TIME: 20 }))

test('紙が動かなくなっても、出口が手前に戻るまでは静かになったとみなさない', () => {
  const cloth = new Cloth()
  const from = cloth.rows()[5]
  cloth.grab(from)
  for (let step = 0; step < 6; step++) cloth.advance({ feed: 0, remaining: 10, hand: { ...from, y: 0.49 } })
  rest(cloth, 10, 1200)
  const before = cloth.rows()
  rest(cloth, 10, 1)
  cloth.rows().forEach(({ y, z }, i) => expect(Math.hypot(y - before[i].y, z - before[i].z)).toBeLessThan(0.00008))
  expect(cloth.exitAngle).toBeGreaterThan(0)
  expect(cloth.settled).toBe(false)
})

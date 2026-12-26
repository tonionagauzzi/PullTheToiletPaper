import { expect, test } from 'vitest'
import { attachPointer, onEveryTouch, suppressBrowserGestures } from '../../src/input/pointer'

const BACKGROUND = { clientX: 300 }

function setup() {
  const captured: number[] = []
  const calls: unknown[][] = []
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture: (id: number) => captured.push(id),
  })
  attachPointer(canvas as unknown as HTMLElement, {
    down: ({ x, y }) => {
      calls.push(['down', x, y])
      return x !== BACKGROUND.clientX
    },
    move: ({ x, y }) => calls.push(['move', x, y]),
    up: (cancelled) => calls.push(['up', cancelled]),
  })
  const fire = (type: string, pointerId: number, init: object = {}) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), { pointerId, clientX: 10, clientY: 20, button: 0, isPrimary: true, ...init }),
    )
  return { calls, captured, fire }
}

test('触れた指を画面の端まで追い、離したことを 1 度だけ伝える', () => {
  const { calls, captured, fire } = setup()
  fire('pointerdown', 1)
  fire('pointermove', 1, { clientY: 50 })
  fire('pointerup', 1)
  fire('lostpointercapture', 1)
  expect(captured).toEqual([1])
  expect(calls).toEqual([['down', 10, 20], ['move', 10, 50], ['up', false]])
})

test('2 本目の指は、触れても動かしても離しても無視する', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1)
  fire('pointerdown', 2, { isPrimary: false })
  fire('pointermove', 2, { isPrimary: false })
  fire('pointerup', 2, { isPrimary: false })
  fire('pointermove', 1)
  expect(calls).toEqual([['down', 10, 20], ['move', 10, 20]])
})

test('何もつかまなかった指は、動かしても離しても伝えず、追いもしない', () => {
  const { calls, captured, fire } = setup()
  fire('pointerdown', 1, BACKGROUND)
  fire('pointermove', 1)
  fire('pointerup', 1)
  fire('pointercancel', 1)
  expect(captured).toEqual([])
  expect(calls).toEqual([['down', 300, 20]])
})

test('背景に指を置いたままでも、2 本目の指でつかんで引ける', () => {
  const { calls, captured, fire } = setup()
  fire('pointerdown', 1, BACKGROUND)
  fire('pointerdown', 2, { isPrimary: false })
  fire('pointermove', 2, { isPrimary: false, clientY: 50 })
  expect(captured).toEqual([2])
  expect(calls).toEqual([['down', 300, 20], ['down', 10, 20], ['move', 10, 50]])
})

test('引いている間に背景の指を離しても、引く操作は続く', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1, BACKGROUND)
  fire('pointerdown', 2, { isPrimary: false })
  fire('pointerup', 1, BACKGROUND)
  fire('lostpointercapture', 1, BACKGROUND)
  fire('pointermove', 2, { isPrimary: false, clientY: 50 })
  fire('pointerup', 2, { isPrimary: false })
  expect(calls).toEqual([['down', 300, 20], ['down', 10, 20], ['move', 10, 50], ['up', false]])
})

test.each(['pointercancel', 'lostpointercapture'])('%s は取り消しとして伝える', (type) => {
  const { calls, fire } = setup()
  fire('pointerdown', 1)
  fire(type, 1)
  expect(calls).toEqual([['down', 10, 20], ['up', true]])
})

test('離した通知が届かなくても、次に触れた指で操作できる', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1)
  fire('pointerdown', 7)
  fire('pointermove', 7)
  expect(calls).toEqual([['down', 10, 20], ['up', true], ['down', 10, 20], ['move', 10, 20]])
})

test('マウスの右ボタンと、押していないマウスの動きは無視する', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1, { button: 2 })
  fire('pointermove', 1)
  expect(calls).toEqual([])
})

test.each(['touchmove', 'gesturestart', 'contextmenu'])('%s の既定動作を止める', (type) => {
  const target = new EventTarget()
  suppressBrowserGestures(target as unknown as Document)
  const event = new Event(type, { cancelable: true })
  target.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})

test('何もつかまない指でも、触れたときと離したときの両方で知らせる', () => {
  const target = Object.assign(new EventTarget(), { setPointerCapture() {} })
  let count = 0
  attachPointer(target as unknown as HTMLElement, { down: () => false, move() {}, up() {} })
  onEveryTouch(target, () => count++)
  const counts = ['pointerdown', 'pointermove', 'pointerup', 'pointerdown', 'pointercancel', 'pointerdown', 'pointerup'].map(
    (type) => {
      target.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, button: 0, isPrimary: true }))
      return count
    },
  )
  expect(counts).toEqual([1, 1, 2, 3, 3, 4, 5])
})

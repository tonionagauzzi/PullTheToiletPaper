import { expect, test } from 'vitest'
import { attachPointer, suppressBrowserGestures } from '../../src/input/pointer'

function setup() {
  const captured: number[] = []
  const calls: unknown[][] = []
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture: (id: number) => captured.push(id),
  })
  attachPointer(canvas as unknown as HTMLElement, {
    down: ({ x, y }) => calls.push(['down', x, y]),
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

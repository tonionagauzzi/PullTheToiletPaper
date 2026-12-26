import type { ScreenPoint } from '../logic/paper'

export interface PointerHandlers {
  down(at: ScreenPoint): boolean
  move(at: ScreenPoint): void
  up(cancelled: boolean): void
}

export function attachPointer(canvas: HTMLElement, handlers: PointerHandlers): void {
  let trackedId: number | null = null

  const finish = (cancelled: boolean) => ({ pointerId }: PointerEvent) => {
    if (pointerId !== trackedId) return
    trackedId = null
    handlers.up(cancelled)
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    if (trackedId !== null) {
      if (!event.isPrimary) return
      // 新しい主の指が来たなら、前の指は離れたのに通知が届いていない
      trackedId = null
      handlers.up(true)
    }
    // 背景に置いた指まで追うと、別の指で紙をつかめなくなる
    if (!handlers.down(screenPoint(event))) return
    trackedId = event.pointerId
    canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === trackedId) handlers.move(screenPoint(event))
  })
  canvas.addEventListener('pointerup', finish(false))
  canvas.addEventListener('pointercancel', finish(true))
  canvas.addEventListener('lostpointercapture', finish(true))
}

export function onEveryTouch(target: EventTarget, handler: () => void): void {
  // 操作と認められるのが、触れたときか離したときかは、ブラウザで異なる
  for (const type of ['pointerdown', 'pointerup']) target.addEventListener(type, () => handler())
}

export function suppressBrowserGestures(target: Document): void {
  for (const type of ['touchmove', 'gesturestart', 'contextmenu']) {
    target.addEventListener(type, (event) => event.preventDefault(), { passive: false })
  }
}

function screenPoint({ clientX, clientY }: PointerEvent): ScreenPoint {
  return { x: clientX, y: clientY }
}

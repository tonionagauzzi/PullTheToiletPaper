import type { RegisterSWOptions } from 'virtual:pwa-register'
import { beforeEach, expect, test, vi } from 'vitest'
import { cameraOf } from './view/viewHelpers'

const { activate, sw } = vi.hoisted(() => ({
  activate: vi.fn(async () => {}),
  sw: { options: {} as RegisterSWOptions },
}))

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: RegisterSWOptions) => {
    sw.options = options
    return activate
  },
}))

// Node では WebGL を使えない
vi.mock('../src/view/scene', async (original) => {
  const { createScene } = await original<typeof import('../src/view/scene')>()
  return { createStage: () => ({ scene: createScene(), camera: cameraOf(390, 844), resize() {}, render() {} }) }
})

async function start() {
  let requested: ((time: number) => void) | null = null
  let time = 0
  const canvas = Object.assign(new EventTarget(), { clientWidth: 390, clientHeight: 844, setPointerCapture() {} })
  const page = Object.assign(new EventTarget(), { querySelector: () => canvas, hidden: false })
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('location', { search: '', reload() {} })
  vi.stubGlobal('navigator', { serviceWorker: Object.assign(new EventTarget(), { controller: {} }) })
  vi.stubGlobal('ResizeObserver', class { observe() {} })
  vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => {
    requested = callback
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    requested = null
  })
  await import('../src/main')

  const touch = (type: string, clientY = 280) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), { pointerId: 1, clientX: 195, clientY, button: 0, isPrimary: true }),
    )
  const show = (visible: boolean) => {
    page.hidden = !visible
    page.dispatchEvent(new Event('visibilitychange'))
  }
  const frames = (count: number) => {
    for (let frame = 0; frame < count && requested; frame++) {
      const callback = requested
      requested = null
      callback((time += 1000 / 60))
    }
    return requested === null
  }
  return { touch, show, frames }
}

beforeEach(() => {
  vi.resetModules()
  activate.mockClear()
})

test('画面に戻ったときだけ、更新を確認する', async () => {
  const { show } = await start()
  const update = vi.fn(async () => {})
  sw.options.onRegisteredSW!('sw.js', { update } as unknown as ServiceWorkerRegistration)
  show(false)
  expect(update).not.toHaveBeenCalled()
  show(true)
  expect(update).toHaveBeenCalledTimes(1)
})

test('つかんでいる間に見つかった版は、引き出さずに離した次のフレームで切り替える', async () => {
  const { touch, frames } = await start()
  touch('pointerdown')
  sw.options.onNeedRefresh!()
  expect(activate).not.toHaveBeenCalled()
  touch('pointercancel')
  frames(1)
  expect(activate).toHaveBeenCalledTimes(1)
})

test('途中まで引き出して描画が止まっても、切り替えない', async () => {
  const { touch, frames } = await start()
  touch('pointerdown')
  touch('pointermove', 700)
  frames(30)
  touch('pointercancel')
  sw.options.onNeedRefresh!()
  expect(frames(3000)).toBe(true)
  expect(activate).not.toHaveBeenCalled()
})

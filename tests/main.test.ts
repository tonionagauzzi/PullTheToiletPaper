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
  const reload = vi.fn()
  const workers = Object.assign(new EventTarget(), { controller: new EventTarget() })
  vi.stubGlobal('location', { search: '', reload })
  vi.stubGlobal('navigator', { serviceWorker: workers })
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
  const register = (state: object) => {
    const registration = Object.assign(new EventTarget(), { active: {}, update: vi.fn(async () => {}), ...state })
    sw.options.onRegisteredSW!('sw.js', registration as unknown as ServiceWorkerRegistration)
    return registration
  }
  return { touch, show, frames, reload, workers, register }
}

beforeEach(() => {
  vi.resetModules()
  activate.mockClear()
})

test('画面に戻ったときだけ、更新を確認する', async () => {
  const { show, register } = await start()
  const { update } = register({})
  show(false)
  expect(update).not.toHaveBeenCalled()
  show(true)
  expect(update).toHaveBeenCalledTimes(1)
})

test('つかんでいる間に見つかった版は、引き出さずに離した次のフレームで切り替える', async () => {
  const { touch, frames, register } = await start()
  touch('pointerdown')
  register({ waiting: new EventTarget() })
  expect(activate).not.toHaveBeenCalled()
  touch('pointercancel')
  frames(1)
  expect(activate).toHaveBeenCalledTimes(1)
})

test('途中まで引き出して描画が止まっても、切り替えない', async () => {
  const { touch, frames, register } = await start()
  touch('pointerdown')
  touch('pointermove', 700)
  frames(30)
  touch('pointercancel')
  register({ waiting: new EventTarget() })
  expect(frames(3000)).toBe(true)
  expect(activate).not.toHaveBeenCalled()
})

test('手つかずの間に新しい版が有効になったら、画面を再読み込みする', async () => {
  const { reload, workers } = await start()
  workers.controller = Object.assign(new EventTarget(), { state: 'activated' })
  expect(reload).not.toHaveBeenCalled()
  workers.dispatchEvent(new Event('controllerchange'))
  expect(reload).toHaveBeenCalledTimes(1)
})

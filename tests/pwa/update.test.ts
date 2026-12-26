import type { RegisterSWOptions } from 'virtual:pwa-register'
import { expect, test, vi } from 'vitest'
import type { Paper } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'
import { Updates } from '../../src/pwa/update'

const point = { x: 0, y: 0.3, z: 0.055 }

class FakeWorker extends EventTarget {
  state = 'installed'
  change(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

function setup({ controlled = true } = {}) {
  let options: RegisterSWOptions = {}
  const waiting = new FakeWorker()
  const workers = Object.assign(new EventTarget(), { controller: controlled ? new FakeWorker() : null })
  const activate = vi.fn(async () => {})
  const reload = vi.fn()
  const paper: Paper & { wants: number } = {
    settled: true,
    wants: 0,
    grab() {},
    demand: () => paper.wants,
    advance() {},
    reset() {},
  }
  const session = new Session(paper)
  const updates = new Updates(
    {
      register: (given = {}) => {
        options = given
        return activate
      },
      workers: workers as unknown as ServiceWorkerContainer,
      reload,
    },
    () => session.fresh,
  )
  const frames = (count: number) => {
    for (let frame = 0; frame < count; frame++) {
      session.advance(2)
      updates.apply()
    }
  }
  const startTakeOver = (state = 'activating') => {
    waiting.change(state)
    workers.controller = waiting
    workers.dispatchEvent(new Event('controllerchange'))
    options.onNeedReload!()
  }
  const takeOver = () => {
    startTakeOver()
    waiting.change('activated')
  }
  return { options, waiting, activate, reload, paper, session, updates, frames, startTakeOver, takeOver }
}

test('描画が止まっていても、新しい版が見つかった時点で切り替え、切り替わった時点で 1 回だけ再読み込みする', () => {
  const { options, activate, reload, takeOver } = setup()
  options.onNeedRefresh!()
  options.onNeedRefresh!()
  expect(activate).toHaveBeenCalledTimes(1)
  expect(reload).not.toHaveBeenCalled()
  takeOver()
  takeOver()
  expect(reload).toHaveBeenCalledTimes(1)
})

test('引いている間、勢いで出ている間、途中で止まっている間は、何分たっても引き出した長さが残る', () => {
  const { options, activate, reload, paper, session, frames, takeOver } = setup()
  session.grab(point)
  options.onNeedRefresh!()
  frames(10)
  paper.wants = 1 / 120
  frames(60)
  expect(session.state).toBe('dragging')
  session.release(false)
  frames(1)
  expect(session.state).toBe('coasting')
  frames(36_000)
  expect(session.state).toBe('ready')
  expect(session.pulled).toBeGreaterThan(1)
  expect(activate).not.toHaveBeenCalled()
  takeOver()
  frames(36_000)
  expect(session.pulled).toBeGreaterThan(1)
  expect(reload).not.toHaveBeenCalled()
})

test('出し切ったあとは芯の間も待ち、新しいロールに替わったフレームで切り替える', () => {
  const { options, activate, reload, paper, session, frames, takeOver } = setup()
  session.grab(point)
  paper.wants = 1
  options.onNeedRefresh!()
  frames(152)
  expect(session.state).toBe('empty')
  frames(89)
  expect(activate).not.toHaveBeenCalled()
  frames(1)
  expect(session.fresh).toBe(true)
  expect(activate).toHaveBeenCalledTimes(1)
  takeOver()
  frames(100)
  expect(reload).toHaveBeenCalledTimes(1)
})

test('新しい版が有効になるのを待つ間につかまれたら、そのロールを使い切るまで再読み込みしない', () => {
  const { options, waiting, reload, paper, session, frames, startTakeOver } = setup()
  options.onNeedRefresh!()
  startTakeOver()
  expect(reload).not.toHaveBeenCalled()
  session.grab(point)
  waiting.change('activated')
  paper.wants = 1
  frames(241)
  expect(reload).not.toHaveBeenCalled()
  frames(1)
  expect(reload).toHaveBeenCalledTimes(1)
})

test('ほかの画面が切り替えたときは、すでに有効でも、手つかずに戻るまで再読み込みしない', () => {
  const { reload, paper, session, frames, startTakeOver } = setup()
  session.grab(point)
  paper.wants = 1
  startTakeOver('activated')
  frames(241)
  expect(reload).not.toHaveBeenCalled()
  frames(1)
  expect(reload).toHaveBeenCalledTimes(1)
})

test('初回の起動で Service Worker の管理下にない画面も、新しい版が有効になったら再読み込みする', () => {
  const { options, waiting, reload } = setup({ controlled: false })
  options.onRegisteredSW!('sw.js', { waiting } as unknown as ServiceWorkerRegistration)
  options.onNeedRefresh!()
  expect(reload).not.toHaveBeenCalled()
  waiting.change('activated')
  expect(reload).toHaveBeenCalledTimes(1)
})

test('画面に戻るたびに更新を確認し、オフラインで失敗しても例外を出さない', () => {
  const { options, updates } = setup()
  updates.check()
  let checks = 0
  // vi.fn で包むと、処理されない失敗を Vitest が知らせない
  const update = () => {
    checks++
    return Promise.reject(new TypeError('オフライン'))
  }
  options.onRegisteredSW!('sw.js', { update } as unknown as ServiceWorkerRegistration)
  updates.check()
  updates.check()
  expect(checks).toBe(2)
})

test('Service Worker を使えない環境でも、例外を出さない', () => {
  const register = () => async () => {}
  const updates = new Updates({ register, workers: undefined, reload() {} }, () => true)
  expect(() => {
    updates.check()
    updates.apply()
  }).not.toThrow()
})

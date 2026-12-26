import type { registerSW } from 'virtual:pwa-register'
import { UpdateGate } from '../logic/update'

export interface UpdatePorts {
  register: typeof registerSW
  workers: ServiceWorkerContainer | undefined
  reload(): void
}

export class Updates {
  private readonly ports: UpdatePorts
  private readonly isFresh: () => boolean
  private readonly gate = new UpdateGate()
  private readonly activate: () => Promise<void>
  private registration: ServiceWorkerRegistration | undefined

  constructor(ports: UpdatePorts, isFresh: () => boolean) {
    this.ports = ports
    this.isFresh = isFresh
    this.activate = ports.register({
      onNeedRefresh: () => {
        this.gate.find()
        this.apply()
        // Service Worker の管理下にない画面には、切り替わりの通知が届かない
        if (!ports.workers?.controller) this.reloadOnceActivated(this.registration?.waiting)
      },
      // 渡さないと、遊んでいる途中でもライブラリーが再読み込みする
      onNeedReload() {},
      onRegisteredSW: (_url, registration) => {
        this.registration = registration
      },
    })
    // ほかの画面がすぐに切り替えると、ライブラリーは onNeedReload を呼ばない
    ports.workers?.addEventListener('controllerchange', () => this.reloadOnceActivated(ports.workers?.controller))
  }

  apply(): void {
    const step = this.gate.next(this.isFresh())
    if (step === 'activate') void this.activate()
    else if (step === 'reload') this.ports.reload()
  }

  check(): void {
    // オフラインでは失敗するが、次に画面に戻ったときにまた試す
    this.registration?.update().catch(() => {})
  }

  // 有効になる前に再読み込みすると、終わるまで 1 秒ほど紙を引けてしまい、その長さが失われる
  private reloadOnceActivated(worker: ServiceWorker | null | undefined): void {
    if (!worker) return
    const reloadIfActivated = () => {
      if (worker.state !== 'activated') return
      this.gate.takeOver()
      this.apply()
    }
    worker.addEventListener('statechange', reloadIfActivated)
    reloadIfActivated()
  }
}

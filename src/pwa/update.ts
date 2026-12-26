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
      // 渡さないと、遊んでいる途中でもライブラリーが再読み込みする
      onNeedReload() {},
      onRegisteredSW: (_url, registration) => this.watch(registration),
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
    // 通知を受け取れなかった版があっても、戻ったときに見つける
    this.findWaiting()
    // オフラインでは失敗するが、次に画面に戻ったときにまた試す
    this.registration?.update().catch(() => {})
  }

  // ライブラリーの onNeedRefresh は、インストールに一度失敗すると、次の版が見つかっても呼ばれないことがある
  private watch(registration: ServiceWorkerRegistration | undefined): void {
    this.registration = registration
    const watchInstalling = () =>
      registration?.installing?.addEventListener('statechange', () => this.findWaiting())
    registration?.addEventListener('updatefound', watchInstalling)
    watchInstalling()
    this.findWaiting()
  }

  private findWaiting(): void {
    const { waiting, active } = this.registration ?? {}
    // 初回のインストールでも、有効になる前に一度待機する
    if (!waiting || !active) return
    this.gate.find()
    this.apply()
    // Service Worker の管理下にない画面には、切り替わりの通知が届かない
    if (!this.ports.workers?.controller) this.reloadOnceActivated(waiting)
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

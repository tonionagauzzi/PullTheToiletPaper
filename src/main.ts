import { registerSW } from 'virtual:pwa-register'
import './style.css'
import { PaperSound } from './audio/paperSound'
import { attachPointer, onEveryTouch, suppressBrowserGestures } from './input/pointer'
import { Cloth } from './logic/cloth'
import { FrameLoop } from './logic/frame'
import { FrameMeter } from './logic/meter'
import { radiusAt } from './logic/roll'
import { Session } from './logic/session'
import { PullMonitor } from './logic/sound'
import { Updates } from './pwa/update'
import { createDebugLabel, formatReport } from './view/debugLabel'
import { createPaperMesh } from './view/paperMesh'
import { DragPlane, pickPaper } from './view/picker'
import { createRollMesh } from './view/rollMesh'
import { createStage } from './view/scene'

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const stage = createStage(canvas)
const paper = new Cloth()
const session = new Session(paper)
const rollMesh = createRollMesh()
const paperMesh = createPaperMesh(paper)
stage.scene.add(rollMesh.object, paperMesh.object)

const viewport = () => ({ camera: stage.camera, width: canvas.clientWidth, height: canvas.clientHeight })
let plane: DragPlane | null = null

function draw(): void {
  rollMesh.update(session.remaining, paper.exitAngle)
  paperMesh.update()
  stage.render()
}

const meter = new FrameMeter()
const showDebug = new URLSearchParams(location.search).has('debug') ? createDebugLabel(document.body) : null

const monitor = new PullMonitor()
const sound = new PaperSound(() => new AudioContext(), Math.random)

const updates = new Updates(
  { register: registerSW, workers: navigator.serviceWorker, reload: () => location.reload() },
  () => session.fresh,
)

const loop = new FrameLoop(
  (callback) => requestAnimationFrame(callback),
  (id) => cancelAnimationFrame(id),
  (steps, resumed) => {
    const start = performance.now()
    session.advance(steps)
    const report = meter.record(start, performance.now() - start)
    if (report) showDebug?.(formatReport(report, paper.rowCount))
    // 120 Hz の画面では、1 刻みも進まず絵が変わらないフレームが混ざる
    if (steps > 0 || resumed) draw()
    if (steps > 0) {
      monitor.advance(session.remaining, steps)
      sound.update(monitor.speed, monitor.turned)
    }
    updates.apply()
    if (session.idle) meter.pause()
    return !session.idle
  },
)

attachPointer(canvas, {
  down(at) {
    const point = pickPaper(at, paper.rows(), radiusAt(session.remaining), viewport())
    loop.wake()
    if (!point || !session.grab(point)) return false
    plane = new DragPlane(point, at, viewport())
    return true
  },
  move(at) {
    if (plane) session.moveHand(plane.toWorld(at, viewport()))
  },
  up(cancelled) {
    if (!plane) return
    plane = null
    session.release(cancelled)
  },
})
suppressBrowserGestures(document)
// 紙に触れなかった指でも音を出せるようにする
onEveryTouch(window, () => sound.unlock())

new ResizeObserver(() => {
  stage.resize()
  draw()
}).observe(canvas)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    loop.sleep()
    sound.suspend()
    // 隠れる前の速さが残っていると、戻って触れたときに、紙が動かなくても音が出る
    monitor.clear()
    meter.pause()
  } else {
    loop.wake()
    updates.check()
  }
})

// 隠れている間に描画の資源を失うと、ループが止まったままでは画面が空になる
canvas.addEventListener('webglcontextrestored', () => loop.wake())

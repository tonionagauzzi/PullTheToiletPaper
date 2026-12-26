import './style.css'
import { attachPointer, suppressBrowserGestures } from './input/pointer'
import { Cloth } from './logic/cloth'
import { FrameLoop } from './logic/frame'
import { FrameMeter } from './logic/meter'
import { radiusAt } from './logic/roll'
import { Session } from './logic/session'
import { registerServiceWorker } from './pwa/update'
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
  rollMesh.update(session.remaining)
  paperMesh.update()
  stage.render()
}

const meter = new FrameMeter()
const showDebug = new URLSearchParams(location.search).has('debug') ? createDebugLabel(document.body) : null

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

new ResizeObserver(() => {
  stage.resize()
  draw()
}).observe(canvas)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    loop.sleep()
    meter.pause()
  } else {
    loop.wake()
  }
})

// 隠れている間に描画の資源を失うと、ループが止まったままでは画面が空になる
canvas.addEventListener('webglcontextrestored', () => loop.wake())

registerServiceWorker()

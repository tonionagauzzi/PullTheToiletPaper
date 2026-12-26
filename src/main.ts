import './style.css'
import { createLengthLabel } from './hud/lengthLabel'
import { attachPointer, suppressBrowserGestures } from './input/pointer'
import { FrameLoop } from './logic/frame'
import { radiusAt } from './logic/roll'
import { Session } from './logic/session'
import { Strip } from './logic/strip'
import { registerServiceWorker } from './pwa/update'
import { createPaperMesh } from './view/paperMesh'
import { DragPlane, pickPaper } from './view/picker'
import { createRollMesh } from './view/rollMesh'
import { createStage } from './view/scene'

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const stage = createStage(canvas)
const paper = new Strip()
const session = new Session(paper)
const rollMesh = createRollMesh()
const paperMesh = createPaperMesh()
const label = createLengthLabel(document.querySelector<HTMLElement>('#length')!)
stage.scene.add(rollMesh.object, paperMesh.object)

const viewport = () => ({ camera: stage.camera, width: canvas.clientWidth, height: canvas.clientHeight })
let plane: DragPlane | null = null

function draw(): void {
  rollMesh.update(session.remaining)
  paperMesh.update(paper.rows())
  label.update(session.pulled)
  stage.render()
}

const loop = new FrameLoop(
  (callback) => requestAnimationFrame(callback),
  (id) => cancelAnimationFrame(id),
  (steps) => {
    session.advance(steps)
    draw()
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
  if (document.hidden) loop.sleep()
  else loop.wake()
})

// 隠れている間に描画の資源を失うと、ループが止まったままでは画面が空になる
canvas.addEventListener('webglcontextrestored', () => loop.wake())

registerServiceWorker()

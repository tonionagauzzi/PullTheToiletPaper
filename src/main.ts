import './style.css'
import { ROLL_LENGTH } from './config'
import { Strip } from './logic/strip'
import { registerServiceWorker } from './pwa/update'
import { createPaperMesh } from './view/paperMesh'
import { createRollMesh } from './view/rollMesh'
import { createStage } from './view/scene'

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const stage = createStage(canvas)
const strip = new Strip()
const roll = createRollMesh()
const paper = createPaperMesh()

stage.scene.add(roll.object, paper.object)
roll.update(ROLL_LENGTH)
paper.update(strip.rows())

new ResizeObserver(() => {
  stage.resize()
  stage.render()
}).observe(canvas)

registerServiceWorker()

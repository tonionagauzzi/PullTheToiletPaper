import { BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshLambertMaterial, type Object3D } from 'three'
import { CORE_RADIUS, PAPER_WIDTH, ROLL_HEIGHT } from '../config'
import { radiusAt, rotationAt } from '../logic/roll'
import { PAPER_COLOR } from './paperMesh'

const SEGMENTS = 48
const CORE_LENGTH = 0.116
const CORE_COLOR = '#C9A27A'
// 間隔が等しいと、速く回したときに逆回転に見えやすい。0 度は紙の出口で、線を置くと紙の継ぎ目に見える
const LINE_ANGLES = [75, 145, 235, 325]
const LINE_THICKNESS = 0.01
const LINE_WIDTH = 0.04
const LINE_COLOR = '#C3D0D6'

export function createRollMesh(): { readonly object: Object3D; update(remaining: number): void } {
  const object = new Group()
  object.position.y = ROLL_HEIGHT

  const paper = createCylinder(1, PAPER_WIDTH, PAPER_COLOR)
  paper.name = 'paper'
  paper.add(...createLines())

  const core = createCylinder(CORE_RADIUS, CORE_LENGTH, CORE_COLOR)
  core.name = 'core'

  object.add(paper, core)

  return {
    object,
    update(remaining) {
      const radius = radiusAt(remaining)
      paper.visible = remaining > 0
      paper.scale.set(1, radius, radius)
      paper.rotation.x = rotationAt(remaining)
    },
  }
}

function createCylinder(radius: number, length: number, color: string): Mesh {
  const geometry = new CylinderGeometry(radius, radius, length, SEGMENTS).rotateZ(Math.PI / 2)
  return new Mesh(geometry, new MeshLambertMaterial({ color }))
}

function createLines(): Mesh[] {
  const geometry = new BoxGeometry(PAPER_WIDTH, LINE_WIDTH, LINE_THICKNESS)
  const material = new MeshLambertMaterial({ color: LINE_COLOR })
  return LINE_ANGLES.map((degrees) => {
    const angle = MathUtils.degToRad(degrees)
    const line = new Mesh(geometry, material)
    line.position.set(0, Math.sin(angle), Math.cos(angle))
    line.rotation.x = -angle
    return line
  })
}

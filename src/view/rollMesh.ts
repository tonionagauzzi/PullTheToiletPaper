import {
  type BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Path,
  RingGeometry,
  Shape,
} from 'three'
import { CORE_RADIUS, CORE_THICKNESS, PAPER_WIDTH, ROLL_HEIGHT, ROLL_RADIUS } from '../config'
import { lengthAtExit, radiusAt } from '../logic/roll'
import { seamRepeats } from '../logic/seam'
import { PAPER_COLOR } from './paperMesh'
import { createSeamTexture } from './seamTexture'

const SEGMENTS = 48
const CORE_LENGTH = 0.116
const CORE_COLOR = '#C9A27A'

export function createRollMesh(): { readonly object: Object3D; update(remaining: number, exitAngle: number): void } {
  const object = new Group()
  object.position.y = ROLL_HEIGHT

  const seams = createSeamTexture()
  const faceMaterial = new MeshLambertMaterial({ color: PAPER_COLOR })

  const paper = new Mesh(
    createSurface(),
    new MeshLambertMaterial({ color: PAPER_COLOR, map: seams }),
  )
  paper.name = 'paper'

  const face = new RingGeometry(CORE_RADIUS, ROLL_RADIUS, SEGMENTS).rotateY(Math.PI / 2)
  const ends = new Group()
  ends.name = 'ends'
  ends.add(...[1, -1].map((side) => createEnd(face, faceMaterial, side)))

  object.add(paper, ends, createCore())

  return {
    object,
    update(remaining, exitAngle) {
      const radius = radiusAt(remaining)
      paper.visible = remaining > 0
      paper.scale.set(1, radius, radius)
      // 出した長さの分まで表面を回すと、模様の切れ目が出口から離れて見えてしまう
      seams.offset.y = seamRepeats(lengthAtExit(remaining))
      seams.repeat.y = seamRepeats(2 * Math.PI * radius)
      paper.rotation.x = -exitAngle
      ends.visible = paper.visible
      resizeFace(face, radius)
    },
  }
}

function createSurface(): BufferGeometry {
  const geometry = new CylinderGeometry(1, 1, PAPER_WIDTH, SEGMENTS, 1, true).rotateZ(Math.PI / 2)
  const { uv } = geometry.attributes
  // CylinderGeometry の UV は横が円周の向きで、垂れた紙とは縦と横が逆になっている
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i))
  return geometry
}

function createCore(): Mesh {
  const ring = new Shape().absarc(0, 0, CORE_RADIUS, 0, 2 * Math.PI)
  ring.holes.push(new Path().absarc(0, 0, CORE_RADIUS - CORE_THICKNESS, 0, 2 * Math.PI))
  const geometry = new ExtrudeGeometry(ring, { depth: CORE_LENGTH, bevelEnabled: false, curveSegments: SEGMENTS })
    .translate(0, 0, -CORE_LENGTH / 2)
    .rotateY(Math.PI / 2)
  const core = new Mesh(geometry, new MeshLambertMaterial({ color: CORE_COLOR }))
  core.name = 'core'
  return core
}

function createEnd(face: BufferGeometry, material: MeshLambertMaterial, side: number): Mesh {
  const end = new Mesh(face, material)
  end.name = 'end'
  end.position.x = (side * PAPER_WIDTH) / 2
  end.scale.x = side
  return end
}

// 全体の拡大率を変えると、芯の穴の大きさまで変わる
function resizeFace(face: BufferGeometry, radius: number): void {
  const { position } = face.attributes
  for (let i = position.count / 2; i < position.count; i++) {
    const y = position.getY(i)
    const z = position.getZ(i)
    const scale = radius / Math.hypot(y, z)
    position.setY(i, y * scale)
    position.setZ(i, z * scale)
  }
  position.needsUpdate = true
}

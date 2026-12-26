import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Path,
  RingGeometry,
  Shape,
} from 'three'
import { CORE_RADIUS, PAPER_WIDTH, ROLL_HEIGHT, ROLL_RADIUS } from '../config'
import { radiusAt, rotationAt } from '../logic/roll'
import { PAPER_COLOR } from './paperMesh'

const SEGMENTS = 48
const CORE_LENGTH = 0.116
const CORE_THICKNESS = 0.003
const CORE_COLOR = '#C9A27A'
const SPIRAL_TURNS = 5
const SPIRAL_WIDTH = 0.0008
const SPIRAL_LIFT = 0.0002
const SPIRAL_COLOR = '#C3D0D6'

export function createRollMesh(): { readonly object: Object3D; update(remaining: number): void } {
  const object = new Group()
  object.position.y = ROLL_HEIGHT

  const paperMaterial = new MeshLambertMaterial({ color: PAPER_COLOR })
  const spiralMaterial = new MeshLambertMaterial({ color: SPIRAL_COLOR })

  const paper = new Mesh(
    new CylinderGeometry(1, 1, PAPER_WIDTH, SEGMENTS, 1, true).rotateZ(Math.PI / 2),
    paperMaterial,
  )
  paper.name = 'paper'

  const face = new RingGeometry(CORE_RADIUS, ROLL_RADIUS, SEGMENTS).rotateY(Math.PI / 2)
  const spiral = createSpiral()
  const ends = new Group()
  ends.name = 'ends'
  ends.add(...[1, -1].map((side) => createEnd(face, paperMaterial, spiral, spiralMaterial, side)))

  object.add(paper, ends, createCore())

  return {
    object,
    update(remaining) {
      const radius = radiusAt(remaining)
      paper.visible = remaining > 0
      paper.scale.set(1, radius, radius)
      paper.rotation.x = rotationAt(remaining)
      ends.visible = paper.visible
      ends.rotation.x = paper.rotation.x
      resizeFace(face, radius)
      trimSpiral(spiral, radius)
    },
  }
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

function createEnd(
  face: BufferGeometry,
  faceMaterial: MeshLambertMaterial,
  spiral: BufferGeometry,
  spiralMaterial: MeshLambertMaterial,
  side: number,
): Object3D {
  const faceMesh = new Mesh(face, faceMaterial)
  faceMesh.name = 'end'
  const spiralMesh = new Mesh(spiral, spiralMaterial)
  spiralMesh.name = 'spiral'
  spiralMesh.position.x = SPIRAL_LIFT

  const end = new Group()
  end.position.x = (side * PAPER_WIDTH) / 2
  end.scale.x = side
  end.add(faceMesh, spiralMesh)
  return end
}

// 芯の穴の大きさは変わらないので、全体の拡大率ではなく外側の頂点だけを動かす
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

// 巻いた紙は外側からなくなるので、渦は縮めず、芯の側から順に並べて外側だけを描かないようにする
function createSpiral(): BufferGeometry {
  const steps = SPIRAL_TURNS * SEGMENTS
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= steps; i++) {
    const angle = (-2 * Math.PI * i) / SEGMENTS
    const outer = spiralRadius(i)
    for (const radius of [outer - SPIRAL_WIDTH, outer]) {
      positions.push(0, radius * Math.sin(angle), radius * Math.cos(angle))
      normals.push(1, 0, 0)
    }
    if (i < steps) indices.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2)
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new Float32BufferAttribute(normals, 3))
    .setIndex(indices)
}

function spiralRadius(step: number): number {
  return MathUtils.lerp(CORE_RADIUS, ROLL_RADIUS, step / (SPIRAL_TURNS * SEGMENTS))
}

function trimSpiral(spiral: BufferGeometry, radius: number): void {
  const progress = (radius - CORE_RADIUS) / (ROLL_RADIUS - CORE_RADIUS)
  spiral.setDrawRange(0, 6 * Math.floor(progress * SPIRAL_TURNS * SEGMENTS + 1e-9))
}

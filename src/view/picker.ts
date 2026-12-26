import { MathUtils, type PerspectiveCamera, Plane, type Ray, Raycaster, Vector2, Vector3 } from 'three'
import { DRAG_PLANE_TILT, PAPER_WIDTH, PICK_MARGIN, ROLL_HEIGHT, ROW_SPACING } from '../config'
import type { ScreenPoint, Vec3 } from '../logic/paper'

export interface Viewport { readonly camera: PerspectiveCamera; readonly width: number; readonly height: number }

export function toScreen(point: Vec3, { camera, width, height }: Viewport): ScreenPoint {
  const { x, y } = new Vector3(point.x, point.y, point.z).project(camera)
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height }
}

export function pickPaper(at: ScreenPoint, rows: readonly Vec3[], radius: number, viewport: Viewport): Vec3 | null {
  if (rows.length === 0 || viewport.width === 0 || viewport.height === 0) return null

  const edges = rows.map((row) => edgesOf(row, viewport))
  let nearest = rows[0]
  let shortest = Infinity
  let closest = Infinity
  edges.forEach((above, i) => {
    // 行が 1 つだけでもつかめるように、最後の行は自分自身と組にする
    const next = Math.min(i + 1, rows.length - 1)
    const below = edges[next]
    // 斜めから見ると行が画面で傾くので、行の中心ではなく、触れた横位置での行の高さと比べる
    const x = MathUtils.clamp(at.x, Math.min(above.left, below.left), Math.max(above.right, below.right))
    const top = above.yAt(x)
    const bottom = below.yAt(x)
    const ratio = top === bottom ? 0 : MathUtils.clamp((at.y - top) / (bottom - top), 0, 1)
    const left = MathUtils.lerp(above.left, below.left, ratio)
    const right = MathUtils.lerp(above.right, below.right, ratio)
    const distance = Math.hypot(outside(at.x, left, right), outside(at.y, Math.min(top, bottom), Math.max(top, bottom)))
    // 紙が重なって見える場所では、どの区間でも距離が 0 になるので、行の近さで選ぶ
    const toRow = Math.min(Math.abs(at.y - top), Math.abs(at.y - bottom))
    if (distance > shortest || (distance === shortest && toRow >= closest)) return
    shortest = distance
    closest = toRow
    nearest = rows[ratio < 0.5 ? i : next]
  })
  if (shortest <= PICK_MARGIN) return nearest
  return hitsRollFront(at, radius, viewport) || hitsRollEnd(at, radius, viewport) ? rows[0] : null
}

function outside(value: number, min: number, max: number): number {
  return Math.max(min - value, 0, value - max)
}

function edgesOf(center: Vec3, viewport: Viewport): { left: number; right: number; yAt(x: number): number } {
  const left = toScreen({ ...center, x: center.x - PAPER_WIDTH / 2 }, viewport)
  const right = toScreen({ ...center, x: center.x + PAPER_WIDTH / 2 }, viewport)
  return {
    left: left.x,
    right: right.x,
    yAt: (x) => MathUtils.lerp(left.y, right.y, (x - left.x) / (right.x - left.x)),
  }
}

function rollTop(radius: number, { camera }: Viewport): Vec3 {
  const { y, z } = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1).setX(0).setLength(radius)
  return { x: 0, y: ROLL_HEIGHT + y, z }
}

function hitsRollFront(at: ScreenPoint, radius: number, viewport: Viewport): boolean {
  // 出口から最初の行までは、最大で 1 間隔ぶん、行のない紙が見えている
  const { left, right, yAt } = edgesOf({ x: 0, y: ROLL_HEIGHT - ROW_SPACING, z: radius }, viewport)
  const x = MathUtils.clamp(at.x, left, right)
  const top = edgesOf(rollTop(radius, viewport), viewport).yAt(x)
  return Math.abs(at.x - x) <= PICK_MARGIN && at.y >= top - PICK_MARGIN && at.y <= yAt(x)
}

function hitsRollEnd(at: ScreenPoint, radius: number, viewport: Viewport): boolean {
  const x = (Math.sign(viewport.camera.position.x) * PAPER_WIDTH) / 2
  const hit = rayThrough(at, viewport).intersectPlane(new Plane(new Vector3(1, 0, 0), -x), new Vector3())
  return hit !== null && Math.hypot(hit.y - ROLL_HEIGHT, hit.z) <= radius
}

function rayThrough(at: ScreenPoint, { camera, width, height }: Viewport): Ray {
  const raycaster = new Raycaster()
  raycaster.setFromCamera(new Vector2((at.x / width) * 2 - 1, 1 - (at.y / height) * 2), camera)
  return raycaster.ray
}

export class DragPlane {
  private readonly plane: Plane
  private readonly offset = new Vector3()
  private hand: Vec3

  constructor(grabbed: Vec3, at: ScreenPoint, viewport: Viewport) {
    const tilt = MathUtils.degToRad(DRAG_PLANE_TILT)
    const point = new Vector3(grabbed.x, grabbed.y, grabbed.z)
    this.plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(0, Math.sin(tilt), Math.cos(tilt)), point)
    this.hand = grabbed
    const hit = this.intersect(at, viewport)
    if (hit) this.offset.subVectors(point, hit)
  }

  toWorld(at: ScreenPoint, viewport: Viewport): Vec3 {
    const hit = this.intersect(at, viewport)
    if (hit) {
      const { x, y, z } = hit.add(this.offset)
      this.hand = { x, y, z }
    }
    return this.hand
  }

  private intersect(at: ScreenPoint, viewport: Viewport): Vector3 | null {
    // 大きさが 0 だと座標が NaN になり、一度渡すと手の位置が元に戻らなくなる
    if (viewport.width === 0 || viewport.height === 0) return null
    return rayThrough(at, viewport).intersectPlane(this.plane, new Vector3())
  }
}

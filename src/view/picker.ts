import { MathUtils, type PerspectiveCamera, Plane, type Ray, Raycaster, Vector2, Vector3 } from 'three'
import { DRAG_PLANE_TILT, PAPER_WIDTH, PICK_MARGIN, ROLL_HEIGHT } from '../config'
import type { ScreenPoint, Vec3 } from '../logic/paper'

export interface Viewport { readonly camera: PerspectiveCamera; readonly width: number; readonly height: number }

export function toScreen(point: Vec3, { camera, width, height }: Viewport): ScreenPoint {
  const { x, y } = new Vector3(point.x, point.y, point.z).project(camera)
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height }
}

export function pickPaper(at: ScreenPoint, rows: readonly Vec3[], radius: number, viewport: Viewport): Vec3 | null {
  if (rows.length === 0 || viewport.width === 0 || viewport.height === 0) return null

  let nearest = rows[0]
  let shortest = Infinity
  for (const row of rows) {
    const { left, right, yAt } = edgesOf(row, viewport)
    // 斜めから見ると行が画面で傾くので、行の中心ではなく、触れた横位置での行の高さと比べる
    const distance = Math.hypot(Math.max(left - at.x, 0, at.x - right), at.y - yAt(at.x))
    if (distance >= shortest) continue
    shortest = distance
    nearest = row
  }
  if (shortest <= PICK_MARGIN) return nearest
  return hitsRollFront(at, radius, viewport) || hitsRollEnd(at, radius, viewport) ? rows[0] : null
}

function edgesOf(center: Vec3, viewport: Viewport): { left: number; right: number; yAt(x: number): number } {
  const left = toScreen({ ...center, x: center.x - PAPER_WIDTH / 2 }, viewport)
  const right = toScreen({ ...center, x: center.x + PAPER_WIDTH / 2 }, viewport)
  return {
    left: left.x,
    right: right.x,
    yAt: (x) => MathUtils.lerp(left.y, right.y, MathUtils.clamp((x - left.x) / (right.x - left.x), 0, 1)),
  }
}

function rollTop(radius: number, { camera }: Viewport): Vec3 {
  const { y, z } = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1).setX(0).setLength(radius)
  return { x: 0, y: ROLL_HEIGHT + y, z }
}

function hitsRollFront(at: ScreenPoint, radius: number, viewport: Viewport): boolean {
  const { left, right, yAt } = edgesOf({ x: 0, y: ROLL_HEIGHT, z: radius }, viewport)
  const top = edgesOf(rollTop(radius, viewport), viewport).yAt(at.x)
  return at.x >= left - PICK_MARGIN && at.x <= right + PICK_MARGIN && at.y >= top - PICK_MARGIN && at.y <= yAt(at.x)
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

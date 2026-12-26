import { MathUtils, type PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { DRAG_PLANE_TILT, PAPER_WIDTH, PICK_MARGIN, ROLL_HEIGHT } from '../config'
import type { ScreenPoint, Vec3 } from '../logic/paper'

export interface Viewport { readonly camera: PerspectiveCamera; readonly width: number; readonly height: number }

export function toScreen(point: Vec3, { camera, width, height }: Viewport): ScreenPoint {
  const { x, y } = new Vector3(point.x, point.y, point.z).project(camera)
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height }
}

export function pickPaper(at: ScreenPoint, rows: readonly Vec3[], radius: number, viewport: Viewport): Vec3 | null {
  if (rows.length === 0 || viewport.width === 0 || viewport.height === 0) return null

  const points = rows.map((row) => toScreen(row, viewport))
  const top = rollTop(radius, viewport) - PICK_MARGIN
  const bottom = Math.max(...points.map(({ y }) => y)) + PICK_MARGIN
  if (at.y < top || at.y > bottom) return null

  const distances = points.map(({ x, y }) => Math.hypot(at.x - x, at.y - y))
  const nearest = rows[distances.indexOf(Math.min(...distances))]
  const left = toScreen({ ...nearest, x: nearest.x - PAPER_WIDTH / 2 }, viewport).x - PICK_MARGIN
  const right = toScreen({ ...nearest, x: nearest.x + PAPER_WIDTH / 2 }, viewport).x + PICK_MARGIN
  return at.x >= left && at.x <= right ? nearest : null
}

function rollTop(radius: number, viewport: Viewport): number {
  const cameraUp = new Vector3().setFromMatrixColumn(viewport.camera.matrixWorld, 1)
  return toScreen(cameraUp.multiplyScalar(radius).add(new Vector3(0, ROLL_HEIGHT, 0)), viewport).y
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

  private intersect(at: ScreenPoint, { camera, width, height }: Viewport): Vector3 | null {
    // 大きさが 0 だと座標が NaN になり、一度渡すと手の位置が元に戻らなくなる
    if (width === 0 || height === 0) return null
    const raycaster = new Raycaster()
    raycaster.setFromCamera(new Vector2((at.x / width) * 2 - 1, 1 - (at.y / height) * 2), camera)
    return raycaster.ray.intersectPlane(this.plane, new Vector3())
  }
}

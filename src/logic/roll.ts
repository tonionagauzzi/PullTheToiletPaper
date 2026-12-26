import { CORE_RADIUS, DRAG_TIME, FRICTION, HANGING_LENGTH, ROLL_LENGTH, ROLL_RADIUS } from '../config'

function areaPerLength(length: number): number {
  return (ROLL_RADIUS ** 2 - CORE_RADIUS ** 2) / length
}

export function radiusAt(remaining: number, length = ROLL_LENGTH): number {
  return Math.sqrt(CORE_RADIUS ** 2 + areaPerLength(length) * remaining)
}

export function rotationAt(remaining: number, length = ROLL_LENGTH): number {
  return (2 * (ROLL_RADIUS - radiusAt(remaining, length))) / areaPerLength(length)
}

export function lengthAtExit(remaining: number): number {
  return HANGING_LENGTH + ROLL_LENGTH - remaining
}

export function coast(speed: number, dt: number): { speed: number; distance: number } {
  const frictionSpeed = FRICTION * DRAG_TIME
  const next = Math.max(0, (speed + frictionSpeed) * Math.exp(-dt / DRAG_TIME) - frictionSpeed)
  // 更新後の速さだけを使うと、止まるまでに出る長さが式より約 4 mm 短くなる
  return { speed: next, distance: ((speed + next) / 2) * dt }
}

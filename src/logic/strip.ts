import { HANGING_LENGTH, MAX_HANGING_LENGTH, ROLL_HEIGHT, ROLL_LENGTH, ROW_SPACING } from '../config'
import type { Paper, PaperStep, Vec3 } from './paper'
import { radiusAt } from './roll'

export class Strip implements Paper {
  readonly settled = true
  private remaining = ROLL_LENGTH
  private fed = 0
  private heldLength = 0

  rows(): readonly Vec3[] {
    if (this.remaining === 0) return []
    const z = radiusAt(this.remaining)
    const length = Math.min(HANGING_LENGTH + this.fed, MAX_HANGING_LENGTH)
    // 長さが間隔の倍数のとき、浮動小数点の誤差で先端の点が重複するのを防ぐ
    const spacings = Math.ceil(length / ROW_SPACING - 1e-9)
    const rows: Vec3[] = []
    for (let i = 0; i < spacings; i++) rows.push({ x: 0, y: ROLL_HEIGHT - i * ROW_SPACING, z })
    rows.push({ x: 0, y: ROLL_HEIGHT - length, z })
    return rows
  }

  grab(point: Vec3): void {
    this.heldLength = ROLL_HEIGHT - point.y
  }

  demand(hand: Vec3, _remaining: number): number {
    return Math.max(0, ROLL_HEIGHT - hand.y - this.heldLength)
  }

  advance({ feed, remaining }: PaperStep): void {
    this.fed += feed
    this.heldLength += feed
    this.remaining = remaining
  }

  reset(): void {
    this.remaining = ROLL_LENGTH
    this.fed = 0
    this.heldLength = 0
  }
}

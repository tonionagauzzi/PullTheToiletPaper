import {
  AIR_DRAG,
  BEND_STIFFNESS,
  CLOTH_COLUMNS,
  CLOTH_ITERATIONS,
  GRAVITY,
  MAX_HANGING_LENGTH,
  MAX_POINT_SPEED,
  MAX_ROWS,
  PAPER_WIDTH,
  RISE_DRAG,
  ROLL_HEIGHT,
  ROLL_LENGTH,
  ROW_SPACING,
  SETTLED_SPEED,
  SETTLED_TIME,
  SHEAR_STIFFNESS,
  SURFACE_GAP,
  TARGET_ROWS,
  TIME_STEP,
  WALL_Z,
} from '../config'
import type { Paper, PaperStep, PaperSurface, Vec3 } from './paper'
import { lengthAtExit, radiusAt } from './roll'

export interface ClothSettings {
  readonly columns: number
  readonly iterations: number
  readonly targetRows: number
  readonly maxRows: number
  readonly timeStep: number
}

const DEFAULT_SETTINGS: ClothSettings = {
  columns: CLOTH_COLUMNS,
  iterations: CLOTH_ITERATIONS,
  targetRows: TARGET_ROWS,
  maxRows: MAX_ROWS,
  timeStep: TIME_STEP,
}

const WRAPPED_ROWS = 3
const LAST_ROW = Math.round(lengthAtExit(0) / ROW_SPACING)
const BACK_Z = WALL_Z + SURFACE_GAP

export class Cloth implements Paper, PaperSurface {
  private readonly settings: ClothSettings
  private readonly capacity: number
  private readonly columnSpacing: number
  private readonly diagonal: number
  private readonly positions: Float32Array
  private readonly previous: Float32Array
  private readonly heldOffsets: Float32Array
  private readonly heldAt = { x: 0, y: 0, z: 0 }
  private remaining = ROLL_LENGTH
  private tip = 0
  private exitRow = 0
  private heldRow = -1
  private heldFloor = 0
  private quietSteps = 0

  constructor(settings: Partial<ClothSettings> = {}) {
    this.settings = { ...DEFAULT_SETTINGS, ...settings }
    const { columns, maxRows } = this.settings
    this.capacity = maxRows + WRAPPED_ROWS
    this.columnSpacing = PAPER_WIDTH / (columns - 1)
    this.diagonal = Math.hypot(this.columnSpacing, ROW_SPACING)
    this.positions = new Float32Array(this.capacity * columns * 3)
    this.previous = new Float32Array(this.capacity * columns * 3)
    this.heldOffsets = new Float32Array(columns * 3)
    this.reset()
  }

  get columns(): number {
    return this.settings.columns
  }

  get maxLines(): number {
    return this.settings.maxRows + 1
  }

  get rowCount(): number {
    return this.exitRow - this.tip + 1
  }

  get settled(): boolean {
    return this.quietSteps * this.settings.timeStep >= SETTLED_TIME
  }

  rows(): readonly Vec3[] {
    if (this.remaining === 0) return []
    const { columns } = this.settings
    const { positions } = this
    const rows: Vec3[] = []
    for (let row = this.exitRow; row >= this.tip; row--) {
      const from = this.offsetOf(row)
      let x = 0
      let y = 0
      let z = 0
      for (let i = from; i < from + columns * 3; i += 3) {
        x += positions[i]
        y += positions[i + 1]
        z += positions[i + 2]
      }
      rows.push({ x: x / columns, y: y / columns, z: z / columns })
    }
    return rows
  }

  writeSurface(points: Float32Array, lengths: Float32Array): number {
    const { columns } = this.settings
    const { positions } = this
    let line = 0
    if (this.remaining > 0) {
      const radius = radiusAt(this.remaining)
      for (let c = 0; c < columns; c++) {
        points[c * 3] = this.columnX(c)
        points[c * 3 + 1] = ROLL_HEIGHT
        points[c * 3 + 2] = radius
      }
      lengths[0] = this.distanceOf(0)
      line = 1
    }
    for (let row = this.exitRow; row >= this.tip; row--) {
      const from = this.offsetOf(row)
      const to = line * columns * 3
      for (let i = 0; i < columns * 3; i++) points[to + i] = positions[from + i]
      lengths[line] = row * ROW_SPACING
      line++
    }
    if (this.remaining > 0) {
      // 上端だけをロールに付けると、行を送り出すたびに段差が現れる
      const lift = SURFACE_GAP * (1 - this.distanceOf(this.exitRow) / ROW_SPACING)
      for (let c = 0; c < columns; c++) points[(columns + c) * 3 + 2] -= lift
    }
    return line
  }

  grab(point: Vec3): void {
    const { columns } = this.settings
    const { positions, heldOffsets } = this
    let nearest = Infinity
    this.rows().forEach(({ x, y, z }, i) => {
      const distance = Math.hypot(x - point.x, y - point.y, z - point.z)
      if (distance >= nearest) return
      nearest = distance
      this.heldRow = this.exitRow - i
    })
    if (this.heldRow < 0) return
    const from = this.offsetOf(this.heldRow)
    for (let i = 0; i < columns * 3; i += 3) {
      heldOffsets[i] = positions[from + i] - point.x
      heldOffsets[i + 1] = positions[from + i + 1] - point.y
      heldOffsets[i + 2] = positions[from + i + 2] - point.z
    }
    this.heldFloor = Math.min(0, point.z)
    this.heldAt.x = point.x
    this.heldAt.y = point.y
    this.heldAt.z = point.z
    this.quietSteps = 0
  }

  demand(hand: Vec3): number {
    if (this.heldRow < 0) return 0
    const reach = pathLength(hand.x, hand.y - ROLL_HEIGHT, this.frontOf(hand.y, hand.z), this.surface())
    const shortage = reach - this.distanceOf(this.heldRow)
    // 座標の丸め誤差まで紙として出すと、触れただけのロールが手つかずでなくなる
    return shortage > 1e-6 ? shortage : 0
  }

  advance({ feed, remaining, hand }: PaperStep): void {
    this.remaining = remaining
    if (!hand) this.heldRow = -1
    this.predict()
    this.feedRows(feed)
    if (hand) this.moveHeldRow(hand)
    this.dropHiddenRows()
    for (let i = 0; i < this.settings.iterations; i++) {
      this.solveConstraints(i % 2 === 0)
      this.limitReach()
      this.collide()
    }
    this.measureQuiet(feed)
  }

  reset(): void {
    this.remaining = ROLL_LENGTH
    this.tip = 0
    this.heldRow = -1
    this.exitRow = this.lastFreeRow()
    const surface = this.surface()
    for (let row = 0; row <= this.exitRow; row++) {
      this.placeRow(row, ROLL_HEIGHT - this.distanceOf(row), surface)
    }
    this.wrapRows()
    this.quietSteps = Math.ceil(SETTLED_TIME / this.settings.timeStep)
  }

  private predict(): void {
    const { columns, timeStep } = this.settings
    const keep = Math.exp(-AIR_DRAG * timeStep)
    const keepRising = Math.exp(-RISE_DRAG * timeStep)
    const fall = GRAVITY * timeStep ** 2
    const furthest = MAX_POINT_SPEED * timeStep
    const { positions, previous } = this
    for (let row = this.tip; row <= this.exitRow; row++) {
      const from = this.offsetOf(row)
      for (let i = from; i < from + columns * 3; i += 3) {
        let x = (positions[i] - previous[i]) * keep
        const rise = positions[i + 1] - previous[i + 1]
        let y = rise * (rise > 0 ? keepRising : keep) - fall
        let z = (positions[i + 2] - previous[i + 2]) * keep
        const moved = Math.hypot(x, y, z)
        const scale = moved > furthest ? furthest / moved : 1
        x *= scale
        y *= scale
        z *= scale
        previous[i] = positions[i]
        previous[i + 1] = positions[i + 1]
        previous[i + 2] = positions[i + 2]
        positions[i] += x
        positions[i + 1] += y
        positions[i + 2] += z
      }
    }
  }

  private feedRows(feed: number): void {
    const { columns } = this.settings
    const { positions, previous } = this
    const lead = this.exitRow
    const surface = this.surface()
    const last = this.lastFreeRow()
    for (let row = lead + 1; row <= last; row++) {
      if (this.rowCount >= this.settings.maxRows) this.tip++
      const ratio = this.distanceOf(row) / this.distanceOf(lead)
      const from = this.offsetOf(row)
      const next = this.offsetOf(lead)
      for (let c = 0; c < columns; c++) {
        const to = from + c * 3
        const dx = positions[next + c * 3] - this.columnX(c)
        const dy = positions[next + c * 3 + 1] - ROLL_HEIGHT
        const dz = positions[next + c * 3 + 2] - surface
        const speed = feed / Math.max(Math.hypot(dx, dy, dz), 1e-6)
        positions[to] = this.columnX(c) + dx * ratio
        positions[to + 1] = ROLL_HEIGHT + dy * ratio
        positions[to + 2] = surface + dz * ratio
        previous[to] = positions[to] - dx * speed
        previous[to + 1] = positions[to + 1] - dy * speed
        previous[to + 2] = positions[to + 2] - dz * speed
      }
      this.exitRow = row
    }
    this.wrapRows()
  }

  private wrapRows(): void {
    const surface = this.surface()
    for (let row = this.exitRow + 1; row <= this.topRow; row++) {
      const angle = -this.distanceOf(row) / surface
      this.placeRow(row, ROLL_HEIGHT + surface * Math.sin(angle), surface * Math.cos(angle))
    }
  }

  private dropHiddenRows(): void {
    while (this.rowCount > this.settings.targetRows && this.tip !== this.heldRow && this.isHidden(this.tip)) this.tip++
  }

  private isHidden(row: number): boolean {
    const from = this.offsetOf(row)
    for (let i = from; i < from + this.settings.columns * 3; i += 3) {
      if (this.positions[i + 1] > ROLL_HEIGHT - MAX_HANGING_LENGTH) return false
    }
    return true
  }

  private solveConstraints(downward: boolean): void {
    if (downward) {
      for (let row = this.topRow; row >= this.tip; row--) this.solveRow(row)
    } else {
      for (let row = this.tip; row <= this.topRow; row++) this.solveRow(row)
    }
  }

  private solveRow(row: number): void {
    const { columns } = this.settings
    const from = this.offsetOf(row)
    const mass = this.inverseMassOf(row)
    if (row - 1 >= this.tip) {
      const next = this.offsetOf(row - 1)
      const nextMass = this.inverseMassOf(row - 1)
      this.pullEach(columns, from, next, mass, nextMass, ROW_SPACING, 1)
      for (let c = 0; c < columns - 1; c++) {
        this.pull(from + c * 3, next + (c + 1) * 3, mass, nextMass, this.diagonal, SHEAR_STIFFNESS)
        this.pull(from + (c + 1) * 3, next + c * 3, mass, nextMass, this.diagonal, SHEAR_STIFFNESS)
      }
    }
    if (row - 2 >= this.tip) {
      this.pullEach(columns, from, this.offsetOf(row - 2), mass, this.inverseMassOf(row - 2), 2 * ROW_SPACING, BEND_STIFFNESS)
    }
    this.pullEach(columns - 1, from, from + 3, mass, mass, this.columnSpacing, 1)
  }

  private pullEach(count: number, a: number, b: number, massA: number, massB: number, rest: number, stiffness: number): void {
    for (let c = 0; c < count; c++) this.pull(a + c * 3, b + c * 3, massA, massB, rest, stiffness)
  }

  private pull(a: number, b: number, massA: number, massB: number, rest: number, stiffness: number): void {
    if (massA + massB === 0) return
    const { positions } = this
    const dx = positions[b] - positions[a]
    const dy = positions[b + 1] - positions[a + 1]
    const dz = positions[b + 2] - positions[a + 2]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (length < 1e-6) return
    const scale = (stiffness * (length - rest)) / (length * (massA + massB))
    const toA = scale * massA
    const toB = scale * massB
    positions[a] += dx * toA
    positions[a + 1] += dy * toA
    positions[a + 2] += dz * toA
    positions[b] -= dx * toB
    positions[b + 1] -= dy * toB
    positions[b + 2] -= dz * toB
  }

  private keepWithin(row: number, column: number, x: number, y: number, z: number, limit: number): void {
    const i = this.offsetOf(row) + column * 3
    const { positions } = this
    const dx = positions[i] - x
    const dy = positions[i + 1] - y
    const dz = positions[i + 2] - z
    const square = dx * dx + dy * dy + dz * dz
    if (square <= limit * limit) return
    const ratio = limit / Math.sqrt(square)
    positions[i] = x + dx * ratio
    positions[i + 1] = y + dy * ratio
    positions[i + 2] = z + dz * ratio
  }

  private collide(): void {
    const { columns } = this.settings
    const { positions } = this
    const surface = this.surface()
    for (let row = this.tip; row <= this.exitRow; row++) {
      if (row === this.heldRow) continue
      const from = this.offsetOf(row)
      for (let i = from; i < from + columns * 3; i += 3) {
        const y = positions[i + 1] - ROLL_HEIGHT
        // ロールの奥へ回り込むと、引いても前に戻ってこない
        const back = y > 0 ? 0 : BACK_Z
        if (positions[i + 2] < back) positions[i + 2] = back
        const z = positions[i + 2]
        const square = y * y + z * z
        if (square >= surface * surface) continue
        const distance = Math.sqrt(square)
        if (distance < 1e-6) {
          positions[i + 2] = surface
          continue
        }
        positions[i + 1] = ROLL_HEIGHT + (y * surface) / distance
        positions[i + 2] = (z * surface) / distance
      }
    }
  }

  private frontOf(y: number, z: number): number {
    const surface = this.surface()
    const height = y - ROLL_HEIGHT
    if (height < -surface) return Math.max(z, this.heldFloor, BACK_Z)
    const front = Math.abs(height) < surface ? Math.sqrt(surface ** 2 - height ** 2) : 0
    return Math.max(z, front)
  }

  private moveHeldRow(hand: Vec3): void {
    if (this.heldRow < 0) return
    const surface = this.surface()
    let { x, y } = hand
    let z = this.frontOf(hand.y, hand.z)
    if (this.remaining > 0) {
      const reach = pathLength(x, y - ROLL_HEIGHT, z, surface)
      const length = this.distanceOf(this.heldRow)
      if (reach > length) {
        const ratio = length / reach
        x *= ratio
        y = ROLL_HEIGHT + (y - ROLL_HEIGHT) * ratio
        z = surface + (z - surface) * ratio
      }
    }
    // 紙の終わりが離れた瞬間に、遅れていた分を 1 刻みで追いつくと紙が跳ねる
    const { heldAt } = this
    const distance = Math.hypot(x - heldAt.x, y - heldAt.y, z - heldAt.z)
    const furthest = MAX_POINT_SPEED * this.settings.timeStep
    const ratio = distance > furthest ? furthest / distance : 1
    x = heldAt.x += (x - heldAt.x) * ratio
    y = heldAt.y += (y - heldAt.y) * ratio
    z = heldAt.z += (z - heldAt.z) * ratio
    const from = this.offsetOf(this.heldRow)
    for (let c = 0; c < this.settings.columns; c++) {
      this.positions[from + c * 3] = x + this.heldOffsets[c * 3]
      this.positions[from + c * 3 + 1] = y + this.heldOffsets[c * 3 + 1]
      this.positions[from + c * 3 + 2] = this.frontOf(y + this.heldOffsets[c * 3 + 1], z + this.heldOffsets[c * 3 + 2])
    }
  }

  private limitReach(): void {
    const { columns } = this.settings
    if (this.remaining > 0) {
      const surface = this.surface()
      const from = this.heldRow < 0 ? this.tip : this.heldRow + 1
      for (let c = 0; c < columns; c++) {
        const x = this.columnX(c)
        for (let row = this.exitRow; row >= from; row--) this.keepWithin(row, c, x, ROLL_HEIGHT, surface, this.distanceOf(row))
      }
    }
    if (this.heldRow < 0) return
    const held = this.offsetOf(this.heldRow)
    for (let c = 0; c < columns; c++) {
      const x = this.positions[held + c * 3]
      const y = this.positions[held + c * 3 + 1]
      const z = this.positions[held + c * 3 + 2]
      for (let row = this.tip; row <= this.exitRow; row++) {
        this.keepWithin(row, c, x, y, z, Math.abs(row - this.heldRow) * ROW_SPACING)
      }
    }
  }

  private measureQuiet(feed: number): void {
    const quiet = feed === 0 && this.heldRow === -1 && this.remaining > 0 && this.isStill()
    this.quietSteps = quiet ? this.quietSteps + 1 : 0
  }

  private isStill(): boolean {
    const { columns, timeStep } = this.settings
    const { positions, previous } = this
    const limit = SETTLED_SPEED * timeStep
    for (let row = this.tip; row <= this.exitRow; row++) {
      const from = this.offsetOf(row)
      for (let i = from; i < from + columns * 3; i += 3) {
        const x = positions[i] - previous[i]
        const y = positions[i + 1] - previous[i + 1]
        const z = positions[i + 2] - previous[i + 2]
        if (x * x + y * y + z * z > limit * limit) return false
      }
    }
    return true
  }

  private placeRow(row: number, y: number, z: number): void {
    const from = this.offsetOf(row)
    for (let c = 0; c < this.settings.columns; c++) {
      const i = from + c * 3
      this.positions[i] = this.previous[i] = this.columnX(c)
      this.positions[i + 1] = this.previous[i + 1] = y
      this.positions[i + 2] = this.previous[i + 2] = z
    }
  }

  private get topRow(): number {
    return this.remaining === 0 ? this.exitRow : Math.min(LAST_ROW, this.exitRow + WRAPPED_ROWS)
  }

  private inverseMassOf(row: number): number {
    return row > this.exitRow || row === this.heldRow ? 0 : 1
  }

  // 足し込んで求めると誤差がたまる
  private distanceOf(row: number): number {
    return lengthAtExit(this.remaining) - row * ROW_SPACING
  }

  private lastFreeRow(): number {
    // 長さが間隔の倍数のとき、浮動小数点の誤差で最後の行が抜けるのを防ぐ
    const row = Math.floor(lengthAtExit(this.remaining) / ROW_SPACING + 1e-6)
    return Math.min(LAST_ROW, row)
  }

  private offsetOf(row: number): number {
    return (row % this.capacity) * this.settings.columns * 3
  }

  private surface(): number {
    return radiusAt(this.remaining) + SURFACE_GAP
  }

  private columnX(column: number): number {
    return column * this.columnSpacing - PAPER_WIDTH / 2
  }
}

// 直線で測ると、ロールの上や下を回り込むときに紙が足りず伸びる
function pathLength(x: number, y: number, z: number, surface: number): number {
  const distance = Math.hypot(y, z)
  if (distance <= surface) return Math.hypot(x, y, z - surface)
  const arc = Math.max(0, Math.abs(Math.atan2(y, z)) - Math.acos(surface / distance))
  const straight = arc > 0 ? Math.sqrt(distance ** 2 - surface ** 2) : Math.hypot(y, z - surface)
  return Math.hypot(x, arc * surface + straight)
}

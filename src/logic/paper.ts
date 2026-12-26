export interface Vec3 { readonly x: number; readonly y: number; readonly z: number }
export interface ScreenPoint { readonly x: number; readonly y: number }

export interface PaperStep {
  readonly feed: number
  readonly remaining: number
  readonly hand: Vec3 | null
}

export interface Paper {
  readonly settled: boolean
  rows(): readonly Vec3[]
  grab(point: Vec3): void
  demand(hand: Vec3, remaining: number): number
  advance(step: PaperStep): void
  reset(): void
}

export interface PaperSurface {
  readonly columns: number
  readonly maxLines: number
  writeSurface(points: Float32Array, lengths: Float32Array): number
}

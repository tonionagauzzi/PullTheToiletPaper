import { REPORT_INTERVAL } from '../config'

export interface FrameReport {
  readonly fps: number
  readonly slowest: number
  readonly physics: number
}

export class FrameMeter {
  private lastTime: number | null = null
  private frames = 0
  private elapsed = 0
  private slowest = 0
  private physics = 0

  record(now: number, physicsTime: number): FrameReport | null {
    const interval = this.lastTime === null ? null : now - this.lastTime
    this.lastTime = now
    if (interval === null) return null
    this.frames++
    this.elapsed += interval
    this.slowest = Math.max(this.slowest, interval)
    // iOS の Safari は時刻を 1 ms 単位に丸めるので、1 回の値では計算の重さが分からない
    this.physics += physicsTime
    if (this.elapsed < REPORT_INTERVAL) return null
    const report = {
      fps: (this.frames * 1000) / this.elapsed,
      slowest: this.slowest,
      physics: this.physics / this.frames,
    }
    this.frames = 0
    this.elapsed = 0
    this.slowest = 0
    this.physics = 0
    return report
  }

  pause(): void {
    this.lastTime = null
  }
}

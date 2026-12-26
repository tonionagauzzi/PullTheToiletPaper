import {
  ROLL_LENGTH,
  RUB_FULL_SPEED,
  RUB_HIGH_FREQUENCY,
  RUB_LOW_FREQUENCY,
  RUB_VOLUME,
  SPEED_WINDOW,
  TIME_STEP,
  TURN_INTERVAL,
} from '../config'
import { rotationAt } from './roll'

const SPEED_STEPS = Math.round(SPEED_WINDOW / TIME_STEP)
const TURN_STEPS = Math.round(TURN_INTERVAL / TIME_STEP)
const QUARTER_TURN = Math.PI / 2

export function rubVolumeAt(speed: number): number {
  return RUB_VOLUME * Math.sqrt(rubStrengthAt(speed))
}

export function rubFrequencyAt(speed: number): number {
  return RUB_LOW_FREQUENCY + (RUB_HIGH_FREQUENCY - RUB_LOW_FREQUENCY) * rubStrengthAt(speed)
}

function rubStrengthAt(speed: number): number {
  return Math.min(speed / RUB_FULL_SPEED, 1)
}

export function fillNoise(samples: Float32Array, random: () => number): void {
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1
}

export class PullMonitor {
  private readonly recentFeeds = new Float32Array(SPEED_STEPS)
  private nextFeed = 0
  private currentSpeed = 0
  private lastRemaining = ROLL_LENGTH
  private lastQuarter = 0
  private stepsSinceTurn = TURN_STEPS
  private turnPending = false
  private turnedNow = false

  get speed(): number {
    return this.currentSpeed
  }

  get turned(): boolean {
    return this.turnedNow
  }

  advance(remaining: number, steps: number): void {
    // 残りの長さが増えるのは、新しいロールに戻ったときだけ
    const feed = Math.max(0, this.lastRemaining - remaining)
    this.lastRemaining = remaining
    this.updateSpeed(feed, steps)
    this.updateTurn(remaining, steps)
  }

  clear(): void {
    this.recentFeeds.fill(0)
    this.currentSpeed = 0
    this.stepsSinceTurn = TURN_STEPS
    this.turnPending = false
    this.turnedNow = false
  }

  private updateSpeed(feed: number, steps: number): void {
    for (let i = 0; i < steps; i++) {
      this.recentFeeds[this.nextFeed] = feed / steps
      this.nextFeed = (this.nextFeed + 1) % SPEED_STEPS
    }
    // 差分だけを足し引きすると誤差が残り、紙が止まっても速さが 0 にならない
    let fed = 0
    for (let i = 0; i < SPEED_STEPS; i++) fed += this.recentFeeds[i]
    this.currentSpeed = fed / (SPEED_STEPS * TIME_STEP)
  }

  private updateTurn(remaining: number, steps: number): void {
    const quarter = Math.floor(rotationAt(remaining) / QUARTER_TURN)
    if (quarter > this.lastQuarter) this.turnPending = true
    this.lastQuarter = quarter
    this.stepsSinceTurn += steps
    this.turnedNow = this.turnPending && this.stepsSinceTurn >= TURN_STEPS
    if (!this.turnedNow) return
    this.turnPending = false
    this.stepsSinceTurn = 0
  }
}

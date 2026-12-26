import {
  EMPTY_TIME,
  MAX_FEED_PER_STEP,
  MAX_HANGING_LENGTH,
  MAX_RELEASE_SPEED,
  RELEASE_WINDOW,
  ROLL_HEIGHT,
  ROLL_LENGTH,
  TIME_STEP,
} from '../config'
import type { Paper, Vec3 } from './paper'
import { coast } from './roll'

export type SessionState = 'ready' | 'dragging' | 'coasting' | 'empty'

const RELEASE_STEPS = Math.round(RELEASE_WINDOW / TIME_STEP)
const EMPTY_STEPS = Math.round(EMPTY_TIME / TIME_STEP)

export class Session {
  private readonly paper: Paper
  private currentState: SessionState = 'ready'
  private remainingLength = ROLL_LENGTH
  private speed = 0
  private recentFeeds: number[] = []
  private emptySteps = 0
  private hand: Vec3 | null = null
  private handTarget: Vec3 | null = null

  constructor(paper: Paper) {
    this.paper = paper
  }

  get state(): SessionState {
    return this.currentState
  }

  get remaining(): number {
    return this.remainingLength
  }

  get pulled(): number {
    return ROLL_LENGTH - this.remainingLength
  }

  get idle(): boolean {
    return this.currentState === 'ready' && this.paper.settled
  }

  get fresh(): boolean {
    return this.currentState === 'ready' && this.remainingLength === ROLL_LENGTH
  }

  grab(point: Vec3): boolean {
    if (this.currentState !== 'ready' && this.currentState !== 'coasting') return false
    this.currentState = 'dragging'
    this.recentFeeds = []
    this.hand = point
    this.handTarget = point
    this.paper.grab(point)
    return true
  }

  moveHand(hand: Vec3): void {
    if (!this.handTarget) return
    this.handTarget = {
      x: withinReach(hand.x, 0),
      y: withinReach(hand.y, ROLL_HEIGHT),
      z: withinReach(hand.z, 0),
    }
  }

  release(cancelled: boolean): void {
    this.hand = null
    this.handTarget = null
    if (this.currentState !== 'dragging') return
    this.speed = cancelled ? 0 : this.releaseSpeed()
    this.currentState = this.speed > 0 ? 'coasting' : 'ready'
  }

  advance(steps: number): void {
    for (let stepsLeft = steps; stepsLeft > 0; stepsLeft--) {
      this.approachTarget(stepsLeft)
      this.step()
    }
  }

  private approachTarget(stepsLeft: number): void {
    if (!this.hand || !this.handTarget) return
    const { hand, handTarget } = this
    this.hand = {
      x: hand.x + (handTarget.x - hand.x) / stepsLeft,
      y: hand.y + (handTarget.y - hand.y) / stepsLeft,
      z: hand.z + (handTarget.z - hand.z) / stepsLeft,
    }
  }

  private step(): void {
    const wasEmpty = this.currentState === 'empty'
    const feed = this.nextFeed()
    this.remainingLength -= feed
    this.paper.advance({ feed, remaining: this.remainingLength, hand: this.hand })

    if (wasEmpty) {
      this.emptySteps++
      if (this.emptySteps === EMPTY_STEPS) this.reset()
    } else if (this.remainingLength === 0) {
      this.currentState = 'empty'
    }
  }

  private nextFeed(): number {
    if (this.currentState === 'dragging' && this.hand) {
      const demand = this.paper.demand(this.hand)
      const feed = Math.min(demand, MAX_FEED_PER_STEP, this.remainingLength)
      this.recentFeeds.push(feed)
      if (this.recentFeeds.length > RELEASE_STEPS) this.recentFeeds.shift()
      return feed
    }
    if (this.currentState === 'coasting') {
      const { speed, distance } = coast(this.speed, TIME_STEP)
      this.speed = speed
      if (speed === 0) this.currentState = 'ready'
      return Math.min(distance, this.remainingLength)
    }
    return 0
  }

  private releaseSpeed(): number {
    const fed = this.recentFeeds.reduce((sum, feed) => sum + feed, 0)
    return Math.min(fed / (RELEASE_STEPS * TIME_STEP), MAX_RELEASE_SPEED)
  }

  private reset(): void {
    this.currentState = 'ready'
    this.remainingLength = ROLL_LENGTH
    this.emptySteps = 0
    this.hand = null
    this.handTarget = null
    this.paper.reset()
  }
}

// 視線が引く平面とほぼ平行だと、指の位置がとても遠くに求まる
function withinReach(value: number, center: number): number {
  return Math.min(Math.max(value, center - MAX_HANGING_LENGTH), center + MAX_HANGING_LENGTH)
}

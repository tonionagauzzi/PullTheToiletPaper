import { MAX_STEPS_PER_FRAME, TIME_STEP } from '../config'

export class Stepper {
  private carry = 0

  advance(elapsed: number): number {
    this.carry += elapsed
    const steps = Math.floor(this.carry / TIME_STEP)
    if (steps > MAX_STEPS_PER_FRAME) {
      this.carry = 0
      return MAX_STEPS_PER_FRAME
    }
    this.carry -= steps * TIME_STEP
    return steps
  }
}

export class FrameLoop {
  private readonly requestFrame: (callback: (time: number) => void) => number
  private readonly cancelFrame: (id: number) => void
  private readonly onFrame: (steps: number, resumed: boolean) => boolean
  private stepper = new Stepper()
  private frameId: number | null = null
  private lastTime: number | null = null

  constructor(
    requestFrame: (callback: (time: number) => void) => number,
    cancelFrame: (id: number) => void,
    onFrame: (steps: number, resumed: boolean) => boolean,
  ) {
    this.requestFrame = requestFrame
    this.cancelFrame = cancelFrame
    this.onFrame = onFrame
  }

  wake(): void {
    if (this.frameId !== null) return
    this.stepper = new Stepper()
    this.lastTime = null
    this.frameId = this.requestFrame(this.frame)
  }

  sleep(): void {
    if (this.frameId === null) return
    this.cancelFrame(this.frameId)
    this.frameId = null
  }

  private readonly frame = (time: number): void => {
    const currentId = this.frameId
    const resumed = this.lastTime === null
    const elapsed = this.lastTime === null ? 0 : (time - this.lastTime) / 1000
    this.lastTime = time
    const keepGoing = this.onFrame(this.stepper.advance(elapsed), resumed)
    // onFrame の中で sleep や wake が呼ばれたときに、その指示を上書きしない
    if (this.frameId !== currentId) return
    this.frameId = keepGoing ? this.requestFrame(this.frame) : null
  }
}

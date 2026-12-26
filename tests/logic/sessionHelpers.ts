import type { Paper, PaperStep, Vec3 } from '../../src/logic/paper'

export class FakePaper implements Paper {
  settled = true
  wants = 0
  resets = 0
  steps: PaperStep[] = []
  grab(_point: Vec3): void {}
  demand(_hand: Vec3): number { return this.wants }
  advance(step: PaperStep): void { this.steps.push(step) }
  reset(): void { this.resets++ }
}

export const point: Vec3 = { x: 0, y: 0.3, z: 0.055 }

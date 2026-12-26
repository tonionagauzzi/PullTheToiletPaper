export type UpdateStep = 'none' | 'activate' | 'reload'

export class UpdateGate {
  private found = false
  private activated = false
  private takenOver = false
  private reloaded = false

  find(): void {
    this.found = true
  }

  takeOver(): void {
    this.takenOver = true
  }

  next(fresh: boolean): UpdateStep {
    if (!fresh || this.reloaded) return 'none'
    if (this.takenOver) {
      this.reloaded = true
      return 'reload'
    }
    if (this.found && !this.activated) {
      this.activated = true
      return 'activate'
    }
    return 'none'
  }
}

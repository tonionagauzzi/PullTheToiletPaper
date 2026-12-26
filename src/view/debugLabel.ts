import type { FrameReport } from '../logic/meter'

export function formatReport({ fps, slowest, physics }: FrameReport, rows: number): string {
  return `${fps.toFixed(0)} fps 最長 ${slowest.toFixed(0)} ms\n物理 ${physics.toFixed(2)} ms ${rows} 行`
}

export function createDebugLabel(parent: HTMLElement): (text: string) => void {
  const label = document.createElement('div')
  label.id = 'debug'
  parent.append(label)
  return (text) => {
    label.textContent = text
  }
}

import { SEAM_INTERVAL } from '../config'

// 垂れた紙とロールで別々に求めると、出口でミシン目がずれる
export function seamRepeats(length: number): number {
  return length / SEAM_INTERVAL
}

import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { SEAM_STRENGTH } from '../config'

const WIDTH = 128
const HEIGHT = 256
const LINE_HEIGHT = 4
const DASH = 5
const GAP = 3
const ANISOTROPY = 4

export function createSeamTexture(strength: number = SEAM_STRENGTH): DataTexture {
  const data = new Uint8Array(WIDTH * HEIGHT * 4).fill(255)
  const shade = Math.round(255 * (1 - strength))
  // 紙の端や出口に重ねると、最初の状態で継ぎ目に見える
  const top = (HEIGHT - LINE_HEIGHT) / 2
  for (let y = top; y < top + LINE_HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (x % (DASH + GAP) < DASH) data.fill(shade, (y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3)
    }
  }

  const texture = new DataTexture(data, WIDTH, HEIGHT)
  texture.colorSpace = SRGBColorSpace
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = ANISOTROPY
  texture.needsUpdate = true
  return texture
}

import type { PerspectiveCamera } from 'three'
import { createCamera, fitCamera } from '../../src/view/camera'

export function cameraOf(width: number, height: number): PerspectiveCamera {
  const camera = createCamera()
  fitCamera(camera, width, height)
  return camera
}

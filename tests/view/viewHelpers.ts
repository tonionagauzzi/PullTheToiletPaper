import { type PerspectiveCamera, Vector3 } from 'three'
import { createCamera, fitCamera } from '../../src/view/camera'

export function cameraOf(width: number, height: number): PerspectiveCamera {
  const camera = createCamera()
  fitCamera(camera, width, height)
  return camera
}

export function outwardAt(angle: number): Vector3 {
  return new Vector3(0, Math.sin(angle), Math.cos(angle))
}

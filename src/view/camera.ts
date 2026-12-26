import { MathUtils, PerspectiveCamera } from 'three'
import { CAMERA_DISTANCE, CAMERA_FOV, CAMERA_PITCH, CAMERA_TARGET, CAMERA_YAW, MIN_VISIBLE_WIDTH } from '../config'

const NEAR = 0.05
const FAR = 10

export function createCamera(): PerspectiveCamera {
  return new PerspectiveCamera(CAMERA_FOV, 1, NEAR, FAR)
}

export function fitCamera(camera: PerspectiveCamera, width: number, height: number): void {
  const aspect = width / height
  const halfFov = MathUtils.degToRad(CAMERA_FOV / 2)
  const pitch = MathUtils.degToRad(CAMERA_PITCH)
  const yaw = MathUtils.degToRad(CAMERA_YAW)
  const distance = Math.max(CAMERA_DISTANCE, MIN_VISIBLE_WIDTH / (2 * Math.tan(halfFov) * aspect))
  const { x, y, z } = CAMERA_TARGET
  camera.aspect = aspect
  camera.position.set(
    x + distance * Math.cos(pitch) * Math.sin(yaw),
    y + distance * Math.sin(pitch),
    z + distance * Math.cos(pitch) * Math.cos(yaw),
  )
  camera.lookAt(x, y, z)
  // 描画を待たずに、直後の座標の変換で使えるようにする
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, type Object3D } from 'three'
import { HOLDER_BAR_RADIUS, ROLL_HEIGHT, WALL_Z } from '../config'

const HOLDER_COLOR = '#C4CCD0'
const PLATE_WIDTH = 0.16
const PLATE_HEIGHT = 0.05
const PLATE_THICKNESS = 0.008
const ARM_WIDTH = 0.004
const ARM_HEIGHT = 0.75 * HOLDER_BAR_RADIUS
const ARM_X = 0.061
const BAR_LENGTH = 2 * ARM_X + ARM_WIDTH + 0.001
const BAR_SEGMENTS = 48

export function createHolder(): Object3D {
  const material = new MeshLambertMaterial({ color: HOLDER_COLOR })

  const plate = new Mesh(new BoxGeometry(PLATE_WIDTH, PLATE_HEIGHT, PLATE_THICKNESS), material)
  plate.position.z = WALL_Z + PLATE_THICKNESS / 2

  const armLength = -WALL_Z
  const armGeometry = new BoxGeometry(ARM_WIDTH, ARM_HEIGHT, armLength)
  const arms = [-ARM_X, ARM_X].map((x) => {
    const arm = new Mesh(armGeometry, material)
    arm.name = 'arm'
    arm.position.set(x, 0, WALL_Z + armLength / 2)
    return arm
  })

  const bar = new Mesh(
    new CylinderGeometry(HOLDER_BAR_RADIUS, HOLDER_BAR_RADIUS, BAR_LENGTH, BAR_SEGMENTS).rotateZ(Math.PI / 2),
    material,
  )
  bar.name = 'bar'

  const holder = new Group()
  holder.position.y = ROLL_HEIGHT
  holder.add(plate, ...arms, bar)
  return holder
}

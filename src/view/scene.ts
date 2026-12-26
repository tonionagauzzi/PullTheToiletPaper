import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three'
import { MAX_PIXEL_RATIO, ROLL_HEIGHT, WALL_Z } from '../config'
import { createCamera, fitCamera } from './camera'

const WALL_COLOR = '#DFF1F7'
const LIGHT_COLOR = '#FFFFFF'
// 無彩色にすると、水色の壁の前で垂れた紙が灰色に見える
const GROUND_LIGHT_COLOR = '#F6FDFF'

const FLOOR_COLOR = '#CDE5EE'
const FLOOR_WIDTH = 10
const FLOOR_FRONT_Z = 2

const HOLDER_COLOR = '#C4CCD0'
const PLATE_WIDTH = 0.16
const PLATE_HEIGHT = 0.05
const PLATE_THICKNESS = 0.008
const ARM_WIDTH = 0.006
const ARM_HEIGHT = 0.02
const ARM_X = 0.066
const ARM_FRONT_Z = 0.01
const BAR_RADIUS = 0.005

export interface Stage {
  readonly scene: Scene
  readonly camera: PerspectiveCamera
  resize(): void
  render(): void
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))

  const camera = createCamera()
  const scene = new Scene()
  scene.background = new Color(WALL_COLOR)
  scene.add(createFloor(), createHolder(), ...createLights())

  return {
    scene,
    camera,
    resize() {
      const { clientWidth, clientHeight } = canvas
      if (clientWidth === 0 || clientHeight === 0) return
      renderer.setSize(clientWidth, clientHeight, false)
      fitCamera(camera, clientWidth, clientHeight)
    },
    render() {
      renderer.render(scene, camera)
    },
  }
}

function createFloor(): Object3D {
  const depth = FLOOR_FRONT_Z - WALL_Z
  const floor = new Mesh(
    new PlaneGeometry(FLOOR_WIDTH, depth).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: FLOOR_COLOR }),
  )
  floor.position.z = WALL_Z + depth / 2
  return floor
}

function createLights(): Object3D[] {
  const directional = new DirectionalLight(LIGHT_COLOR, 0.85)
  directional.position.set(-0.3, 1.7, 1)
  return [new HemisphereLight(LIGHT_COLOR, GROUND_LIGHT_COLOR, 2.28), directional]
}

function createHolder(): Object3D {
  const material = new MeshLambertMaterial({ color: HOLDER_COLOR })

  const plate = new Mesh(new BoxGeometry(PLATE_WIDTH, PLATE_HEIGHT, PLATE_THICKNESS), material)
  plate.position.z = WALL_Z + PLATE_THICKNESS / 2

  const armLength = ARM_FRONT_Z - WALL_Z
  const armGeometry = new BoxGeometry(ARM_WIDTH, ARM_HEIGHT, armLength)
  const arms = [-ARM_X, ARM_X].map((x) => {
    const arm = new Mesh(armGeometry, material)
    arm.position.set(x, 0, WALL_Z + armLength / 2)
    return arm
  })

  const bar = new Mesh(new CylinderGeometry(BAR_RADIUS, BAR_RADIUS, 2 * ARM_X).rotateZ(Math.PI / 2), material)

  const holder = new Group()
  holder.position.y = ROLL_HEIGHT
  holder.add(plate, ...arms, bar)
  return holder
}

import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three'
import { MAX_PIXEL_RATIO, WALL_Z } from '../config'
import { createCamera, fitCamera } from './camera'
import { createHolder } from './holder'

const WALL_COLOR = '#DFF1F7'
const LIGHT_COLOR = '#FFFFFF'
// 無彩色にすると、水色の壁の前で垂れた紙が灰色に見える
const GROUND_LIGHT_COLOR = '#F6FDFF'

const FLOOR_COLOR = '#CDE5EE'
const FLOOR_WIDTH = 10
const FLOOR_FRONT_Z = 2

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

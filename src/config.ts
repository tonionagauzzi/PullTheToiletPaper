export const ROLL_LENGTH = 10
export const ROLL_RADIUS = 0.055
export const CORE_RADIUS = 0.02
export const HANGING_LENGTH = 0.12
// 縦長の画面では、ロールの中心からこの長さだけ下がカメラに写らない
export const MAX_HANGING_LENGTH = 0.8
export const PAPER_WIDTH = 0.114

export const DRAG_TIME = 0.5
export const FRICTION = 0.5
export const MAX_RELEASE_SPEED = 2.5
export const RELEASE_WINDOW = 0.08
export const EMPTY_TIME = 1.5

export const TIME_STEP = 1 / 120
export const MAX_STEPS_PER_FRAME = 5
export const ROW_SPACING = 0.02
export const MAX_FEED_PER_STEP = 3.96 * TIME_STEP

export const CLOTH_COLUMNS = 5
export const CLOTH_ITERATIONS = 8
export const TARGET_ROWS = 80
export const MAX_ROWS = 96
export const GRAVITY = 9.8
export const AIR_DRAG = 3
export const RISE_DRAG = 30
export const MAX_POINT_SPEED = 6
export const SHEAR_STIFFNESS = 0.05
export const BEND_STIFFNESS = 0.1
export const SURFACE_GAP = 0.002
export const SETTLED_SPEED = 0.01
export const SETTLED_TIME = 0.25

export const SEAM_INTERVAL = 0.228
// 紙の端や出口に重ねると、最初の状態で継ぎ目に見える
export const FIRST_SEAM = SEAM_INTERVAL / 4
// 垂れた紙はロールから浮いているので、カメラからは、紙の上端がこの長さだけ下と左にずれた表面に重なって見える
export const EXIT_OVERLAP_DOWN = 0.0007
export const EXIT_OVERLAP_LEFT = 0.00125
export const SEAM_STRENGTH = 0.12

export const ROLL_HEIGHT = 0.36
export const WALL_Z = -0.08

export const CAMERA_FOV = 35
export const CAMERA_PITCH = 25
export const CAMERA_YAW = 30
export const CAMERA_TARGET = { x: 0, y: 0.205, z: 0 }
export const CAMERA_DISTANCE = 0.95
export const MIN_VISIBLE_WIDTH = 0.24
export const MAX_PIXEL_RATIO = 2

export const PICK_MARGIN = 24
export const DRAG_PLANE_TILT = 10

export const REPORT_INTERVAL = 500

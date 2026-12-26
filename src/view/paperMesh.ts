import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
} from 'three'
import { ROW_SPACING } from '../config'
import type { PaperSurface } from '../logic/paper'
import { seamRepeats } from '../logic/seam'
import { createSeamTexture } from './seamTexture'

export const PAPER_COLOR = '#FFFFFF'

export function createPaperMesh(paper: PaperSurface): { readonly object: Object3D; update(): void } {
  const { columns, maxLines } = paper
  const points = new Float32Array(maxLines * columns * 3)
  const normals = new Float32Array(maxLines * columns * 3)
  const uvs = new Float32Array(maxLines * columns * 2)
  const lengths = new Float32Array(maxLines)

  const position = new BufferAttribute(points, 3).setUsage(DynamicDrawUsage)
  const normal = new BufferAttribute(normals, 3).setUsage(DynamicDrawUsage)
  const uv = new BufferAttribute(uvs, 2).setUsage(DynamicDrawUsage)
  const geometry = new BufferGeometry()
    .setAttribute('position', position)
    .setAttribute('normal', normal)
    .setAttribute('uv', uv)
    .setIndex(createIndices(columns, maxLines))

  const object = new Mesh(
    geometry,
    new MeshLambertMaterial({ color: PAPER_COLOR, map: createSeamTexture(), side: DoubleSide }),
  )
  // 毎フレーム形が変わるので、最初に求めた範囲で画面の外と判定されると消える
  object.frustumCulled = false

  return {
    object,
    update() {
      const lines = paper.writeSurface(points, lengths)
      writeNormals(points, lengths, normals, columns, lines, paper.exitAngle)
      writeUvs(lengths, uvs, columns, lines)
      position.needsUpdate = true
      normal.needsUpdate = true
      uv.needsUpdate = true
      geometry.setDrawRange(0, Math.max(0, lines - 1) * (columns - 1) * 6)
    },
  }
}

function createIndices(columns: number, maxLines: number): number[] {
  const indices: number[] = []
  for (let line = 0; line < maxLines - 1; line++) {
    for (let c = 0; c < columns - 1; c++) {
      const above = line * columns + c
      const below = above + columns
      indices.push(above, below, above + 1, above + 1, below, below + 1)
    }
  }
  return indices
}

function writeUvs(lengths: Float32Array, uvs: Float32Array, columns: number, lines: number): void {
  for (let line = 0; line < lines; line++) {
    for (let c = 0; c < columns; c++) {
      const i = (line * columns + c) * 2
      uvs[i] = c / (columns - 1)
      uvs[i + 1] = seamRepeats(lengths[line])
    }
  }
}

function writeNormals(
  points: Float32Array,
  lengths: Float32Array,
  normals: Float32Array,
  columns: number,
  lines: number,
  exitAngle: number,
): void {
  const outwardY = Math.sin(exitAngle)
  const outwardZ = Math.cos(exitAngle)
  for (let line = 0; line < lines; line++) {
    // 出口で紙の向きをそのまま使うと、ロールとの境目に明るさの段差が線になって見える
    const free = Math.min(1, (lengths[0] - lengths[line]) / ROW_SPACING)
    const above = Math.max(line - 1, 0) * columns
    const below = Math.min(line + 1, lines - 1) * columns
    for (let c = 0; c < columns; c++) {
      const up = (above + c) * 3
      const down = (below + c) * 3
      const left = (line * columns + Math.max(c - 1, 0)) * 3
      const right = (line * columns + Math.min(c + 1, columns - 1)) * 3
      const dx = points[down] - points[up]
      const dy = points[down + 1] - points[up + 1]
      const dz = points[down + 2] - points[up + 2]
      const ax = points[right] - points[left]
      const ay = points[right + 1] - points[left + 1]
      const az = points[right + 2] - points[left + 2]
      const x = dy * az - dz * ay
      const y = dz * ax - dx * az
      const z = dx * ay - dy * ax
      const scale = free / (Math.sqrt(x * x + y * y + z * z) || 1)
      const nx = x * scale
      const ny = y * scale + outwardY * (1 - free)
      const nz = z * scale + outwardZ * (1 - free)
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
      const i = (line * columns + c) * 3
      normals[i] = length > 0 ? nx / length : 0
      normals[i + 1] = length > 0 ? ny / length : 0
      normals[i + 2] = length > 0 ? nz / length : 1
    }
  }
}

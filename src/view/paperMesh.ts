import { DoubleSide, Mesh, MeshLambertMaterial, type Object3D, PlaneGeometry } from 'three'
import { PAPER_WIDTH } from '../config'
import type { Vec3 } from '../logic/paper'

export const PAPER_COLOR = '#FFFFFF'

export function createPaperMesh(): { readonly object: Object3D; update(rows: readonly Vec3[]): void } {
  const object = new Mesh(
    new PlaneGeometry(PAPER_WIDTH, 1),
    new MeshLambertMaterial({ color: PAPER_COLOR, side: DoubleSide }),
  )

  return {
    object,
    update(rows) {
      object.visible = rows.length > 0
      if (rows.length === 0) return
      const top = rows[0]
      const bottom = rows[rows.length - 1]
      object.position.set(top.x, (top.y + bottom.y) / 2, top.z)
      object.scale.y = top.y - bottom.y
    },
  }
}

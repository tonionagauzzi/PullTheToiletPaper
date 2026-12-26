import { BufferAttribute, Box3, DataTexture, Mesh, MeshLambertMaterial, RepeatWrapping, Triangle, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import { createPaperMesh } from '../../src/view/paperMesh'
import { createSeamTexture } from '../../src/view/seamTexture'

function setup() {
  const cloth = new Cloth()
  const paper = createPaperMesh(cloth)
  paper.update()
  const mesh = paper.object as Mesh
  const drawn = () => {
    const { index, drawRange } = mesh.geometry
    return new Set(Array.from({ length: drawRange.count }, (_, i) => index!.getX(i)))
  }
  const seamAt = (vertex: number) => mesh.geometry.attributes.uv.getY(vertex)
  return { cloth, paper, mesh, drawn, seamAt }
}

function boxOf(mesh: Mesh, vertices: Set<number>): Box3 {
  const { position } = mesh.geometry.attributes
  const box = new Box3()
  for (const v of vertices) {
    box.min.set(Math.min(box.min.x, position.getX(v)), Math.min(box.min.y, position.getY(v)), Math.min(box.min.z, position.getZ(v)))
    box.max.set(Math.max(box.max.x, position.getX(v)), Math.max(box.max.y, position.getY(v)), Math.max(box.max.z, position.getZ(v)))
  }
  return box
}

test('出口から先端まで、紙の幅で張り、手前を向く', () => {
  const { mesh, drawn } = setup()
  const { min, max } = boxOf(mesh, drawn())
  expect(max.y).toBeCloseTo(0.36, 6)
  expect(min.y).toBeCloseTo(0.24, 6)
  expect(max.x - min.x).toBeCloseTo(0.114, 6)
  for (const v of drawn()) expect(mesh.geometry.attributes.normal.getZ(v)).toBeCloseTo(1, 5)
})

test('出口と紙の上端の間が空かず、行を送り出しても上端の高さが変わらない', () => {
  const { cloth, paper, mesh, drawn } = setup()
  for (let step = 1; step <= 50; step++) {
    cloth.advance({ feed: 0.007, remaining: 10 - 0.007 * step, hand: null })
    paper.update()
    expect(boxOf(mesh, drawn()).max.y).toBeCloseTo(0.36, 3)
  }
})

test('模様は紙の長さ 0.228 m ごとに繰り返し、行が増えても先端側の模様は動かない', () => {
  const { cloth, paper, drawn, seamAt } = setup()
  const tip = () => Math.max(...drawn())
  expect(seamAt(tip())).toBeCloseTo(0, 6)
  expect(seamAt(0)).toBeCloseTo(0.12 / 0.228, 6)
  cloth.advance({ feed: 0.03, remaining: 9.97, hand: null })
  paper.update()
  expect(seamAt(tip())).toBeCloseTo(0, 6)
  expect(seamAt(0)).toBeCloseTo(0.15 / 0.228, 5)
})

test('先端側の行を外しても、残った行の模様の位置は変わらない', () => {
  const { cloth, paper, drawn, seamAt } = setup()
  let remaining = 10
  for (let step = 0; step < 200; step++) {
    remaining -= 0.02
    cloth.advance({ feed: 0.02, remaining, hand: null })
  }
  paper.update()
  expect(cloth.rowCount).toBeLessThan(200)
  for (const v of drawn()) {
    const rows = (seamAt(v) * 0.228) / 0.02
    if (v >= 5) expect(rows).toBeCloseTo(Math.round(rows), 3)
  }
  expect(seamAt(0)).toBeCloseTo(4.12 / 0.228, 4)
})

test('両面を描き、画面の外と判定されて消えることがない', () => {
  const { mesh } = setup()
  expect((mesh.material as MeshLambertMaterial).side).toBe(2)
  expect(mesh.frustumCulled).toBe(false)
})

test('ミシン目の模様を紙に貼り、長さの方向に繰り返す', () => {
  const { mesh } = setup()
  const map = (mesh.material as MeshLambertMaterial).map as DataTexture
  expect(map).toBeInstanceOf(DataTexture)
  expect(map.image.data).toEqual(createSeamTexture().image.data)
  expect(map.wrapT).toBe(RepeatWrapping)
  expect(map.version).toBeGreaterThan(0)
})

test('紙が動くたびに、模様の位置を描画に送り直す', () => {
  const { cloth, paper, mesh } = setup()
  const uv = mesh.geometry.attributes.uv as BufferAttribute
  const { version } = uv
  cloth.advance({ feed: 0.03, remaining: 9.97, hand: null })
  paper.update()
  expect(uv.version).toBeGreaterThan(version)
})

test('まっすぐ垂れた紙の三角形は、表が手前を向く', () => {
  const { mesh } = setup()
  const { index, attributes, drawRange } = mesh.geometry
  const corner = (i: number) => new Vector3().fromBufferAttribute(attributes.position, index!.getX(i))
  const triangles = Array.from({ length: drawRange.count / 3 }, (_, i) => new Triangle(corner(i * 3), corner(i * 3 + 1), corner(i * 3 + 2)))
  // 出口と最初の行は同じ高さにあり、その間の三角形はつぶれて向きがない
  const visible = triangles.filter((triangle) => triangle.getArea() > 1e-6)
  expect(visible).toHaveLength(48)
  for (const triangle of visible) expect(triangle.getNormal(new Vector3()).z).toBeCloseTo(1, 5)
})

test('最初のミシン目は紙の先端から 5.7 cm にある、太さ約 1.8 mm の破線で、濃さは引数で変わる', () => {
  const shadesOf = (strength: number) => {
    const { data, width, height } = createSeamTexture(strength).image as { data: Uint8Array; width: number; height: number }
    const dark = Array.from({ length: height }, (_, y) => y).filter((y) => data[y * width * 4] < 255)
    return { shade: data[dark[0] * width * 4], dark, height, row: Array.from({ length: width }, (_, x) => data[(dark[0] * width + x) * 4]) }
  }
  const { shade, dark, height, row } = shadesOf(0.12)
  expect(shade).toBe(224)
  expect(shadesOf(0.3).shade).toBe(179)
  expect(((dark[0] + dark.at(-1)! + 1) / 2 / height) * 0.228).toBeCloseTo(0.057, 6)
  expect(dark.at(-1)! - dark[0] + 1).toBe(dark.length)
  expect((dark.length / height) * 0.228).toBeCloseTo(0.0018, 4)
  expect(new Set(row)).toEqual(new Set([224, 255]))
})

test('斜めに引いても、紙の上端はロールと同じ向きで、行が増えるときに明るさが跳ねない', () => {
  const { cloth, paper, mesh } = setup()
  const { normal } = mesh.geometry.attributes
  const hand = { x: 0, y: 0.2, z: 0.2 }
  cloth.grab(cloth.rows()[6])
  let remaining = 10
  let rows = cloth.rowCount
  let added = 0
  let previous = 0
  for (let step = 0; step < 240; step++) {
    const feed = Math.min(0.001, cloth.demand(hand, remaining))
    remaining -= feed
    cloth.advance({ feed, remaining, hand })
    paper.update()
    expect(normal.getZ(2)).toBeCloseTo(1, 6)
    if (cloth.rowCount > rows) {
      added++
      expect(normal.getZ(7)).toBeGreaterThan(0.99)
      expect(Math.abs(normal.getZ(12) - previous)).toBeLessThan(0.05)
    }
    rows = cloth.rowCount
    previous = normal.getZ(7)
  }
  expect(added).toBeGreaterThan(2)
  expect(normal.getZ(17)).toBeLessThan(0.9)
})

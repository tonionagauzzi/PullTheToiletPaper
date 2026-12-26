# Pull The Toilet Paper 段階 3「紙の物理計算」実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** スマホで、紙が指についてきて揺れ、離すと勢いで出ながら揺れが収まり、10 m を出し切ると紙の終わりがロールから離れて落ちて、1.5 秒後に最初に戻る状態にする。

**Architecture：** 点の格子を Position Based Dynamics で解く `Cloth` を `logic` に置き、段階 2 の `Paper` インターフェイスを実装して、まっすぐな帯の `Strip` と差し替える。`Session` は変えない。描画には、確保済みの配列へ書き写す `PaperSurface` を別に設け、`view/paperMesh` がそれを読んで法線とミシン目の位置を求める。

**Tech Stack：** TypeScript 7、Vite 8、Vitest 5、Three.js 0.188.0。依存パッケージは足さない

**Spec：** `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`。段階 3 の範囲は 6 章の表、中心は 5.3、ほかに 5.4、5.5、7 章、8 章

## 完了の定義

- スマホで、紙が指についてきて揺れ、離すと勢いで出ながら揺れが収まる
- 紙は伸びて見えず、震え続けず、ロールを突き抜けない
- 画面の下へ出た紙は計算から外れ、10 m を出し切っても遅くならない
- ミシン目が紙と一緒に流れる
- `?debug` を付けて開くと fps、物理計算の時間、計算中の行の数が出て、60 fps を保てるか分かる
- 10 m を出し切ると紙の終わりがロールから離れて落ち、1.5 秒後に最初に戻る

## Global Constraints

- 入れないもの：音、更新の反映、影、紙の細かな凹凸の質感
- `logic` は Three.js、DOM、現在時刻、`Math.random` を使わない。この計画の計算に乱数は要らない。依存の向きは `main` から各モジュール、各モジュールから `logic` への一方向にする
- 座標は `Float32Array` に入れ、`advance`、`writeSurface`、`paperMesh.update` では配列もオブジェクトも確保しない。`rows()` は指が触れたときだけ呼ぶので確保してよい
- 長さの単位は m、時間は秒、画面の座標は CSS の px とする。x が右、y が上、z が手前。ロールの中心は (0, 0.36, 0)、壁は z = -0.08
- 定数は `src/config.ts` に集め、ほかのファイルに同じ値を書かない。色と、模様の画素数は使うファイルに置く。テストの期待値は数値で書く
- コードのコメントは「なぜ」だけを書く。ビルドファイルにはコメントを入れない
- テストは `npm test`、型の検査は `npm run typecheck` で動かす
- コミットは main に直接する。メッセージは日本語の 1 文とし、空行を挟んで、実装したセッションに指定された `Co-Authored-By` の行を付ける。以下のコマンドの `<モデル名>` はその値に置き換える
- push は公開サイトへの配置を伴うので、Task 7 で了承を得るまでしない

## Review Focus

設計文書に明記がなく、使う人が困りやすい条件を、起きやすい順に並べる。

1. 画面の下の端でつかみ、一気に上の端まで持ち上げた場合：紙の先端が画面に現れない。Task 3 のテスト
2. 横に揺れている紙や、持ち上げて輪になった紙に触れた場合：見えている場所でつかめる。Task 3 のテスト
3. 指を画面の上へ動かし、手の位置がロールの中や奥に入った場合：紙はロールの手前に留まり、裏へ回り込まない。Task 2 のテスト
4. 紙を持ったまま指を止めた場合：紙は震え続けずに止まる。Task 2 のテスト
5. つかんだまま 10 m を出し切った場合：紙は跳ねずに指に付いて垂れ、離すと落ちる。Task 2 のテスト

## 試作で確かめた結果

2026-12-26 に、リポジトリの外の作業用コピーで、この計画のテストとコードをすべて動かした。205 件のテストと型の検査、ビルドが通っている。Task 3 までの途中の状態でも、テストと型の検査が通ることを確かめた。

### 設計文書の値との比較

| 項目 | 設計文書 | 計画 | 理由 |
| --- | --- | --- | --- |
| 横の点、行の間隔、刻み、反復、行の上限 | 5、0.02 m、1/120 秒、8 回、96 行 | 同じ | 1.12 m 垂らして 2 秒後の伸びは 0.02%、出している途中の最大は 3.5% |
| 計算する行の目安 | 64 行 | 80 行、長さ 1.6 m | 64 行では、下の端から 0.2 秒で上の端まで持ち上げると先端が画面の高さの 83〜99% の位置に見える。72 行でも 320 × 900 で 99%。80 行なら最も悪い画面で 114% |
| 斜めの拘束の強さ | やや弱く | 1 回の反復で 0.05 | 0.5 では、横へ引いたときに縦の間隔が 20〜35% 伸びる。0.05 では速く振っても 7% ほど |
| 縦に 1 行とばした拘束の強さ | 弱く | 1 回の反復で 0.1 | 設計文書に数値がない |
| 空気抵抗 | 毎秒 3 | 上へ動く間だけ毎秒 30、ほかは 3 | 3 のままだと、激しく振ったときに先端が画面の中まで舞い上がる。落ちる速さは変わらない |
| 点の速さの上限 | なし | 6 m/s | 指が一瞬で動いたときや、紙の終わりが離れた瞬間に、紙が跳ねるのを防ぐ |
| 指までの距離 | 出口からの直線距離 | ロールの表面を回り込む最短の道のり | ロールの上へ持ち上げたとき、直線で測ると紙が足りず伸びる。下へ引くときは直線と同じ |
| 手の位置 | ロールの中心から各方向 0.8 m 以内 | 加えて、ロールの手前の面より奥へ行かせない | 10 度傾いた平面は上へ行くほど奥へ向かうので、手がロールの中に入る |
| 軸より上の紙 | 壁より奥へ行かない | z = 0 より奥へ行かない | ロールの裏へ回り込んだ紙は、引いても手前に戻らない |

### 動きと重さ

- 400 回の無作為な操作を 4 種類の画面で試した。`NaN`、ロールや壁への食い込みはなく、行は縦長の画面で 80、横向きで最大 96
- 激しい操作の途中で 5% を超えて伸びた間隔は、縦長の画面で全体の 1.1〜1.6%。1 か所だけ一瞬 5 割ほど伸びることがあるが、続かない
- 離したあと静かになるまで、ふつうの操作で 1.5〜3 秒、激しく振ったあとで長いと 10 秒を少し超える。止まらなかった例はない
- 最大の速さで 10 m を出し切っても `pulled` はちょうど 10 で、行は 80 以下。紙の終わりは 0.3 秒以内に画面の下へ消える
- 1 mm ずつ出したとき、行を送り出す瞬間の前後の動きは 1 刻み 1.5 mm 未満

Node.js 24 での計算時間は次のとおり。単位は ms で、1 フレームは 2 刻み。

| 行 | 1 刻み、続けて計算 | 1 フレーム、続けて計算 | 1 フレーム、16 ms おきに計算 |
| --- | --- | --- | --- |
| 64 | 0.097 | 0.19 | 1.11 |
| 80 | 0.122 | 0.24 | 1.34 |
| 96 | 0.145 | 0.29 | 1.55 |

- 16 ms おきに計算すると CPU の速さが上がりきらず、同じ処理が約 5 倍かかる。Chrome での実測も 80 行で 1.2〜1.4 ms なので、右の列のほうが実際の条件に近い
- スマホが 3 倍遅いなら 80 行で約 4 ms となり、目安の 4 ms ぎりぎり。続けて計算した値だけなら余裕があるように見えるので、Task 7 の実機の数値で決める
- 軽くする手順の効果は、同じ 16 ms おきの条件で次のとおり

| 変更 | 1 フレーム |
| --- | --- |
| 刻みを 1/60 秒にする | 0.62 ms |
| 反復を 5 回にする | 0.65 ms |
| 横の点を 3 にする | 0.68 ms |
| 目安を 40 行にする | 0.67 ms |
| 刻みを 1/60 秒、反復を 5 回にする | 0.43 ms |

### 画面で見た範囲

- ヘッドレスの Chrome を 390 × 844 と 844 × 390 で動かし、引く、横へ振る、上へ持ち上げる、離す、出し切る、最初に戻るを画像で確かめた。ミシン目は布の変形に追従し、紙と一緒に流れた
- 見られなかったもの：実機の fps と GPU の重さ、指で触った手触り、iOS の Safari、連続した動きのなめらかさ

## 設計の判断

| 判断 | 理由 |
| --- | --- |
| `Session` と `Paper` は変えない | `demand` が返す「あと何 m 出れば届くか」だけで足りた。伸びを防ぐ手の位置の制限は `Cloth` の中で済む |
| 描画用に `PaperSurface` を足す | `rows()` は行の中心しか返さず、毎フレーム確保する。確保済みの配列へ書き写す口を分ける |
| 描く紙の上端は、行ではなく出口に固定する | 行だけを描くと、行を送り出すたびに上端が最大 2 cm 動く |
| 行には先端から数えた番号を付け、番号から紙の上の位置を求める | 行を足しても外しても番号が変わらないので、ミシン目が飛ばない |
| ミシン目は小さな画像を 0.12 m ごとに繰り返して貼る | 頂点の色は 2 cm おきの点の間でぼけて、幅 4 cm の帯に見える。細い帯の形は、紙との前後関係の調整と別のメッシュが要る。画像は変形にそのまま追従し、濃さも `SEAM_STRENGTH` だけで変わる |
| 画像は Canvas ではなく `DataTexture` で作る | 画素の配列から作れるので、DOM のない Vitest で確かめられる |
| ミシン目は紙の端から 6 cm の位置から始める | 端に合わせると、最初の状態で出口と重なり、ロールと紙の継ぎ目に見える |
| 軽くする値は、`config.ts` を既定値とするコンストラクターの引数でも渡せる | 定数を書き換えずに、軽い設定でも紙が壊れないことをテストできる |
| 影は入れない | 設計文書 5.5 で段階 3 の計画時に決めるとしていた項目。今回の範囲から外す |

## ファイル構成

| ファイル | 役割 | タスク |
| --- | --- | --- |
| `src/config.ts` | 紙の計算とミシン目の定数を足す | 1 |
| `src/logic/paper.ts` | 描画用の `PaperSurface` を足す | 1 |
| `src/logic/cloth.ts` | 点の格子、拘束、衝突、行の出し入れ、つかんだ行 | 1、2 |
| `src/view/picker.ts` | 揺れた紙と輪になった紙をつかむ判定 | 3 |
| `src/view/seamTexture.ts` | ミシン目の画像 | 4 |
| `src/view/paperMesh.ts` | 布の描画 | 4 |
| `src/logic/strip.ts`、`tests/logic/strip.test.ts` | 削除する | 4 |
| `src/logic/meter.ts`、`src/view/debugLabel.ts` | `?debug` の数値の集計と表示 | 5 |
| `src/main.ts`、`src/style.css` | 組み立て | 4、5 |
| `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md` | 試作で変えた値を反映する | 6 |

`src/logic/session.ts`、`src/logic/roll.ts`、`src/logic/frame.ts`、`src/input/pointer.ts`、`src/view/rollMesh.ts` は変えない。

---

### Task 1：垂れる紙の計算

**Files：**
- Create: `src/logic/cloth.ts`、`tests/logic/clothHelpers.ts`
- Modify: `src/config.ts`、`src/logic/paper.ts`
- Test: `tests/logic/cloth.test.ts`

**Interfaces：**
- Consumes: `radiusAt(remaining)`、`Vec3`、`PaperStep`、`Session`
- Produces:
  - `src/logic/paper.ts` の `PaperSurface`。`writeSurface` は出口から先端の順に、1 本につき `columns` 個の点を `points` へ、先端からの紙の長さを `lengths` へ書き、書いた本数を返す

```ts
export interface PaperSurface {
  readonly columns: number
  readonly maxLines: number
  writeSurface(points: Float32Array, lengths: Float32Array): number
}
```

  - `class Cloth implements PaperSurface`。コンストラクターは `(settings: Partial<ClothSettings> = {})`。ほかに `rowCount: number`、`settled: boolean`、`rows(): readonly Vec3[]`、`advance(step: PaperStep): void`、`reset(): void` を持つ

- [ ] **Step 1：この計画をコミットする**

```bash
git add docs
git commit -m "段階 3 の実装計画を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

- [ ] **Step 2：定数と型を書く**

`src/config.ts` の `MAX_FEED_PER_STEP` を次の行に替え、その下に続きを足す。刻みを 1/60 秒に変えても、紙を引ける速さが半分にならない。`MAX_HANGING_LENGTH` の値は変えず、コメントを「縦長の画面では、ロールの中心からこの長さだけ下がカメラに写らない」に直す。

```ts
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

export const SEAM_INTERVAL = 0.12
export const SEAM_STRENGTH = 0.12
```

`AIR_DRAG` と `RISE_DRAG` は毎秒の減衰、`SEAM_STRENGTH` は 0 で無地、1 で黒。`src/logic/paper.ts` に上の `PaperSurface` を足す。

- [ ] **Step 3：テストの補助を `tests/logic/clothHelpers.ts` に書く**

```ts
import { expect } from 'vitest'
import type { Cloth } from '../../src/logic/cloth'
import { radiusAt } from '../../src/logic/roll'
import type { Session } from '../../src/logic/session'

export function surfaceOf(cloth: Cloth) {
  const { columns } = cloth
  const points = new Float32Array(cloth.maxLines * columns * 3)
  const lengths = new Float32Array(cloth.maxLines)
  const lines = cloth.writeSurface(points, lengths)
  const at = (line: number, column: number) => [...points.subarray((line * columns + column) * 3, (line * columns + column) * 3 + 3)]
  const all = Array.from({ length: lines * columns }, (_, i) => at(Math.floor(i / columns), i % columns))
  return { lines, lengths: [...lengths.subarray(0, lines)], at, all, columns }
}

export function stretchOf(cloth: Cloth): number {
  const { lines, at, columns } = surfaceOf(cloth)
  let most = 0
  for (let line = lines - cloth.rowCount; line < lines - 1; line++) {
    for (let c = 0; c < columns; c++) {
      const [a, b] = [at(line, c), at(line + 1, c)]
      most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.02 - 1)
    }
  }
  return most
}

export function expectOutsideObstacles(cloth: Cloth, remaining: number): void {
  for (const [x, y, z] of surfaceOf(cloth).all) {
    expect(Number.isFinite(x + y + z)).toBe(true)
    expect(z).toBeGreaterThan(-0.08)
    if (remaining > 0) expect(Math.hypot(y - 0.36, z)).toBeGreaterThan(radiusAt(remaining))
  }
}

export function feed(cloth: Cloth, from: number, to: number, step = 0.01): void {
  for (let remaining = from; remaining > to; ) {
    const length = Math.min(step, remaining - to)
    remaining = remaining - length < to + 1e-9 ? to : remaining - length
    cloth.advance({ feed: length, remaining, hand: null })
  }
}

export function rest(cloth: Cloth, remaining: number, steps: number): void {
  for (let step = 0; step < steps; step++) cloth.advance({ feed: 0, remaining, hand: null })
}

export function hang(cloth: Cloth, session: Session): void {
  for (let pull = 0; pull < 3; pull++) {
    session.grab(cloth.rows()[0])
    session.moveHand({ x: 0, y: -0.44, z: 0.1 })
    session.advance(40)
    session.release(true)
    for (let step = 0; step < 120; step++) session.advance(1)
  }
}
```

- [ ] **Step 4：失敗するテストを `tests/logic/cloth.test.ts` に書く**

```ts
import { describe, expect, test } from 'vitest'
import { Cloth, type ClothSettings } from '../../src/logic/cloth'
import { expectOutsideObstacles, feed, rest, stretchOf, surfaceOf } from './clothHelpers'

describe('垂れる', () => {
  test('最初はロールの手前側から 0.12 m、まっすぐ垂れて静かにしている', () => {
    const cloth = new Cloth()
    const rows = cloth.rows()
    expect(rows).toHaveLength(7)
    expect(rows[0].y).toBeCloseTo(0.36, 6)
    expect(rows[6].y).toBeCloseTo(0.24, 6)
    for (const { x, z } of rows) {
      expect(x).toBeCloseTo(0, 6)
      expect(z).toBeCloseTo(0.057, 6)
    }
    expect(cloth.settled).toBe(true)
  })

  test('垂らして 2 秒進めると、伸びは 3% 未満で、紙の長さの分だけ下がる', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 9)
    rest(cloth, 9, 240)
    expect(stretchOf(cloth)).toBeLessThan(0.03)
    expect(cloth.rows().at(-1)!.y).toBeCloseTo(0.36 - 1.12, 2)
  })

  test('出し終えて 5 秒以内に静かになり、震え続けない', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 9)
    expect(cloth.settled).toBe(false)
    rest(cloth, 9, 600)
    expect(cloth.settled).toBe(true)
    const before = cloth.rows()
    rest(cloth, 9, 120)
    cloth.rows().forEach(({ x, y, z }, i) => {
      expect(Math.hypot(x - before[i].x, y - before[i].y, z - before[i].z)).toBeLessThan(0.001)
    })
  })

  test.each([9.5, 0.5])('残り %d m からゆっくり出しても、行を送り出す瞬間に紙が跳ねない', (start) => {
    const cloth = new Cloth()
    feed(cloth, 10, start, 0.02)
    rest(cloth, start, 600)
    let remaining = start
    for (let step = 0; step < 240; step++) {
      const before = surfaceOf(cloth)
      remaining -= 0.001
      cloth.advance({ feed: 0.001, remaining, hand: null })
      const after = surfaceOf(cloth)
      const added = Math.round((after.lengths[1] - before.lengths[1]) / 0.02)
      for (let line = 1; line < 11; line++) {
        const [, y, z] = before.at(line, 2)
        const [, nextY, nextZ] = after.at(line + added, 2)
        expect(y - nextY).toBeGreaterThan(-0.0005)
        expect(y - nextY).toBeLessThan(0.0025)
        expect(Math.abs(nextZ - z)).toBeLessThan(0.0015)
      }
    }
  })
})

describe('引き出し続ける', () => {
  test('行は 0.02 m おきに抜けも重複もなく並び、80 行を超えた分は先端側から外れる', () => {
    const cloth = new Cloth()
    let tip = 0
    for (let remaining = 10; remaining > 5; remaining -= 0.02) {
      cloth.advance({ feed: 0.02, remaining, hand: null })
      const { lengths, lines } = surfaceOf(cloth)
      for (let line = 2; line < lines; line++) expect(lengths[line - 1] - lengths[line]).toBeCloseTo(0.02, 5)
      expect(lengths[lines - 1]).toBeGreaterThanOrEqual(tip)
      tip = lengths[lines - 1]
    }
    rest(cloth, 5, 240)
    expect(cloth.rowCount).toBe(80)
    expect(tip).toBeGreaterThan(3)
  })
})

describe('軽くする設定', () => {
  test.each<[string, Partial<ClothSettings>]>([
    ['反復 5 回', { iterations: 5 }],
    ['目安 64 行', { targetRows: 64 }],
    ['横 3 点', { columns: 3 }],
    ['刻み 1/60 秒', { timeStep: 1 / 60 }],
    ['すべて', { iterations: 5, targetRows: 64, columns: 3, timeStep: 1 / 60 }],
  ])('%s でも、伸びは 3% 未満で静かになる', (_, settings) => {
    const cloth = new Cloth(settings)
    feed(cloth, 10, 8)
    rest(cloth, 8, 600)
    expect(stretchOf(cloth)).toBeLessThan(0.03)
    expect(cloth.settled).toBe(true)
    expectOutsideObstacles(cloth, 8)
  })
})
```

- [ ] **Step 5：失敗することを確かめる**

Run: `npm test -- tests/logic/cloth.test.ts`
Expected: `src/logic/cloth` を読み込めずに FAIL

- [ ] **Step 6：`src/logic/cloth.ts` の格子と行の出し入れを書く**

```ts
export interface ClothSettings {
  readonly columns: number
  readonly iterations: number
  readonly targetRows: number
  readonly maxRows: number
  readonly timeStep: number
}
```

既定値は `config.ts` の `CLOTH_COLUMNS`、`CLOTH_ITERATIONS`、`TARGET_ROWS`、`MAX_ROWS`、`TIME_STEP`。

行と配列の約束：
- 行は先端を 0 として、ロールへ向かって番号を増やす。最後の行は `LAST_ROW = Math.round((HANGING_LENGTH + ROLL_LENGTH) / ROW_SPACING)` で 506
- `distanceOf(row)` は出口から行までの紙の長さで、`HANGING_LENGTH + ROLL_LENGTH - remaining - row * ROW_SPACING`。まだ出ていない行では負になる。`remaining` から毎回求め、足し込まない
- `WRAPPED_ROWS` はロールに沿わせる行の数で 3、`BACK_Z` は壁の手前の限界で `WALL_Z + SURFACE_GAP`
- `lastFreeRow()` は `distanceOf` が 0 以上になる最大の番号。割り算に `1e-6` を足してから切り捨て、`LAST_ROW` を上限とする
- `positions` と `previous` は `(maxRows + 3) * columns * 3` 個。行の置き場所 `offsetOf(row)` は `(row % (maxRows + 3)) * columns * 3`。`inverseMass` は行ごとに 1 つで、0 は動かない行
- `tip` は計算中の最も先端の行、`exitRow` は出口を過ぎた最後の行、`topRow` はロールに沿わせた最後の行。`rowCount` は `exitRow - tip + 1`
- `heldRow` はつかんだ行の番号で、なければ -1。この Task では常に -1
- `surface()` は `radiusAt(remaining) + SURFACE_GAP`、`columnX(c)` は紙の左端 -0.057 からの等間隔
- `placeRow(row, y, z)` は行をまっすぐ置き、`previous` も同じ値にする

`advance` の順序は次のとおり。

```ts
  advance({ feed, remaining, hand }: PaperStep): void {
    this.remaining = remaining
    if (!hand) this.heldRow = -1
    this.predict()
    this.feedRows(feed)
    if (hand) this.moveHeldRow(hand)
    this.dropHiddenRows()
    for (let i = 0; i < this.settings.iterations; i++) {
      this.solveConstraints(i % 2 === 0)
      this.limitReach()
      this.collide()
    }
    this.measureQuiet(feed)
  }
```

`moveHeldRow` は Task 2 で足す。ここでは `if (hand)` の行を省く。

```ts
  private predict(): void {
    const { columns, timeStep } = this.settings
    const keep = Math.exp(-AIR_DRAG * timeStep)
    const keepRising = Math.exp(-RISE_DRAG * timeStep)
    const fall = GRAVITY * timeStep ** 2
    const furthest = MAX_POINT_SPEED * timeStep
    const { positions, previous } = this
    for (let row = this.tip; row <= this.exitRow; row++) {
      const from = this.offsetOf(row)
      for (let i = from; i < from + columns * 3; i += 3) {
        let x = (positions[i] - previous[i]) * keep
        const rise = positions[i + 1] - previous[i + 1]
        let y = rise * (rise > 0 ? keepRising : keep) - fall
        let z = (positions[i + 2] - previous[i + 2]) * keep
        const moved = Math.hypot(x, y, z)
        const scale = moved > furthest ? furthest / moved : 1
        x *= scale
        y *= scale
        z *= scale
        previous[i] = positions[i]
        previous[i + 1] = positions[i + 1]
        previous[i + 2] = positions[i + 2]
        positions[i] += x
        positions[i + 1] += y
        positions[i + 2] += z
      }
      this.inverseMass[row % this.capacity] = 1
    }
  }

  private feedRows(feed: number): void {
    const { columns } = this.settings
    const { positions, previous } = this
    const lead = this.exitRow
    const surface = this.surface()
    const last = this.lastFreeRow()
    for (let row = lead + 1; row <= last; row++) {
      if (this.rowCount >= this.settings.maxRows) this.tip++
      const ratio = this.distanceOf(row) / this.distanceOf(lead)
      const from = this.offsetOf(row)
      const next = this.offsetOf(lead)
      for (let c = 0; c < columns; c++) {
        const to = from + c * 3
        const dx = positions[next + c * 3] - this.columnX(c)
        const dy = positions[next + c * 3 + 1] - ROLL_HEIGHT
        const dz = positions[next + c * 3 + 2] - surface
        const speed = feed / Math.max(Math.hypot(dx, dy, dz), 1e-6)
        positions[to] = this.columnX(c) + dx * ratio
        positions[to + 1] = ROLL_HEIGHT + dy * ratio
        positions[to + 2] = surface + dz * ratio
        previous[to] = positions[to] - dx * speed
        previous[to + 1] = positions[to + 1] - dy * speed
        previous[to + 2] = positions[to + 2] - dz * speed
      }
      this.inverseMass[row % this.capacity] = 1
      this.exitRow = row
    }
    this.wrapRows()
  }

  private wrapRows(): void {
    this.topRow = this.remaining === 0 ? this.exitRow : Math.min(LAST_ROW, this.exitRow + WRAPPED_ROWS)
    const surface = this.surface()
    for (let row = this.exitRow + 1; row <= this.topRow; row++) {
      const angle = -this.distanceOf(row) / surface
      this.placeRow(row, ROLL_HEIGHT + surface * Math.sin(angle), surface * Math.cos(angle))
      this.inverseMass[row % this.capacity] = 0
    }
  }
```

- `dropHiddenRows`：`rowCount` が `targetRows` を超え、先端の行の全点の y が `ROLL_HEIGHT - MAX_HANGING_LENGTH` 以下である間、`tip` を 1 つ進める。つかんだ行では止まる
- `reset`：`tip` を 0、`remaining` を `ROLL_LENGTH` に戻し、0 から `lastFreeRow()` までの行を `z = surface()` にまっすぐ置いて `inverseMass` を 1 にする。`wrapRows` を呼び、`settled` が `true` になる状態にする。コンストラクターからも呼ぶ
- `rows()`：`exitRow` から `tip` の順に行の中心を返す。`remaining` が 0 なら空
- `writeSurface`：`remaining` が 0 より大きければ、最初の 1 本に出口の点 `(columnX(c), ROLL_HEIGHT, surface())` と `distanceOf(0)` を書く。続けて `exitRow` から `tip` の順に、点と `row * ROW_SPACING` を書く。`maxLines` は `maxRows + 1`

- [ ] **Step 7：拘束と衝突を書く**

`solveConstraints(downward)` は `topRow` から `tip` の順、`false` なら逆の順に、各行で次を解く。両端の `inverseMass` がどちらも 0 の組は飛ばす。

1. 1 つ先端側の行との同じ列：長さ `ROW_SPACING`、強さ 1
2. 1 つ先端側の行との斜め 2 方向：長さ `Math.hypot(列の間隔, ROW_SPACING)`、強さ `SHEAR_STIFFNESS`
3. 2 つ先端側の行との同じ列：長さ `2 * ROW_SPACING`、強さ `BEND_STIFFNESS`
4. 動く行なら、横の隣どうし：長さは列の間隔、強さ 1

```ts
  private pull(a: number, b: number, massA: number, massB: number, rest: number, stiffness: number): void {
    const { positions } = this
    const dx = positions[b] - positions[a]
    const dy = positions[b + 1] - positions[a + 1]
    const dz = positions[b + 2] - positions[a + 2]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (length < 1e-6) return
    const scale = (stiffness * (length - rest)) / (length * (massA + massB))
    const toA = scale * massA
    const toB = scale * massB
    positions[a] += dx * toA
    positions[a + 1] += dy * toA
    positions[a + 2] += dz * toA
    positions[b] -= dx * toB
    positions[b + 1] -= dy * toB
    positions[b + 2] -= dz * toB
  }

  private keepWithin(row: number, column: number, x: number, y: number, z: number, limit: number): void {
    if (this.inverseMass[row % this.capacity] === 0) return
    const i = this.offsetOf(row) + column * 3
    const { positions } = this
    const dx = positions[i] - x
    const dy = positions[i + 1] - y
    const dz = positions[i + 2] - z
    const square = dx * dx + dy * dy + dz * dz
    if (square <= limit * limit) return
    const ratio = limit / Math.sqrt(square)
    positions[i] = x + dx * ratio
    positions[i + 1] = y + dy * ratio
    positions[i + 2] = z + dz * ratio
  }

  private collide(): void {
    const { columns } = this.settings
    const { positions } = this
    const surface = this.surface()
    for (let row = this.tip; row <= this.exitRow; row++) {
      if (this.inverseMass[row % this.capacity] === 0) continue
      const from = this.offsetOf(row)
      for (let i = from; i < from + columns * 3; i += 3) {
        const y = positions[i + 1] - ROLL_HEIGHT
        // ロールの奥へ回り込むと、引いても前に戻ってこない
        const back = y > 0 ? 0 : BACK_Z
        if (positions[i + 2] < back) positions[i + 2] = back
        const z = positions[i + 2]
        const square = y * y + z * z
        if (square >= surface * surface) continue
        const distance = Math.sqrt(square)
        if (distance < 1e-6) {
          positions[i + 2] = surface
          continue
        }
        positions[i + 1] = ROLL_HEIGHT + (y * surface) / distance
        positions[i + 2] = (z * surface) / distance
      }
    }
  }
```

- `limitReach`：全列の動く行を、出口の点 `(columnX(c), ROLL_HEIGHT, surface())` から `distanceOf(row)` 以内に `keepWithin` で収める。`remaining` が 0 なら何もしない
- `measureQuiet(feed)`：`feed` が 0、つかんでおらず、`remaining` が 0 より大きく、全点の 1 刻みの動きが `SETTLED_SPEED * timeStep` 以下なら `quietSteps` を 1 増やし、そうでなければ 0 に戻す
- `settled`：`quietSteps * timeStep >= SETTLED_TIME`

- [ ] **Step 8：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし。`hang` はまだ使われないが、`cloth.rows()` と `Session` の型だけで検査に通る

- [ ] **Step 9：コミットする**

```bash
git add src tests
git commit -m "垂れて揺れる紙の計算を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 2：つかんで引く、出し切る

**Files：**
- Modify: `src/logic/cloth.ts`
- Test: `tests/logic/clothHold.test.ts`

**Interfaces：**
- Consumes: Task 1 の `Cloth` と `clothHelpers.ts`、既存の `Session`
- Produces: `class Cloth implements Paper, PaperSurface`。`grab(point: Vec3): void` と `demand(hand: Vec3, remaining: number): number` が加わる

- [ ] **Step 1：失敗するテストを `tests/logic/clothHold.test.ts` に書く**

`Session.advance(n)` は n 刻みかけて手を目標へ近づけるので、手を止めて待つ場面では `advance(1)` を繰り返す。

```ts
import { describe, expect, test } from 'vitest'
import { Cloth } from '../../src/logic/cloth'
import type { Vec3 } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'
import { expectOutsideObstacles, feed, hang, stretchOf, surfaceOf } from './clothHelpers'

function pullAll(session: Session, onStep: () => void): void {
  const finished = () => session.state === 'empty'
  while (!finished()) {
    session.grab({ x: 0, y: 0.36, z: 0.057 })
    session.moveHand({ x: 0, y: -0.44, z: 0.19 })
    for (let step = 0; step < 26 && !finished(); step++) {
      session.advance(1)
      onStep()
    }
    session.release(false)
  }
}

describe('つかむ', () => {
  const grabbed = (row = 3) => {
    const cloth = new Cloth()
    const point = cloth.rows()[row]
    cloth.grab(point)
    return { cloth, point }
  }

  test('つかんだ点から動かなければ何も求めず、下へ動かした分だけ求める', () => {
    const { cloth, point } = grabbed()
    expect(cloth.demand(point, 10)).toBeCloseTo(0, 6)
    expect(cloth.demand({ ...point, y: point.y - 0.05 }, 10)).toBeCloseTo(0.05, 6)
  })

  test('指を上へ戻しても求めず、たるんだ分を過ぎてから再び求める', () => {
    const { cloth, point } = grabbed()
    const hand = { ...point, y: point.y - 0.1 }
    cloth.advance({ feed: 0.1, remaining: 9.9, hand })
    expect(cloth.demand({ ...point, y: point.y - 0.02 }, 9.9)).toBe(0)
    expect(cloth.demand({ ...point, y: point.y - 0.13 }, 9.9)).toBeCloseTo(0.03, 3)
  })

  test('ロールの上へ持ち上げるときは、表面を回り込む長さを求める', () => {
    const { cloth } = grabbed(0)
    expect(cloth.demand({ x: 0, y: 0.42, z: 0 }, 10)).toBeCloseTo(0.0902, 4)
  })

  test('つかんだ行は、届く範囲で指と同じ位置に来る', () => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    session.grab(cloth.rows()[3])
    const hand: Vec3 = { x: 0.05, y: 0.1, z: 0.1 }
    session.moveHand(hand)
    session.advance(60)
    const nearest = Math.min(...cloth.rows().map(({ x, y, z }) => Math.hypot(x - hand.x, y - hand.y, z - hand.z)))
    expect(nearest).toBeLessThan(0.001)
  })

  test('左右に速く振っても、伸びは 10% 未満で、ロールと壁を突き抜けず、離すと静かになる', () => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    session.grab(cloth.rows()[4])
    for (let step = 1; step <= 360; step++) {
      const time = step / 120
      session.moveHand({ x: 0.13 * Math.sin(20 * time), y: 0.28 - 0.3 * Math.min(1, time), z: 0.1 })
      session.advance(1)
      expect(stretchOf(cloth)).toBeLessThan(0.1)
      expectOutsideObstacles(cloth, session.remaining)
    }
    session.release(false)
    for (let step = 0; step < 1200 && !session.idle; step++) session.advance(1)
    expect(session.idle).toBe(true)
  })

  test.each([
    ['たるませて', { x: 0.1, y: 0.25, z: 0.12 }],
    ['張って', { x: 0.13, y: 0.05, z: 0.1 }],
  ])('%s持ったまま指を止めると、紙は 4 秒以内に動かなくなる', (_, hand) => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    session.grab(cloth.rows()[4])
    session.moveHand({ x: 0, y: 0, z: 0.1 })
    session.advance(60)
    session.moveHand(hand)
    for (let step = 0; step < 480; step++) session.advance(1)
    const before = surfaceOf(cloth).all
    session.advance(1)
    surfaceOf(cloth).all.forEach(([x, y, z], i) => {
      expect(Math.hypot(x - before[i][0], y - before[i][1], z - before[i][2])).toBeLessThan(0.00005)
    })
  })

  test('長く垂れた紙を上下左右に激しく振っても、先端は画面の下の外に留まる', () => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    hang(cloth, session)
    session.grab(cloth.rows()[12])
    let highest = -1
    for (let step = 1; step <= 360; step++) {
      const time = step / 120
      session.moveHand({ x: 0.1 * Math.sin(9 * time), y: 0.15 + 0.3 * Math.sin(12 * time), z: 0.08 })
      session.advance(1)
      highest = Math.max(highest, cloth.rows().at(-1)!.y)
    }
    expect(highest).toBeLessThan(-0.25)
  })

  test('指がロールの奥や中に入っても、紙はロールの手前に留まる', () => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    session.grab(cloth.rows()[4])
    for (const hand of [{ x: 0, y: 0.36, z: -0.05 }, { x: 0.05, y: 0.5, z: -0.3 }, { x: 0, y: 0.3, z: -0.8 }, { x: 0, y: 0.1, z: -0.8 }]) {
      session.moveHand(hand)
      for (let step = 0; step < 60; step++) {
        session.advance(1)
        expectOutsideObstacles(cloth, session.remaining)
      }
    }
  })
})

describe('引き出し続ける', () => {
  test('最大の速さで 10 m を出し切っても、値が壊れず、計算する行は 96 を超えない', () => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    pullAll(session, () => {
      expect(cloth.rowCount).toBeLessThanOrEqual(96)
      expectOutsideObstacles(cloth, session.remaining)
    })
    expect(session.pulled).toBe(10)
  })

  test('同じ入力なら、同じ結果になる', () => {
    const run = () => {
      const cloth = new Cloth()
      const session = new Session(cloth)
      session.grab(cloth.rows()[3])
      for (let step = 0; step < 240; step++) {
        session.moveHand({ x: 0.1 * Math.sin(step / 9), y: 0.3 - step / 500, z: 0.08 })
        session.advance(1)
      }
      session.release(false)
      session.advance(240)
      return surfaceOf(cloth)
    }
    expect(run().all).toEqual(run().all)
  })
})

describe('使い切る', () => {
  test('紙の終わりがロールから離れて落ち、画面から消えたあと、最初の形に戻る', () => {
    const cloth = new Cloth()
    const session = new Session(cloth)
    pullAll(session, () => {})
    expect(cloth.rows()).toEqual([])
    const topOf = () => surfaceOf(cloth).at(0, 2)[1]
    const start = topOf()
    session.advance(30)
    expect(topOf()).toBeLessThan(start - 0.05)
    session.advance(90)
    expect(topOf()).toBeLessThan(-0.44)
    expect(session.state).toBe('empty')
    session.advance(60)
    expect(session.state).toBe('ready')
    expect(surfaceOf(cloth).all).toEqual(surfaceOf(new Cloth()).all)
    expect(cloth.settled).toBe(true)
  })

  test('つかんだまま出し切ると紙は指に付いて垂れ、離すと落ちる', () => {
    const cloth = new Cloth()
    feed(cloth, 10, 0.05)
    cloth.grab(cloth.rows()[5])
    const hand = { x: 0, y: 0.1, z: 0.1 }
    for (let step = 0; step < 120; step++) cloth.advance({ feed: step === 0 ? 0.05 : 0, remaining: 0, hand })
    const highest = () => Math.max(...surfaceOf(cloth).all.map(([, y]) => y))
    expect(highest()).toBeGreaterThan(0.09)
    expect(highest()).toBeLessThan(0.25)
    for (let step = 0; step < 60; step++) cloth.advance({ feed: 0, remaining: 0, hand: null })
    expect(highest()).toBeLessThan(-0.2)
  })
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/logic/clothHold.test.ts`
Expected: `cloth.grab is not a function` で FAIL

- [ ] **Step 3：つかむ処理を `src/logic/cloth.ts` に書く**

足すフィールドは、`heldOffsets: Float32Array`、つかんだときの点から測った各点のずれ。`heldFloor: number`、手の z の下限。`heldAt: { x, y, z }`、直前の刻みの手の位置で、書き換えて使い回す。

- `grab(point)`：中心が `point` に最も近い行を `heldRow` にする。各点の `point` からのずれを `heldOffsets` に、`Math.min(0, point.z)` を `heldFloor` に、`point` を `heldAt` に入れ、`quietSteps` を 0 にする
- `demand(hand, remaining)`：`surface` を `radiusAt(remaining) + SURFACE_GAP` とし、`Math.max(0, pathLength(hand.x, hand.y - ROLL_HEIGHT, frontOf(hand.y, hand.z, surface), surface) - distanceOf(heldRow))` を返す。つかんでいなければ 0
- `advance`：Task 1 で省いた `if (hand) this.moveHeldRow(hand)` を入れる
- `limitReach`：下の形に替える

```ts
  private frontOf(y: number, z: number, surface: number): number {
    const height = y - ROLL_HEIGHT
    if (height < -surface) return Math.max(z, this.heldFloor, BACK_Z)
    const front = Math.abs(height) < surface ? Math.sqrt(surface ** 2 - height ** 2) : 0
    return Math.max(z, front)
  }

  private moveHeldRow(hand: Vec3): void {
    if (this.heldRow < 0) return
    const surface = this.surface()
    let { x, y } = hand
    let z = this.frontOf(hand.y, hand.z, surface)
    if (this.remaining > 0) {
      const reach = pathLength(x, y - ROLL_HEIGHT, z, surface)
      const length = this.distanceOf(this.heldRow)
      if (reach > length) {
        const ratio = length / reach
        x *= ratio
        y = ROLL_HEIGHT + (y - ROLL_HEIGHT) * ratio
        z = surface + (z - surface) * ratio
      }
    }
    // 紙の終わりが離れた瞬間に、遅れていた分を 1 刻みで追いつくと紙が跳ねる
    const { heldAt } = this
    const distance = Math.hypot(x - heldAt.x, y - heldAt.y, z - heldAt.z)
    const furthest = MAX_POINT_SPEED * this.settings.timeStep
    const ratio = distance > furthest ? furthest / distance : 1
    x = heldAt.x += (x - heldAt.x) * ratio
    y = heldAt.y += (y - heldAt.y) * ratio
    z = heldAt.z += (z - heldAt.z) * ratio
    const from = this.offsetOf(this.heldRow)
    for (let c = 0; c < this.settings.columns; c++) {
      this.positions[from + c * 3] = x + this.heldOffsets[c * 3]
      this.positions[from + c * 3 + 1] = y + this.heldOffsets[c * 3 + 1]
      this.positions[from + c * 3 + 2] = this.frontOf(y + this.heldOffsets[c * 3 + 1], z + this.heldOffsets[c * 3 + 2], surface)
    }
    this.inverseMass[this.heldRow % this.capacity] = 0
  }

  private limitReach(): void {
    const { columns } = this.settings
    if (this.remaining > 0) {
      const surface = this.surface()
      const from = this.heldRow < 0 ? this.tip : this.heldRow + 1
      for (let c = 0; c < columns; c++) {
        const x = this.columnX(c)
        for (let row = this.exitRow; row >= from; row--) this.keepWithin(row, c, x, ROLL_HEIGHT, surface, this.distanceOf(row))
      }
    }
    if (this.heldRow < 0) return
    const held = this.offsetOf(this.heldRow)
    for (let c = 0; c < columns; c++) {
      const x = this.positions[held + c * 3]
      const y = this.positions[held + c * 3 + 1]
      const z = this.positions[held + c * 3 + 2]
      for (let row = this.tip; row <= this.exitRow; row++) {
        this.keepWithin(row, c, x, y, z, Math.abs(row - this.heldRow) * ROW_SPACING)
      }
    }
  }
```

```ts
// 出口から手までの最短の道のり。直線で測ると、ロールの上や下を回り込むときに紙が足りず伸びる
function pathLength(x: number, y: number, z: number, surface: number): number {
  const distance = Math.hypot(y, z)
  if (distance <= surface) return Math.hypot(x, y, z - surface)
  const arc = Math.max(0, Math.abs(Math.atan2(y, z)) - Math.acos(surface / distance))
  const straight = arc > 0 ? Math.sqrt(distance ** 2 - surface ** 2) : Math.hypot(y, z - surface)
  return Math.hypot(x, arc * surface + straight)
}
```

`Session` が指の位置を各方向 0.8 m に収めるので、手までの道のりは 1.5 m 未満になる。96 行は 1.92 m あり、行の上限でつかんだ行が外れることはない。

- [ ] **Step 4：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 5：コミットする**

```bash
git add src tests
git commit -m "布の紙をつかんで引く処理と、出し切って落ちる処理を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 3：揺れた紙をつかむ判定

**Files：**
- Modify: `src/view/picker.ts`
- Test: `tests/view/picker.test.ts`

**Interfaces：**
- Consumes: Task 2 の `Cloth`、`clothHelpers.ts` の `hang(cloth, session)`
- Produces: `pickPaper` のシグネチャーは変えない

いまの判定は高さだけで最も近い行を選び、先端の行を紙の下端とみなす。横へ揺れた紙と、輪になって先端より下に垂れた紙で外れる。

- [ ] **Step 1：失敗するテストを `tests/view/picker.test.ts` の末尾に足す**

import に `Cloth`、`radiusAt`、`hang` を足す。既存のテストは変えない。

```ts
test('横へずれて揺れている紙は、見えている場所でつかめ、元の場所ではつかめない', () => {
  const viewport = viewportOf(390, 844)
  const swung = Array.from({ length: 20 }, (_, i) => ({ x: 0.006 * i, y: 0.36 - 0.02 * i, z: 0.06 }))
  const low = swung[18]
  const seen = toScreen(low, viewport)
  expect(pickPaper(seen, swung, 0.055, viewport)).toEqual(low)
  const left = toScreen({ ...low, x: low.x - 0.057 }, viewport)
  expect(pickPaper({ x: left.x - 40, y: left.y }, swung, 0.055, viewport)).toBeNull()
})

test('持ち上げて折れ返した紙は、先端より下に垂れた輪でもつかめる', () => {
  const viewport = viewportOf(390, 844)
  const looped = [0.36, 0.3, 0.24, 0.18, 0.12, 0.18, 0.24, 0.3].map((y, i) => ({ x: 0, y, z: 0.06 + 0.01 * i }))
  expect(pickPaper(toScreen(looped[4], viewport), looped, 0.055, viewport)).toEqual(looped[4])
})

test.each([[375, 812], [390, 844], [360, 880], [320, 568], [320, 900]])('%d × %d の画面で、下の端でつかんで上の端まで持ち上げても、紙の先端が見えない', (width, height) => {
  const viewport = viewportOf(width, height)
  const cloth = new Cloth()
  const session = new Session(cloth)
  hang(cloth, session)
  const start = { x: width / 2, y: height * 0.99 }
  const point = pickPaper(start, cloth.rows(), radiusAt(session.remaining), viewport)!
  const plane = new DragPlane(point, start, viewport)
  session.grab(point)
  for (let frame = 1; frame <= 120; frame++) {
    const y = start.y + (height * 0.02 - start.y) * Math.min(1, frame / 12)
    session.moveHand(plane.toWorld({ x: start.x, y }, viewport))
    session.advance(2)
    expect(toScreen(cloth.rows().at(-1)!, viewport).y).toBeGreaterThan(height)
  }
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/view/picker.test.ts`
Expected: 「持ち上げて折れ返した紙は」が FAIL

- [ ] **Step 3：`pickPaper` を、触れた点から行までの画面での距離で選ぶ形に替える**

```ts
export function pickPaper(at: ScreenPoint, rows: readonly Vec3[], radius: number, viewport: Viewport): Vec3 | null {
  if (rows.length === 0 || viewport.width === 0 || viewport.height === 0) return null

  let nearest = rows[0]
  let shortest = Infinity
  for (const row of rows) {
    const { left, right, yAt } = edgesOf(row, viewport)
    // 斜めから見ると行が画面で傾くので、行の中心ではなく、触れた横位置での行の高さと比べる
    const distance = Math.hypot(Math.max(left - at.x, 0, at.x - right), at.y - yAt(at.x))
    if (distance >= shortest) continue
    shortest = distance
    nearest = row
  }
  if (shortest <= PICK_MARGIN) return nearest
  return hitsRollFront(at, radius, viewport) || hitsRollEnd(at, radius, viewport) ? rows[0] : null
}

function hitsRollFront(at: ScreenPoint, radius: number, viewport: Viewport): boolean {
  const { left, right, yAt } = edgesOf({ x: 0, y: ROLL_HEIGHT, z: radius }, viewport)
  const top = edgesOf(rollTop(radius, viewport), viewport).yAt(at.x)
  return at.x >= left - PICK_MARGIN && at.x <= right + PICK_MARGIN && at.y >= top - PICK_MARGIN && at.y <= yAt(at.x)
}
```

- [ ] **Step 4：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 5：コミットする**

```bash
git add src tests
git commit -m "揺れている紙や輪になった紙も、見えている場所でつかめるようにする" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 4：布の描画とミシン目、仮の帯の削除

**Files：**
- Create: `src/view/seamTexture.ts`
- Modify: `src/view/paperMesh.ts`、`src/main.ts`
- Delete: `src/logic/strip.ts`、`tests/logic/strip.test.ts`
- Test: `tests/view/paperMesh.test.ts` を作り、`tests/view/meshes.test.ts`、`tests/view/camera.test.ts`、`tests/view/picker.test.ts`、`tests/logic/frame.test.ts`、`tests/logic/session.test.ts` を直す

**Interfaces：**
- Consumes: Task 1 の `PaperSurface`、Task 2 の `Cloth`
- Produces:
  - `createSeamTexture(strength?: number): DataTexture`。既定値は `SEAM_STRENGTH`
  - `createPaperMesh(paper: PaperSurface): { readonly object: Object3D; update(): void }`。`PAPER_COLOR` は残す

- [ ] **Step 1：失敗するテストを `tests/view/paperMesh.test.ts` に書く**

```ts
import { Box3, Mesh, MeshLambertMaterial } from 'three'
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

test('模様は紙の長さ 0.12 m ごとに繰り返し、行が増えても先端側の模様は動かない', () => {
  const { cloth, paper, drawn, seamAt } = setup()
  const tip = () => Math.max(...drawn())
  expect(seamAt(tip())).toBeCloseTo(0, 6)
  expect(seamAt(0)).toBeCloseTo(1, 6)
  cloth.advance({ feed: 0.03, remaining: 9.97, hand: null })
  paper.update()
  expect(seamAt(tip())).toBeCloseTo(0, 6)
  expect(seamAt(0)).toBeCloseTo(1.25, 5)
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
    const rows = seamAt(v) * 6
    if (v >= 5) expect(rows).toBeCloseTo(Math.round(rows), 3)
  }
  expect(seamAt(0)).toBeCloseTo(4.12 / 0.12, 4)
})

test('両面を描き、画面の外と判定されて消えることがない', () => {
  const { mesh } = setup()
  expect((mesh.material as MeshLambertMaterial).side).toBe(2)
  expect(mesh.frustumCulled).toBe(false)
})

test('ミシン目は紙の端から離れた中央の破線で、濃さは引数で変わる', () => {
  const shadesOf = (strength: number) => {
    const { data, width, height } = createSeamTexture(strength).image as { data: Uint8Array; width: number; height: number }
    const dark = Array.from({ length: height }, (_, y) => y).filter((y) => data[y * width * 4] < 255)
    return { shade: data[dark[0] * width * 4], dark, height, row: Array.from({ length: width }, (_, x) => data[(dark[0] * width + x) * 4]) }
  }
  const { shade, dark, height, row } = shadesOf(0.12)
  expect(shade).toBe(224)
  expect(shadesOf(0.3).shade).toBe(179)
  expect((dark[0] + dark.at(-1)! + 1) / 2 / height).toBeCloseTo(0.5, 6)
  expect(dark.length).toBe(4)
  expect(new Set(row)).toEqual(new Set([224, 255]))
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/view/paperMesh.test.ts`
Expected: `src/view/seamTexture` を読み込めずに FAIL

- [ ] **Step 3：`src/view/seamTexture.ts` を書く**

- 幅 128、高さ 256 の RGBA を白で埋め、高さの中央の 4 行に、5 画素塗って 3 画素空ける破線を描く。塗る値は `Math.round(255 * (1 - strength))`、不透明度は 255 のまま
- `SRGBColorSpace`、`wrapT` は `RepeatWrapping`、拡大は `LinearFilter`、縮小は `LinearMipmapLinearFilter`、`generateMipmaps` は `true`、`anisotropy` は 4、`needsUpdate` は `true`
- 中央に描く理由を「紙の端や出口に重ねると、最初の状態で継ぎ目に見える」とコメントに残す

- [ ] **Step 4：`src/view/paperMesh.ts` を書き直す**

- `maxLines * columns` 個の頂点の位置、法線、uv と、`maxLines` 個の長さを最初に 1 度だけ確保する。属性は `DynamicDrawUsage`
- 三角形の番号は最初にすべて作り、`update` では `setDrawRange(0, (本数 - 1) * (columns - 1) * 6)` だけを変える。1 マスは `above, below, above + 1` と `above + 1, below, below + 1`
- uv は、横が `c / (columns - 1)`、縦が `lengths[line] / SEAM_INTERVAL`
- 法線は、上下の隣を結ぶ線と左右の隣を結ぶ線の外積を正規化する。端では自分自身を隣とみなす。向きは「下 − 上」×「右 − 左」で、垂れた紙では手前を向く。長さが 0 なら `(0, 0, 1)`。Three.js のオブジェクトは作らない
- 材質は `MeshLambertMaterial`、`color` は `PAPER_COLOR`、`map` は `createSeamTexture()`、`side` は `DoubleSide`
- `frustumCulled` を `false` にする。理由は「毎フレーム形が変わるので、最初に求めた範囲で画面の外と判定されると消える」

- [ ] **Step 5：`src/main.ts` で差し替え、`Strip` を消す**

`new Strip()` を `new Cloth()`、`createPaperMesh()` を `createPaperMesh(paper)`、`paperMesh.update(paper.rows())` を `paperMesh.update()` に替える。

```bash
git rm src/logic/strip.ts tests/logic/strip.test.ts
```

- [ ] **Step 6：`Strip` に依っていたテストを直す**

- `tests/logic/session.test.ts`：偽の紙で書かれたテストは残す。`FakePaper` の `grab` と `demand` に引数 `_point: Vec3` と `_hand: Vec3` を足し、次の `StraightPaper` を加えて、`new Strip()` の 2 か所を替える。期待値は変えない

```ts
class StraightPaper extends FakePaper {
  private held = 0
  override grab(at: Vec3): void { this.held = 0.36 - at.y }
  override demand(hand: Vec3): number { return Math.max(0, 0.36 - hand.y - this.held) }
  override advance(step: PaperStep): void { this.held += step.feed }
}
```

- `tests/logic/frame.test.ts`：`Strip` を `Cloth` に替える。間隔が 8、16、16.7、33 ms のどれでも約 0.377 m になる既存の断言を、そのまま布で確かめる
- `tests/view/meshes.test.ts`：「帯は出口から先端まで、紙の幅で張る」を削り、使わなくなった import を消す。同じ内容は `paperMesh.test.ts` にある
- `tests/view/camera.test.ts`：下端のテストの中身を次に替える。`toBeGreaterThan(1.1)` の断言は残す

```ts
    const cloth = new Cloth()
    for (let left = 10; left > remaining; ) {
      const feed = Math.min(0.02, left - remaining)
      left -= feed
      cloth.advance({ feed, remaining: left, hand: null })
    }
    for (let step = 0; step < 240; step++) cloth.advance({ feed: 0, remaining, hand: null })
    const { y, z } = cloth.rows().at(-1)!
```

- `tests/view/picker.test.ts`：先頭の `new Strip().rows()` を `new Cloth().rows()` に替え、`pull` 関数を次に替える

```ts
    const paper = new Cloth()
    const session = new Session(paper)
    session.grab(paper.rows()[0])
    session.moveHand({ x: 0, y: -0.44, z: 0.1 })
    session.advance(40)
    session.release(true)
    session.advance(360)
    const before = session.pulled
    const start = { x: toScreen({ x: 0, y: 0.1, z: 0.05 }, viewport).x, y: fromY }
    const grabbed = pickPaper(start, paper.rows(), radiusAt(session.remaining), viewport)!
    const plane = new DragPlane(grabbed, start, viewport)
    session.grab(grabbed)
    session.moveHand(plane.toWorld({ x: start.x, y: fromY + pixels }, viewport))
    session.advance(120)
    return session.pulled - before
  }
```

- [ ] **Step 7：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck && ! grep -rn "Strip" src tests`
Expected: 全件 PASS、型の検査はエラーなし、`Strip` は 1 件も出ない

- [ ] **Step 8：パソコンのブラウザで見る**

`npm run dev` を起動し、開発者ツールで 390 × 844 の画面にして、マウスで引く。終わったらサーバーを止める。

Expected:
- 出口でロールと紙の明るさがつながり、紙の上端が動かない
- 薄い破線が 12 cm おきに紙と一緒に下へ流れ、横へ振ると紙に沿って曲がる。ロールの表面には線がない
- 横へ振る、上へ持ち上げる、離すのどれでも、紙がロールの中や壁の奥に入って見えない
- 出し切ると紙の終わりが落ち、約 1.5 秒後に最初に戻る。Console にエラーがない

- [ ] **Step 9：コミットする**

```bash
git add -A src tests
git commit -m "仮の帯をやめて、揺れる布とミシン目を描く" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 5：`?debug` の表示

**Files：**
- Create: `src/logic/meter.ts`、`src/view/debugLabel.ts`
- Modify: `src/main.ts`、`src/style.css`
- Test: `tests/logic/meter.test.ts`、`tests/view/debugLabel.test.ts`

**Interfaces：**
- Consumes: Task 1 の `Cloth.rowCount`、既存の `FrameLoop`
- Produces:
  - `interface FrameReport { readonly fps: number; readonly slowest: number; readonly physics: number }`。`slowest` と `physics` は ms
  - `class FrameMeter { record(now: number, physicsTime: number): FrameReport | null; pause(): void }`。時刻は外から受け取る
  - `formatReport(report: FrameReport, rows: number): string`
  - `createDebugLabel(parent: HTMLElement): (text: string) => void`

- [ ] **Step 1：失敗するテストを書く**

`tests/logic/meter.test.ts`

```ts
import { expect, test } from 'vitest'
import { FrameMeter } from '../../src/logic/meter'

function run(meter: FrameMeter, from: number, interval: number, frames: number, physics = 1) {
  return Array.from({ length: frames }, (_, i) => meter.record(from + i * interval, physics)).filter((report) => report !== null)
}

test('0.5 秒ごとに、fps、最も長いフレーム、物理計算の平均を返す', () => {
  const reports = run(new FrameMeter(), 0, 20, 51, 1.5)
  expect(reports).toHaveLength(2)
  expect(reports[0].fps).toBeCloseTo(50, 6)
  expect(reports[0].slowest).toBeCloseTo(20, 6)
  expect(reports[0].physics).toBeCloseTo(1.5, 6)
})

test('描画が止まっていた時間は数えない', () => {
  const meter = new FrameMeter()
  run(meter, 0, 20, 11)
  meter.pause()
  const reports = run(meter, 60_000, 20, 16)
  expect(reports).toHaveLength(1)
  expect(reports[0].fps).toBeCloseTo(50, 6)
  expect(reports[0].slowest).toBeCloseTo(20, 6)
})
```

`tests/view/debugLabel.test.ts`

```ts
import { expect, test } from 'vitest'
import { formatReport } from '../../src/view/debugLabel'

test('fps、最も長いフレーム、物理計算の時間、計算中の行の数を 2 行で示す', () => {
  expect(formatReport({ fps: 59.7, slowest: 17.4, physics: 1.234 }, 80)).toBe('60 fps 最長 17 ms\n物理 1.23 ms 80 行')
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/logic/meter.test.ts tests/view/debugLabel.test.ts`
Expected: 2 つのファイルを読み込めずに FAIL

- [ ] **Step 3：`src/logic/meter.ts` と `src/view/debugLabel.ts` を書く**

- `record` は前回の `now` との差をためる。前回がなければ `null` を返す。たまった時間が 500 ms 以上になったら平均と最大を返し、集計を空にする
- `pause` は前回の `now` だけを忘れる
- iOS の Safari は時刻を 1 ms 単位に丸めるので、物理計算の時間は 1 回の値ではなく平均で示す
- `createDebugLabel` は `id` が `debug` の `div` を足し、文字を書き換える関数を返す

- [ ] **Step 4：`src/main.ts` と `src/style.css` に組み込む**

```ts
const meter = new FrameMeter()
const showDebug = new URLSearchParams(location.search).has('debug') ? createDebugLabel(document.body) : null

const loop = new FrameLoop(
  (callback) => requestAnimationFrame(callback),
  (id) => cancelAnimationFrame(id),
  (steps) => {
    const start = performance.now()
    session.advance(steps)
    const report = meter.record(start, performance.now() - start)
    if (report) showDebug?.(formatReport(report, paper.rowCount))
    draw()
    if (session.idle) meter.pause()
    return !session.idle
  },
)
```

`visibilitychange` で隠れたときは、`loop.sleep()` に続けて `meter.pause()` を呼ぶ。

```css
#debug {
  position: fixed;
  left: calc(env(safe-area-inset-left) + 8px);
  bottom: calc(env(safe-area-inset-bottom) + 8px);
  font: 12px ui-monospace, monospace;
  color: #33525F;
  white-space: pre;
  pointer-events: none;
}
```

- [ ] **Step 5：テスト、型の検査、ブラウザで確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし。`npm run dev` で `?debug` を付けて引くと左下に 2 行の数値が出て 0.5 秒ごとに変わり、紙が止まると最後の値が残る。付けなければ何も出ない

- [ ] **Step 6：コミットする**

```bash
git add src tests
git commit -m "debug を付けて開くと、fps、物理計算の時間、行の数を表示する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 6：設計文書を合わせる

**Files：**
- Modify: `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`

**Interfaces：**
- Consumes: 「試作で確かめた結果」の表と、Task 1〜5 で決まった値
- Produces: 実装と食い違わない設計文書

- [ ] **Step 1：次の箇所を直す**

| 章 | 直す内容 |
| --- | --- |
| 5.3「格子と時間刻み」 | 計算する行の目安を 80 行、長さ 1.6 m、点は 400 個にする。拘束は約 1,800 個、1 フレームあたり約 28,000 回とする |
| 5.3「拘束の種類」 | 斜めは 1 回の反復で 0.05、1 行とばしは 0.1 の強さとする。空気抵抗は、上へ動く間だけ毎秒 30、ほかは毎秒 3。点の速さの上限は 6 m/s |
| 5.3「指でつかんだ行」 | 距離は、ロールの表面を回り込む最短の道のりで測る。手はロールの手前の面より奥へ行かせない |
| 5.3「衝突」 | ロールの軸より上では、紙を軸より奥へ行かせない |
| 5.3「画面の下へ出た行を外す」 | 64 を 80 に替える |
| 5.5「紙とロール」 | ユーザーの決定として、垂れた紙に薄いミシン目を 0.12 m おきに描き、ロールの表面には描かないことを 2026-12-26 の日付で加える。画像は Canvas ではなく画素の配列から作り、最初の線は先端から 0.06 m とする。細かな凹凸は段階 3 に入れない |
| 5.5「ライトと影」 | 段階 3 では影を入れないと記す |
| 5.10 | `logic` の `paper.ts`、`frame.ts`、`meter.ts` と、`view` の `camera.ts`、`holder.ts`、`seamTexture.ts`、`debugLabel.ts` を足す |
| 7 章「紙」 | つかんだまま指を止めても震え続けないことと、下の端から上の端まで持ち上げても先端が見えないことを足す |
| 8 章の 5 | 目安を 80 から 64、さらに 40 に減らす、に替える |

- [ ] **Step 2：古い値が残っていないことを確かめる**

Run: `grep -n "64 行\|1,400\|22,000\|Canvas で描いた" docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`
Expected: 8 章の軽くする手順の 1 行だけ、または 0 件

- [ ] **Step 3：コミットする**

```bash
git add docs
git commit -m "設計書を、試作で確かめた紙の計算の値とミシン目の決定に合わせて改める" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 7：公開と実機での確認

**Files：** なし。問題が見つかったときだけ該当するファイルを直す

**Interfaces：**
- Consumes: Task 1〜6 のコミットと、既存の `deploy.yml`
- Produces: 更新された `https://tonionagauzzi.github.io/PullTheToiletPaper/` と、段階 3 の完了の判定

- [ ] **Step 1：ワークフローと同じ手順を手元で通す**

```bash
npm ci && npm run typecheck && npm test && npm run build
git status --short
git log --oneline origin/main..main
```

Expected: すべて成功し、未コミットの変更がなく、Task 1〜6 のコミットだけが並ぶ

- [ ] **Step 2：ユーザーの了承を得てから、push する**

Step 1 のコミットの一覧を見せ、push すると公開サイトに配置されることを伝えて了承を得る。以前の push の了承は使い回さない。

```bash
git push origin main
gh run list -R tonionagauzzi/PullTheToiletPaper --workflow deploy.yml --limit 1
gh run watch <実行の ID> -R tonionagauzzi/PullTheToiletPaper --exit-status
```

Expected: `build` と `deploy` の両方が成功する

- [ ] **Step 3：公開 URL をパソコンの Chrome で開く**

Expected: 紙をマウスで引くと揺れ、Console にエラーがない。前の版が出たら、タブをすべて閉じて開き直す

- [ ] **Step 4：ユーザーが Android で確かめる**

このステップと次のステップはユーザーが手持ちの端末で実施する。実装者は手順を渡して結果を聞き、結果を推測で埋めない。

準備：
- ホーム画面の「ペーパー」を起動して 10 秒ほど待ち、履歴から消して終了し、もう一度起動する。新しい版をまだ自動では反映しないため

手順：
1. 紙の先端をつかんで、ゆっくり下へなぞる
2. 速くなぞって離す。揺れが収まるまで見る
3. つかんだまま左右に大きく振り、指を止める
4. 画面の下の端でつかみ、上の端まで一気に持ち上げる
5. つかんだままロールの上や、ロールの右の面へ動かす
6. 揺れている途中の紙をつかむ
7. 続けて引いて 10 m を出し切り、最初に戻るまで見る。続けて 5 ロール遊ぶ
8. 勢いで出ている途中で別のアプリに移り、数秒後に戻る
9. Chrome で `https://tonionagauzzi.github.io/PullTheToiletPaper/?debug` を開く。10 秒ほど引き続けて 3 m 以上出し、行の数が 80 前後のときの左下の数値を書き留める。5 ロール遊んだあとにもう一度書き留める

期待する結果：
- 紙が指に遅れずについてきて、離すと揺れながら少し出て止まる
- 紙がゴムのように伸びず、指を止めたあとも震え続けない
- 紙がロールや壁を突き抜けず、ロールの裏へ回り込まない
- 垂れた紙が画面の下の端まで途切れず、持ち上げても先端が見えない
- 薄いミシン目が紙と一緒に流れ、飛んだり止まったりしない。ロールの表面には線がない。濃さが控えめに見える
- 揺れている紙も、見えている場所でつかめる
- 出し切ると紙の終わりが落ち、約 1.5 秒後に最初に戻る
- 戻ったときに紙が一気に出ない
- `?debug` で 58〜60 fps、物理は 4 ms 以下、行は 96 以下。5 ロール後もほぼ変わらない。画面の書き換えが 120 Hz の端末では fps が 120 近くになり、1 回の物理の時間は約半分になる

- [ ] **Step 5：ユーザーが iOS で確かめる**

準備と手順は Android と同じ。手順 9 は Safari で開く。加えて次を試す。

1. 紙を引いたまま、指を画面の下の端まで動かす
2. 低電力モードを入れて、手順 2 と 9 を繰り返す

期待する結果：
- Android の期待する結果がすべて当てはまる
- 画面がスクロール、拡大、再読み込みされない
- 低電力モードでは fps が 30 前後になることがあるが、紙の出る速さは変わらない

- [ ] **Step 6：60 fps に届かないときに軽くする**

1 つ変えるたびに `npm test` を通し、了承を得て push し、同じ端末で `?debug` を測り直す。届いたら止める。

- 物理が 4 ms を超えるとき：設計文書 8 章の 3 から順に試す
  1. `TIME_STEP` を `1 / 60` にする。`frame.test.ts` と `session.test.ts` の刻みの数に依る期待値を計算し直す
  2. `CLOTH_ITERATIONS` を 5 にする
  3. `TARGET_ROWS` を 64 にする。`cloth.test.ts` の 80 行の期待値を変える。持ち上げたときに先端が見える画面が出るので、先にユーザーに伝える
  4. `CLOTH_COLUMNS` を 3 にする
- 物理が 4 ms 以下なのに届かないとき：8 章の 1 の `MAX_PIXEL_RATIO` を 1.5 にする
- どれでも届かないとき：8 章の 7 は見た目の水準を下げるので、進めずにユーザーに相談する

- [ ] **Step 7：見た目の好みを調整する**

| 気になる点 | 変える定数 |
| --- | --- |
| ミシン目が濃い、薄い | `SEAM_STRENGTH`。0.12 から 0.04 ずつ |
| 揺れが長く続く、すぐ止まる | `AIR_DRAG`。4 以上にすると落ちる速さの上限が 2.5 m/s を下回り、離した直後にロールの前で紙がたるむ |
| 紙が硬い、柔らかすぎる | `BEND_STIFFNESS` |

直したら `npm test` と `npm run typecheck` を通し、ユーザーの了承を得てから push する。

- [ ] **Step 8：完了を判定する**

Android と iOS の期待する結果がすべてそろったら、段階 3 を完了とし、段階 4 の計画に進んでよいかをユーザーに聞く。

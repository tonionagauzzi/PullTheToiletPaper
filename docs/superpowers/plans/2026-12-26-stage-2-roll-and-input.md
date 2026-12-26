# Pull The Toilet Paper 段階 2「ロールと操作」実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** スマホで公開 URL を開いてなぞるとロールが回って細くなり、離すと勢いで出て止まり、10.0 m で芯だけになって 1.5 秒後に最初に戻る状態にする。

**Architecture：** `logic` は固定の刻み 1/120 秒で進む純粋な TypeScript とし、状態遷移の `Session` が、紙のふるまいを表す `Paper` インターフェイスを通して 1 刻みに引き出す長さを決める。段階 2 は `Paper` をまっすぐな帯の `Strip` で実装し、段階 3 で布の計算に差し替える。`view` が Three.js で描き、`input` が指を追い、`main.ts` がすべてをつなぐ。

**Tech Stack：** TypeScript 7、Vite 8、Vitest 5、Three.js 0.188.0、vite-plugin-pwa 2

**Spec：** `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`。段階 2 の範囲は 6 章の表、関係する設計は 5.1、5.2、5.3 の「指でつかんだ行」、5.4、5.5、5.7、5.10、7 章

## Global Constraints

- 入れないもの：`logic/cloth`、`logic/pile`、床にたまる紙、影、音、`?debug` の表示、更新の反映、紙の質感やミシン目の画像
- `logic` は Three.js、DOM、現在時刻、`Math.random` を使わない。依存の向きは `main` から各モジュール、各モジュールから `logic` への一方向にする。`config.ts` はどこからでも読んでよい
- 長さの単位は m、時間は秒、画面の座標は CSS の px とする。3D の座標は x が右、y が上、z が手前で、床は y = 0、ロールの中心は x = 0、z = 0
- 定数は `src/config.ts` に集め、ほかのファイルに同じ値を書かない。色と、ホルダーなどの部品の寸法は使うファイルに置く。テストの期待値は、定数から計算せず数値で書く
- 依存パッケージは three 0.188.0 と @types/three 0.188.0 を足し、版を固定する。どちらも 2026-12-26 時点の `npm view` の最新の安定版。ほかの版は変えない。npm は既定のレジストリ設定のまま使う
- 外部の CDN やフォントは使わない。背景の色は `#DFF1F7`
- テストは必ず `npm test` で動かす。`npm test -- <パス>` でも `pretest` が `dist` を作り直す
- コードのコメントは「なぜ」だけを書く。ビルドファイルにはコメントを入れない
- コミットは main に直接する。メッセージは日本語の 1 文とし、空行を挟んで、実装したセッションに指定された `Co-Authored-By` の行を付ける。以下のコマンドの `<モデル名>` はその値に置き換える
- push は公開サイトへの配置を伴うので、Task 8 で了承を得るまでしない

## Review Focus

設計文書に明記がなく、使う人が困りやすい条件を、起きやすい順に並べる。確かめる場所を末尾に示す。

1. 紙に触れてすぐ離した場合：紙は出ず、勢いも付かず、もう一度つかめる。Task 3 のテスト
2. 指を画面の下端や床より下まで動かした場合：紙は床の少し上までの分だけ出て、止まる。Task 3 のテスト
3. 引いている途中で別の指が触れた場合：紙は最初の指に従い続け、別の指を離しても止まらない。Task 6 のテスト
4. 指を離した通知がブラウザから届かなかった場合：次に触れたときに紙をつかめ、操作不能にならない。Task 6 のテスト
5. 勢いで出ている途中で別のアプリに移り、戻った場合：隠れていた時間の分だけ一気に出ない。Task 4 のテスト

## 設計の判断

| 判断 | 理由 |
| --- | --- |
| 「この刻みで何 m 引き出したいか」は `Paper.demand`、「何 m 出すか」は `Session` が決める | 上限 0.033 m、残りの長さ、勢い、状態遷移は紙の計算方式に関係しない。段階 3 は `Paper` の実装を替えるだけで済む |
| `Paper` は 3D の点でつかみ、行の番号を外に出さない | `session` と `input` が格子の構造を知らずに済む |
| 指の位置は、1 フレームの刻みの数で前回の位置から補間する | 補間しないと、フレームの最初の刻みに動きが集まり、離したときの速さがフレームの間隔で 2 割ほど変わる |
| 80 ms は 10 刻みに丸め、割る時間も 10 刻み分にする | 80 ms は 9.6 刻みで割り切れない。分母をそろえれば速さはずれない |
| 離した時点で刻みに反映していない動きは捨てる | 最大でも 1 フレーム分で、離した瞬間に次の状態が決まるほうが単純になる |
| 指は紙をつかんだ瞬間の位置との差で動かす | 紙の端の外側やロールの正面に触れても、つかんだ瞬間に紙が跳ねない |
| 座標の変換は Three.js のカメラと `Ray` を使い、DOM に触れない関数にしてテストする | Three.js の計算部分は Node.js で動くので、行列の計算を自作して切り出す必要がない |
| ロールの曲面に細い線を 4 本置き、側面の渦は描かない | カメラが x = 0 にあり、紙の幅の内側から見るので、円筒の端の面は画面に出ない。線がないと回転が見えない |
| 壁はシーンの背景色で表し、面を置かない | 影のない段階 2 では見た目が同じ。影を入れる段階 4 で面を足す |
| 画面の大きさが変わったら、その場で描き直す | 描画のループが止まっていても、キャンバスの中身が消えたままにならない |

## ファイル構成

| ファイル | 役割 | 作るタスク |
| --- | --- | --- |
| `src/config.ts` | 定数 | 1 |
| `src/logic/roll.ts` | 半径、回転角、勢いの減衰 | 1 |
| `src/logic/paper.ts` | 座標の型と、紙のふるまいの境界 `Paper` | 2、6 |
| `src/logic/strip.ts` | まっすぐな仮の帯。段階 3 で消す | 2 |
| `src/logic/session.ts` | 状態遷移と 1 刻みの処理 | 3 |
| `src/logic/frame.ts` | 経過時間を刻みに分ける処理と、描画のループの開始と停止 | 4 |
| `src/view/camera.ts`、`src/view/scene.ts` | カメラ、シーン、ライト、床、ホルダー | 5 |
| `src/view/rollMesh.ts`、`src/view/paperMesh.ts` | ロールと芯、仮の帯 | 5 |
| `src/view/picker.ts` | つかむ判定と、指の 3D 座標 | 6 |
| `src/input/pointer.ts` | 1 本の指の追跡と、ブラウザの既定動作の抑止 | 6 |
| `src/hud/lengthLabel.ts` | 長さの表示 | 7 |
| `src/main.ts`、`index.html`、`src/style.css` | 組み立て | 5、6、7 |
| `tests/logic/`、`tests/view/`、`tests/input/`、`tests/hud/` | 上の各ファイルのテスト | 各タスク |

---

### Task 1：定数とロールの計算

**Files：**
- Create: `src/config.ts`、`src/logic/roll.ts`
- Test: `tests/logic/roll.test.ts`

**Interfaces：**
- Consumes: なし
- Produces:
  - `src/config.ts` の定数。名前と値は Step 2 のとおり
  - `radiusAt(remaining: number, length?: number): number`
  - `rotationAt(remaining: number, length?: number): number`。単位はラジアン
  - `coast(speed: number, dt: number): { speed: number; distance: number }`。`dt` 秒後の速さと、その間に出る長さ
  - `length` の既定値は `ROLL_LENGTH`

- [ ] **Step 1：この計画をコミットする**

```bash
git add docs
git commit -m "段階 2 の実装計画を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

- [ ] **Step 2：`src/config.ts` を書く**

```ts
export const ROLL_LENGTH = 10
export const ROLL_RADIUS = 0.055
export const CORE_RADIUS = 0.02
export const HANGING_LENGTH = 0.12
export const PAPER_WIDTH = 0.114

export const DRAG_TIME = 0.5
export const FRICTION = 0.5
export const MAX_RELEASE_SPEED = 2.5
export const RELEASE_WINDOW = 0.08
export const EMPTY_TIME = 1.5

export const TIME_STEP = 1 / 120
export const MAX_STEPS_PER_FRAME = 5
export const ROW_SPACING = 0.02
export const MAX_FEED_PER_STEP = 0.033
export const HAND_MIN_HEIGHT = 0.02

export const ROLL_HEIGHT = 0.36
export const WALL_Z = -0.08

export const CAMERA_FOV = 35
export const CAMERA_PITCH = 25
export const CAMERA_TARGET = { x: 0, y: 0.2, z: 0.05 }
export const CAMERA_DISTANCE = 0.95
export const MIN_VISIBLE_WIDTH = 0.24
export const MAX_PIXEL_RATIO = 2

export const PICK_MARGIN = 24
export const DRAG_PLANE_TILT = 10
```

`DRAG_TIME` は 5.2 の τ、`FRICTION` は a。角度は度、`PICK_MARGIN` は px。

- [ ] **Step 3：失敗するテストを `tests/logic/roll.test.ts` に書く**

```ts
import { describe, expect, test } from 'vitest'
import { coast, radiusAt, rotationAt } from '../../src/logic/roll'

describe('半径と回転角', () => {
  test('新品は 0.055 m、残り 5 m で約 0.04138 m、出し切ると芯の 0.02 m になる', () => {
    expect(radiusAt(10)).toBeCloseTo(0.055, 10)
    expect(radiusAt(5)).toBeCloseTo(0.0413824, 6)
    expect(radiusAt(0)).toBeCloseTo(0.02, 10)
  })

  test('回転角は 0 から始まり、出し切るまでに約 266.67 rad 回る', () => {
    expect(rotationAt(10)).toBeCloseTo(0, 10)
    expect(rotationAt(5)).toBeCloseTo(103.75342, 4)
    expect(rotationAt(0)).toBeCloseTo(266.66667, 4)
  })

  test('1 mm ずつ出して足し込んだ回転角が、式の値とほぼ一致する', () => {
    let sum = 0
    for (let i = 0; i < 10000; i++) sum += 0.001 / radiusAt(10 - (i + 0.5) * 0.001)
    expect(sum).toBeCloseTo(266.66667, 3)
  })

  test.each([5, 20])('1 ロールを %d m にしても、始まりと終わりの半径は変わらない', (length) => {
    expect(radiusAt(length, length)).toBeCloseTo(0.055, 10)
    expect(radiusAt(0, length)).toBeCloseTo(0.02, 10)
  })
})

describe('勢いの減衰', () => {
  test.each([
    { speed: 0.5, seconds: 0.5493, distance: 0.1127 },
    { speed: 1, seconds: 0.8047, distance: 0.2988 },
    { speed: 2.5, seconds: 1.1989, distance: 0.9503 },
  ])('$speed m/s は約 $seconds 秒で約 $distance m 出て止まる', ({ speed, seconds, distance }) => {
    let current = speed
    let total = 0
    let steps = 0
    while (current > 0 && steps < 1000) {
      const next = coast(current, 1 / 120)
      expect(next.speed).toBeLessThan(current)
      expect(next.distance).toBeGreaterThanOrEqual(0)
      current = next.speed
      total += next.distance
      steps++
    }
    expect(current).toBe(0)
    expect(Math.abs(steps / 120 - seconds)).toBeLessThan(1 / 120)
    expect(total).toBeCloseTo(distance, 3)
  })
})
```

- [ ] **Step 4：失敗することを確かめる**

Run: `npm test -- tests/logic/roll.test.ts`
Expected: `src/logic/roll` を読み込めずに FAIL

- [ ] **Step 5：`src/logic/roll.ts` を書く**

半径と回転角は設計文書 5.2 の式をそのまま使う。`coast` の速さは 5.2 の更新式、長さは更新前後の速さの平均に `dt` を掛ける。更新後の速さだけを使うと、出る長さが式より約 4 mm 短くなる。

- [ ] **Step 6：テストが通ることを確かめる**

Run: `npm test`
Expected: 既存のテストも含めて全件 PASS

- [ ] **Step 7：コミットする**

```bash
git add src tests
git commit -m "ロールの半径、回転角、勢いの減衰の計算を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 2：紙の境界と仮の帯

**Files：**
- Create: `src/logic/paper.ts`、`src/logic/strip.ts`
- Test: `tests/logic/strip.test.ts`

**Interfaces：**
- Consumes: Task 1 の `radiusAt` と定数
- Produces: `src/logic/paper.ts` の次の型と、`src/logic/strip.ts` の `class Strip implements Paper`。コンストラクターの引数はない

```ts
export interface Vec3 { readonly x: number; readonly y: number; readonly z: number }

export interface PaperStep {
  readonly feed: number
  readonly remaining: number
  readonly hand: Vec3 | null
}

export interface Paper {
  readonly settled: boolean
  rows(): readonly Vec3[]
  grab(point: Vec3): void
  demand(hand: Vec3, remaining: number): number
  advance(step: PaperStep): void
  reset(): void
}
```

各メンバーの約束は次のとおり。段階 3 の布の計算もこれを守れば、`session`、`input`、`hud`、`roll` は変わらない。

| メンバー | 約束 | 段階 2 の `Strip` | 段階 3 で布にしたとき |
| --- | --- | --- | --- |
| `rows` | つかめる部分の行の中心を、出口から先端の順に返す。つかめないときは空 | 出口から 0.02 m 間隔の点と、先端の点 | 垂れた行の中心 |
| `grab` | `rows` が返した点の 1 つをつかむ | 出口からその点までの紙の長さを覚える | 最も近い行を、計算で動かない点にする |
| `demand` | 指が `hand` にあるとき、あと何 m 出れば届くかを返す。0 以上で、上限はかけない。状態を変えない | 出口から指までの高さの差が、覚えた長さを超えた分 | 出口から指までの直線距離が、つかんだ行までの紙の長さを超えた分 |
| `advance` | `feed` m 出たあとの紙を 1/120 秒進める。`remaining` は出したあとの残り、`hand` は指の位置で、離していれば `null` | 覚えた長さに `feed` を足す | 行を送り出し、拘束と衝突を解く |
| `reset` | 新しいロールの初期の状態に戻す | 同左 | 同左 |
| `settled` | 描画を止めてよいほど紙が静かなら `true` | 常に `true` | 行の速さで決める |

- [ ] **Step 1：`src/logic/paper.ts` に上の型を書く**

- [ ] **Step 2：失敗するテストを `tests/logic/strip.test.ts` に書く**

```ts
import { expect, test } from 'vitest'
import type { Vec3 } from '../../src/logic/paper'
import { Strip } from '../../src/logic/strip'

const at = (y: number): Vec3 => ({ x: 0, y, z: 0.055 })

test('最初はロールの手前側から 0.12 m 垂れている', () => {
  const rows = new Strip().rows()
  expect(rows).toHaveLength(7)
  expect(rows[0]).toEqual({ x: 0, y: 0.36, z: 0.055 })
  expect(rows[6].y).toBeCloseTo(0.24, 10)
})

test('出た分だけ先端が下がり、床の高さで切れる', () => {
  const strip = new Strip()
  strip.advance({ feed: 0.1, remaining: 9.9, hand: null })
  expect(strip.rows().at(-1)!.y).toBeCloseTo(0.14, 10)
  strip.advance({ feed: 4.9, remaining: 5, hand: null })
  expect(strip.rows().at(-1)!.y).toBeCloseTo(0, 10)
  expect(strip.rows()[0].z).toBeCloseTo(0.0413824, 6)
})

test('つかんだ点より下へ動かした分だけ求める', () => {
  const strip = new Strip()
  strip.grab(at(0.3))
  expect(strip.demand(at(0.3), 10)).toBeCloseTo(0, 10)
  expect(strip.demand(at(0.25), 10)).toBeCloseTo(0.05, 10)
})

test('指を上へ戻しても巻き戻らず、たるんだ分を過ぎてから再び出る', () => {
  const strip = new Strip()
  strip.grab(at(0.3))
  strip.advance({ feed: 0.1, remaining: 9.9, hand: at(0.2) })
  expect(strip.demand(at(0.2), 9.9)).toBeCloseTo(0, 10)
  expect(strip.demand(at(0.28), 9.9)).toBe(0)
  expect(strip.demand(at(0.17), 9.9)).toBeCloseTo(0.03, 10)
})

test('出し切ると帯が消え、初期化すると元に戻る', () => {
  const strip = new Strip()
  strip.advance({ feed: 10, remaining: 0, hand: null })
  expect(strip.rows()).toEqual([])
  strip.reset()
  expect(strip.rows()).toEqual(new Strip().rows())
})
```

- [ ] **Step 3：失敗することを確かめる**

Run: `npm test -- tests/logic/strip.test.ts`
Expected: `src/logic/strip` を読み込めずに FAIL

- [ ] **Step 4：`src/logic/strip.ts` に `class Strip implements Paper` を書く**

出口は `(0, ROLL_HEIGHT, radiusAt(remaining))`。垂れた長さは `HANGING_LENGTH` と引き出した長さの和で、`ROLL_HEIGHT` を上限とする。`remaining` は最後に `advance` で受け取った値を使い、初期値は `ROLL_LENGTH`。`demand` は残りの長さを使わないので、引数の名前を `_remaining` にして未使用の引数の検査を避ける。省くと、テストの呼び出しが型の検査で失敗する。

- [ ] **Step 5：テストが通ることを確かめる**

Run: `npm test`
Expected: 全件 PASS

- [ ] **Step 6：コミットする**

```bash
git add src tests
git commit -m "紙のふるまいの境界と、まっすぐな仮の帯を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 3：状態遷移

**Files：**
- Create: `src/logic/session.ts`
- Test: `tests/logic/session.test.ts`

**Interfaces：**
- Consumes: Task 1 の `coast` と定数、Task 2 の `Paper`、`PaperStep`、`Vec3`、`Strip`
- Produces: `src/logic/session.ts` の次の宣言

```ts
export type SessionState = 'ready' | 'dragging' | 'coasting' | 'empty'

export class Session {
  constructor(paper: Paper)
  get state(): SessionState
  get remaining(): number
  get pulled(): number
  get idle(): boolean
  grab(point: Vec3): boolean
  moveHand(hand: Vec3): void
  release(cancelled: boolean): void
  advance(steps: number): void
}
```

- `idle`：`ready` で、かつ `paper.settled` が `true`
- `grab`：`ready` か `coasting` のときだけつかみ、`true` を返す。ほかの状態では何もせず `false` を返す
- `moveHand`：つかんでいる指の最新の位置を渡す。つかんでいなければ無視する
- `advance`：1/120 秒の刻みを `steps` 回進める

- [ ] **Step 1：失敗するテストを `tests/logic/session.test.ts` に書く**

紙の計算方式に頼らないことも示すため、帯が関係しないテストでは、求める長さを直接決められる偽の紙を使う。

```ts
import { describe, expect, test } from 'vitest'
import type { Paper, PaperStep, Vec3 } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'
import { Strip } from '../../src/logic/strip'

class FakePaper implements Paper {
  settled = true
  wants = 0
  resets = 0
  steps: PaperStep[] = []
  rows(): readonly Vec3[] { return [] }
  grab(): void {}
  demand(): number { return this.wants }
  advance(step: PaperStep): void { this.steps.push(step) }
  reset(): void { this.resets++ }
}

const point: Vec3 = { x: 0, y: 0.3, z: 0.055 }

function start(wants: number) {
  const paper = new FakePaper()
  const session = new Session(paper)
  expect(session.grab(point)).toBe(true)
  paper.wants = wants
  return { paper, session }
}

function finish(wants = 1) {
  const started = start(wants)
  started.session.advance(304)
  expect(started.session.state).toBe('empty')
  return started
}

describe('引く', () => {
  test('最初は止まっていて、つかむと dragging になる', () => {
    const session = new Session(new FakePaper())
    expect(session).toMatchObject({ state: 'ready', remaining: 10, pulled: 0, idle: true })
    session.grab(point)
    expect(session).toMatchObject({ state: 'dragging', idle: false })
    expect(session.grab(point)).toBe(false)
  })

  test('1 刻みに出す長さは 0.033 m まで', () => {
    const { paper, session } = start(1)
    session.advance(1)
    expect(session.pulled).toBeCloseTo(0.033, 10)
    expect(paper.steps[0].feed).toBe(0.033)
    expect(paper.steps[0].remaining).toBeCloseTo(9.967, 10)
  })

  test('指の位置は、1 フレームの刻みの数で前回の位置から補間する', () => {
    const { paper, session } = start(0)
    session.moveHand({ x: 0.04, y: 0.2, z: 0.095 })
    session.advance(4)
    const hands = paper.steps.map((step) => step.hand!)
    expect(hands.map((hand) => hand.x)).toEqual([0.01, 0.02, 0.03, 0.04].map((x) => expect.closeTo(x, 10)))
    expect(hands.map((hand) => hand.y)).toEqual([0.275, 0.25, 0.225, 0.2].map((y) => expect.closeTo(y, 10)))
  })

  test('床より下まで指を動かしても、床の 0.02 m 上までの分しか出ない', () => {
    const session = new Session(new Strip())
    session.grab(point)
    session.moveHand({ x: 0, y: -1, z: 0.3 })
    session.advance(120)
    expect(session.pulled).toBeCloseTo(0.28, 10)
  })
})

describe('離す', () => {
  test('1 m/s で離すと約 0.299 m 出て止まり、再びつかめる', () => {
    const { session } = start(1 / 120)
    session.advance(12)
    session.release(false)
    expect(session.state).toBe('coasting')
    session.advance(120)
    expect(session).toMatchObject({ state: 'ready', idle: true })
    expect(session.pulled).toBeCloseTo(0.1 + 0.2988, 3)
    expect(session.grab(point)).toBe(true)
  })

  test('離したときの速さは 2.5 m/s まで', () => {
    const { session } = start(1)
    session.advance(10)
    session.release(false)
    session.advance(180)
    expect(session.pulled).toBeCloseTo(0.33 + 0.9503, 3)
  })

  test('直前の 80 ms の平均を使うので、指を止めてから離すと出ない', () => {
    const halfway = start(1 / 120)
    halfway.session.advance(12)
    halfway.paper.wants = 0
    halfway.session.advance(5)
    halfway.session.release(false)
    halfway.session.advance(120)
    expect(halfway.session.pulled).toBeCloseTo(0.1 + 0.1127, 3)

    const stopped = start(1 / 120)
    stopped.session.advance(12)
    stopped.paper.wants = 0
    stopped.session.advance(10)
    stopped.session.release(false)
    expect(stopped.session.state).toBe('ready')
  })

  test('触れてすぐ離すと、何も出ずに ready へ戻る', () => {
    const { session } = start(1)
    session.release(false)
    session.advance(5)
    expect(session).toMatchObject({ state: 'ready', pulled: 0 })
    expect(session.grab(point)).toBe(true)
  })

  test('取り消されたときは勢いを付けない', () => {
    const { session } = start(1 / 120)
    session.advance(12)
    session.release(true)
    expect(session.state).toBe('ready')
  })

  test('勢いの途中でつかむと、勢いは消えて指に従う', () => {
    const { paper, session } = start(1 / 120)
    session.advance(12)
    session.release(false)
    session.advance(10)
    expect(session.grab(point)).toBe(true)
    paper.wants = 0
    const before = session.pulled
    session.advance(20)
    expect(session).toMatchObject({ state: 'dragging', pulled: before })
    session.release(false)
    expect(session.state).toBe('ready')
  })
})

describe('使い切る', () => {
  test('引く途中で残りが 0 になれば empty になり、ちょうど 10 m で止まる', () => {
    const { session } = start(1)
    session.advance(303)
    expect(session.state).toBe('dragging')
    session.advance(1)
    expect(session).toMatchObject({ state: 'empty', remaining: 0, pulled: 10, idle: false })
  })

  test('勢いの途中で残りが 0 になっても empty になる', () => {
    const { session } = start(1)
    session.advance(300)
    session.release(false)
    expect(session.state).toBe('coasting')
    session.advance(20)
    expect(session).toMatchObject({ state: 'empty', remaining: 0, pulled: 10 })
  })

  test('1.5 秒後にすべて初期値に戻る', () => {
    const { paper, session } = finish()
    session.release(false)
    session.advance(179)
    expect(session.state).toBe('empty')
    session.advance(1)
    expect(session).toMatchObject({ state: 'ready', remaining: 10, pulled: 0, idle: true })
    expect(paper.resets).toBe(1)
  })

  test('empty の間はつかめず、つかんだままの指は紙に渡し続ける', () => {
    const { paper, session } = finish()
    expect(session.grab(point)).toBe(false)
    session.advance(1)
    expect(paper.steps.at(-1)).toMatchObject({ feed: 0, hand: point })
    session.release(false)
    expect(session.state).toBe('empty')
    session.advance(1)
    expect(paper.steps.at(-1)!.hand).toBeNull()
  })

  test('初期化の前から触れていた指では、次の紙を引けない', () => {
    const { session } = finish()
    session.advance(180)
    session.moveHand({ x: 0, y: 0.1, z: 0.055 })
    session.advance(10)
    expect(session).toMatchObject({ state: 'ready', pulled: 0 })
    session.release(false)
    expect(session.state).toBe('ready')
    expect(session.grab(point)).toBe(true)
  })

  test('2 本目のロールも、1 本目と同じ長さで使い切る', () => {
    const { session } = finish()
    session.advance(180)
    session.release(false)
    session.grab(point)
    session.advance(303)
    expect(session.state).toBe('dragging')
    session.advance(1)
    expect(session.state).toBe('empty')
  })
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/logic/session.test.ts`
Expected: `src/logic/session` を読み込めずに FAIL

- [ ] **Step 3：`src/logic/session.ts` を書く**

1 刻みの処理の順序は次のとおり。

1. `dragging` なら `feed = min(paper.demand(hand, remaining), MAX_FEED_PER_STEP, remaining)` とし、直近 10 刻みの `feed` を覚える。`coasting` なら `coast` の長さと `remaining` の小さいほうを `feed` とし、速さが 0 になったら `ready` にする
2. `remaining` から `feed` を引く。残り以上を求められた刻みで `remaining` はちょうど 0 になる
3. `paper.advance({ feed, remaining, hand })` を呼ぶ。`ready` と `empty` でも `feed` を 0 にして呼ぶ
4. `remaining` が 0 になったら `empty` にする
5. `empty` に入った次の刻みから数えて 180 刻み目に、すべての値を初期値に戻し、`paper.reset()` を呼ぶ。指の位置も捨てるので、触れたままの指は `grab` をやり直すまで無効になる

離したときの速さは、直近 10 刻みの `feed` の合計を 10 刻み分の時間で割り、`MAX_RELEASE_SPEED` を上限とする。`grab` で直近の記録を空にし、記録が 10 刻みに満たなくても割る時間は変えない。

指の高さの下限 `HAND_MIN_HEIGHT` は `moveHand` でかける。

- [ ] **Step 4：テストが通ることを確かめる**

Run: `npm test`
Expected: 全件 PASS

- [ ] **Step 5：コミットする**

```bash
git add src tests
git commit -m "引く、離す、使い切る、最初に戻るの状態遷移を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 4：固定の刻みと描画のループ

**Files：**
- Create: `src/logic/frame.ts`
- Test: `tests/logic/frame.test.ts`

**Interfaces：**
- Consumes: Task 2 の `Strip`、Task 3 の `Session`
- Produces: `src/logic/frame.ts` の次の宣言

```ts
export class Stepper {
  advance(elapsed: number): number
}

export class FrameLoop {
  constructor(
    requestFrame: (callback: (time: number) => void) => number,
    cancelFrame: (id: number) => void,
    onFrame: (steps: number) => boolean,
  )
  wake(): void
  sleep(): void
}
```

- `Stepper.advance`：経過した秒数を受け取り、進める刻みの数を返す。端数は次に持ち越す。5 回を超えたら 5 を返し、残りは端数も含めて捨てる
- `FrameLoop`：`requestAnimationFrame` を外から受け取るので DOM に頼らない。`time` は ms
- `onFrame`：`true` を返すと続け、`false` を返すと止まる
- `wake`：止まっていれば動かし、動いていれば何もしない。動かし直した最初のフレームは経過時間を 0 とみなす
- `sleep`：予約したフレームを取り消して止める

- [ ] **Step 1：失敗するテストを `tests/logic/frame.test.ts` に書く**

7 章の「フレームの間隔が違っても、出た長さがほぼ一致する」もここで確かめる。0.5 m/s で 0.528 秒引くと 0.264 m、離したあとに約 0.1127 m 出るので、合計の期待値は 0.3767 m。0.528 秒は 8、16、33 ms のどれでも割り切れる。

```ts
import { describe, expect, test } from 'vitest'
import { FrameLoop, Stepper } from '../../src/logic/frame'
import { Session } from '../../src/logic/session'
import { Strip } from '../../src/logic/strip'

describe('経過時間を刻みに分ける', () => {
  test('60 fps では 1 フレームに 2 回進める', () => {
    const stepper = new Stepper()
    expect([1, 2, 3].map(() => stepper.advance(1 / 60))).toEqual([2, 2, 2])
  })

  test('端数を持ち越すので、8 ms 間隔でも 1 秒でほぼ 120 回になる', () => {
    const stepper = new Stepper()
    let steps = 0
    for (let i = 0; i < 125; i++) steps += stepper.advance(0.008)
    expect(Math.abs(steps - 120)).toBeLessThanOrEqual(1)
  })

  test('長く間が空いても 5 回までとし、残りは捨てる', () => {
    const stepper = new Stepper()
    expect(stepper.advance(3)).toBe(5)
    expect(stepper.advance(0)).toBe(0)
  })
})

test.each([8, 16, 1000 / 60, 33])('%d ms 間隔でも、出た長さは約 0.377 m になる', (interval) => {
  const session = new Session(new Strip())
  const stepper = new Stepper()
  const duration = 0.528
  session.grab({ x: 0, y: 0.3, z: 0.055 })
  for (let time = 0; time < duration - 1e-9; ) {
    time += interval / 1000
    session.moveHand({ x: 0, y: 0.3 - 0.5 * Math.min(time, duration), z: 0.055 })
    session.advance(stepper.advance(interval / 1000))
  }
  expect(session.pulled).toBeCloseTo(0.264, 3)
  session.release(false)
  for (let i = 0; i < 200; i++) session.advance(stepper.advance(interval / 1000))
  expect(session.state).toBe('ready')
  expect(Math.abs(session.pulled - 0.3767)).toBeLessThan(0.012)
})

describe('描画のループ', () => {
  function setup(onFrame: (steps: number) => boolean) {
    const pending = new Map<number, (time: number) => void>()
    let nextId = 1
    const loop = new FrameLoop(
      (callback) => {
        pending.set(nextId, callback)
        return nextId++
      },
      (id) => pending.delete(id),
      onFrame,
    )
    const tick = (time: number) => {
      const callbacks = [...pending.values()]
      pending.clear()
      for (const callback of callbacks) callback(time)
    }
    return { loop, pending, tick }
  }

  test('最初のフレームは 0 回、次からは経過時間の分だけ進める', () => {
    const steps: number[] = []
    const { loop, tick } = setup((count) => steps.push(count) > 0)
    loop.wake()
    tick(5000)
    tick(5020)
    expect(steps).toEqual([0, 2])
  })

  test('false を返すと止まり、wake で再開する', () => {
    const { loop, pending, tick } = setup(() => false)
    loop.wake()
    tick(0)
    expect(pending.size).toBe(0)
    loop.wake()
    expect(pending.size).toBe(1)
  })

  test('続けて wake を呼んでも、二重に動かない', () => {
    const { loop, pending } = setup(() => true)
    loop.wake()
    loop.wake()
    expect(pending.size).toBe(1)
  })

  test('隠れている間に経過した時間は捨てる', () => {
    const steps: number[] = []
    const { loop, pending, tick } = setup((count) => steps.push(count) > 0)
    loop.wake()
    tick(0)
    loop.sleep()
    expect(pending.size).toBe(0)
    loop.wake()
    tick(60000)
    expect(steps).toEqual([0, 0])
  })
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/logic/frame.test.ts`
Expected: `src/logic/frame` を読み込めずに FAIL

- [ ] **Step 3：`src/logic/frame.ts` を書く**

`FrameLoop` は `Stepper` を中で持ち、`wake` で動かし直すたびに新しくする。

- [ ] **Step 4：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: テストは全件 PASS、型の検査はエラーなし

- [ ] **Step 5：コミットする**

```bash
git add src tests
git commit -m "固定の刻みと、止められる描画のループを追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 5：Three.js の導入と止まった画面

**Files：**
- Create: `src/view/camera.ts`、`src/view/scene.ts`、`src/view/rollMesh.ts`、`src/view/paperMesh.ts`
- Modify: `package.json`、`package-lock.json`、`vite.config.ts`、`index.html`、`src/main.ts`、`src/style.css`
- Test: `tests/view/camera.test.ts`、`tests/view/meshes.test.ts`

**Interfaces：**
- Consumes: Task 1 の `radiusAt`、`rotationAt` と定数、Task 2 の `Vec3`、`Strip`
- Produces:
  - `createCamera(): PerspectiveCamera`、`fitCamera(camera: PerspectiveCamera, width: number, height: number): void`
  - `createStage(canvas: HTMLCanvasElement): Stage`。`Stage` は `{ readonly scene: Scene; readonly camera: PerspectiveCamera; resize(): void; render(): void }`
  - `createRollMesh(): { readonly object: Object3D; update(remaining: number): void }`
  - `createPaperMesh(): { readonly object: Object3D; update(rows: readonly Vec3[]): void }`
  - `index.html` の `<canvas id="stage">`

- [ ] **Step 1：Three.js を入れる**

```bash
npm install --save-exact three@0.188.0
npm install --save-dev --save-exact @types/three@0.188.0
```

Expected: `ERESOLVE` が出ずに終わり、`package.json` の `dependencies` に `three`、`devDependencies` に `@types/three` が `^` なしで入る

- [ ] **Step 2：カメラの失敗するテストを `tests/view/camera.test.ts` に書く**

```ts
import { Vector3 } from 'three'
import { expect, test } from 'vitest'
import { createCamera, fitCamera } from '../../src/view/camera'

function project(width: number, height: number, x: number, y: number, z: number) {
  const camera = createCamera()
  fitCamera(camera, width, height)
  const point = new Vector3(x, y, z).project(camera)
  return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 }
}

test('縦長の画面で、ロールの中心は上から約 22%、壁と床の境目は約 67% に来る', () => {
  expect(project(390, 844, 0, 0.36, 0).y).toBeCloseTo(0.216, 3)
  expect(project(390, 844, 0, 0, -0.08).y).toBeCloseTo(0.674, 3)
})

test('縦長の画面で、紙の幅は画面の幅の約 4 割になる', () => {
  const width = project(390, 844, 0.057, 0.24, 0.055).x - project(390, 844, -0.057, 0.24, 0.055).x
  expect(width).toBeCloseTo(0.421, 2)
})

test('細長い画面では、注視点で横に 0.24 m 見えるまで後ろへ下がる', () => {
  expect(project(320, 900, 0.12, 0.2, 0.05).x).toBeCloseTo(1, 6)
})

test('横向きでは縦の見え方を保つ', () => {
  expect(project(844, 390, 0, 0.36, 0).y).toBeCloseTo(0.216, 3)
  expect(project(844, 390, 0, 0, -0.08).y).toBeCloseTo(0.674, 3)
})
```

- [ ] **Step 3：ロールと帯の失敗するテストを `tests/view/meshes.test.ts` に書く**

```ts
import { Box3, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { Strip } from '../../src/logic/strip'
import { createPaperMesh } from '../../src/view/paperMesh'
import { createRollMesh } from '../../src/view/rollMesh'

test('紙を出すと、ロールの手前の面が下へ動き、細くなる', () => {
  const roll = createRollMesh()
  const paper = roll.object.getObjectByName('paper')!
  const front = () => {
    roll.object.updateMatrixWorld(true)
    return paper.localToWorld(new Vector3(0, 0, 1))
  }
  roll.update(10)
  expect(front().y).toBeCloseTo(0.36, 6)
  expect(front().z).toBeCloseTo(0.055, 6)
  roll.update(9.99)
  expect(front().y).toBeCloseTo(0.3501, 3)
  roll.update(5)
  expect(paper.scale.y).toBeCloseTo(0.0413824, 6)
  expect(paper.scale.z).toBeCloseTo(0.0413824, 6)
})

test('出し切ると紙が消えて芯だけが残り、戻すと紙が現れる', () => {
  const roll = createRollMesh()
  roll.update(0)
  expect(roll.object.getObjectByName('paper')!.visible).toBe(false)
  expect(roll.object.getObjectByName('core')!.visible).toBe(true)
  roll.update(10)
  expect(roll.object.getObjectByName('paper')!.visible).toBe(true)
})

test('帯は出口から先端まで、紙の幅で張る', () => {
  const paper = createPaperMesh()
  paper.update(new Strip().rows())
  const box = new Box3().setFromObject(paper.object)
  expect(box.max.y).toBeCloseTo(0.36, 6)
  expect(box.min.y).toBeCloseTo(0.24, 6)
  expect(box.max.x - box.min.x).toBeCloseTo(0.114, 6)
  expect(box.max.z).toBeCloseTo(0.055, 6)
  paper.update([])
  expect(paper.object.visible).toBe(false)
})
```

- [ ] **Step 4：失敗することを確かめる**

Run: `npm test -- tests/view`
Expected: `src/view` のファイルを読み込めずに FAIL

- [ ] **Step 5：`src/view/camera.ts` を書く**

縦の画角 35 度、`near` 0.05、`far` 10。注視点までの距離は `max(CAMERA_DISTANCE, MIN_VISIBLE_WIDTH / (2・tan(17.5°)・縦横比))` とし、見下ろす角度 25 度を保って動かす。直後の座標の変換で使うので、`fitCamera` の終わりで `updateProjectionMatrix` と `updateMatrixWorld` を呼ぶ。

- [ ] **Step 6：`src/view/rollMesh.ts` を書く**

- `object` は高さ `ROLL_HEIGHT` に置いた `Group`。子の名前は `paper` と `core`
- `paper` は半径 1、長さ `PAPER_WIDTH`、48 分割の円筒を x 軸に向け、y と z の拡大率を `radiusAt`、`rotation.x` を `rotationAt` に合わせる。白の `MeshLambertMaterial`
- `paper` の曲面に、軸と平行な細い箱を 0、70、160、250 度の位置に置く。半径 1 の座標で厚み 0.01、幅 0.04、色 `#C3D0D6`。間隔を不ぞろいにすると、速く回したときに逆回転に見えにくい
- `core` は半径 `CORE_RADIUS`、長さ 0.116 m、色 `#C9A27A` の円筒。拡大も回転もさせない
- 残りが 0 のとき `paper` を隠す

- [ ] **Step 7：`src/view/paperMesh.ts` を書く**

幅 `PAPER_WIDTH`、高さ 1 の `PlaneGeometry` を 1 つ使い、`rows` の最初と最後の点に合わせて位置と縦の拡大率を変える。白の `MeshLambertMaterial` に `DoubleSide` を指定する。`rows` が空なら隠す。

- [ ] **Step 8：`src/view/scene.ts` に `createStage` を書く**

- `WebGLRenderer`：`antialias` を有効にし、`devicePixelRatio` は `MAX_PIXEL_RATIO` を上限とする
- `resize`：キャンバスの `clientWidth` と `clientHeight` を読み、`setSize` の第 3 引数を `false` にして CSS の大きさを変えず、`fitCamera` を呼ぶ。どちらかが 0 なら何もしない
- 背景：`#DFF1F7`。これを壁とみなす
- 床：y = 0、z は `WALL_Z` から 2 m まで、幅 10 m の面。`MeshBasicMaterial` で `#CDE5EE`
- ライト：`HemisphereLight` は空が白、地面が `#DFF1F7`、強さ 1.8。`DirectionalLight` は白、強さ 2、位置 (−0.5, 1.2, 1)。影は使わない
- ホルダー：`#C4CCD0` の `MeshLambertMaterial`。壁の板は 0.16 × 0.05 × 0.008 m で壁に付ける。左右の腕は幅 0.006 m、高さ 0.02 m で x = ±0.066 m に置き、壁から z = 0.01 m まで伸ばす。棒は半径 0.005 m で左右の腕をつなぐ

- [ ] **Step 9：画面に組み込む**

- `index.html` の `body` の先頭に `<canvas id="stage"></canvas>` を足す
- `src/style.css` で `#stage` を `position: fixed`、`inset: 0`、`width: 100%`、`height: 100%`、`display: block` にする
- `src/main.ts` で `Strip` と舞台、ロール、帯を作り、`update(10)` 相当の初期の状態を反映する。キャンバスを `ResizeObserver` で見張り、通知のたびに `resize` と `render` を続けて呼ぶ。監視を始めた直後にも通知が来るので、最初の描画も兼ねる

- [ ] **Step 10：ビルドの警告を確かめ、上限を変える**

Run: `npm run build`
Expected: 成功するが、`Some chunks are larger than 500 kB` の警告が出る。試作では、圧縮後の JavaScript は約 552 kB、gzip で約 138 kB だった

`vite.config.ts` の `base` の次に `build: { chunkSizeWarningLimit: 700 }` を足す。Three.js は最初の描画に必ず要り、分割しても読み込む量は減らないので分割しない。上限は、段階 3 以降で意図せず増えたら気づける大きさに留める。事前キャッシュの 1 ファイルの上限は 2 MiB なので変えない。

Run: `npm run build`
Expected: 大きさの警告が出ない

- [ ] **Step 11：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS。`tests/pwa/serviceWorker.test.ts` の「Service Worker 自身を除く全ファイルを事前にキャッシュする」も、Three.js を含む JavaScript を対象にしたまま通る

- [ ] **Step 12：パソコンのブラウザで見る**

1. `npm run dev` を起動し、Chrome で `http://localhost:5173/PullTheToiletPaper/` を開く
2. 開発者ツールで端末の表示に切り替え、390 × 844 にする
3. 横向きの 844 × 390 に変える

Expected:
- 白いロールが上寄りにあり、手前から短い紙が垂れ、下 3 分の 1 が少し濃い水色の床になる
- 白い紙が背景に埋もれず、ロールの丸みと線が見える
- 横向きにしても絵がゆがまず、左右の余白が増えるだけになる
- Console にエラーがない

- [ ] **Step 13：コミットする**

```bash
git add package.json package-lock.json vite.config.ts index.html src tests
git commit -m "Three.js でロール、ホルダー、床を描く" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 6：つかんで引く

**Files：**
- Create: `src/view/picker.ts`、`src/input/pointer.ts`
- Modify: `src/logic/paper.ts`、`src/main.ts`、`src/style.css`、`tests/pwa/page.test.ts`
- Test: `tests/view/picker.test.ts`、`tests/input/pointer.test.ts`

**Interfaces：**
- Consumes: Task 1 の `radiusAt`、Task 2 の `Vec3` と `Strip`、Task 3 の `Session`、Task 4 の `FrameLoop`、Task 5 の `createCamera`、`fitCamera`、`createStage`、`createRollMesh`、`createPaperMesh`
- Produces: 次の宣言。`ScreenPoint` は `view` と `input` の両方が使うので、依存の向きを守って `src/logic/paper.ts` に置く

`src/logic/paper.ts`：

```ts
export interface ScreenPoint { readonly x: number; readonly y: number }
```

`src/view/picker.ts`：

```ts
export interface Viewport { readonly camera: PerspectiveCamera; readonly width: number; readonly height: number }
export function toScreen(point: Vec3, viewport: Viewport): ScreenPoint
export function pickPaper(at: ScreenPoint, rows: readonly Vec3[], radius: number, viewport: Viewport): Vec3 | null
export class DragPlane {
  constructor(grabbed: Vec3, at: ScreenPoint, viewport: Viewport)
  toWorld(at: ScreenPoint, viewport: Viewport): Vec3
}
```

`src/input/pointer.ts`：

```ts
export interface PointerHandlers {
  down(at: ScreenPoint): void
  move(at: ScreenPoint): void
  up(cancelled: boolean): void
}
export function attachPointer(canvas: HTMLElement, handlers: PointerHandlers): void
export function suppressBrowserGestures(target: Document): void
```

- [ ] **Step 1：つかむ判定の失敗するテストを `tests/view/picker.test.ts` に書く**

```ts
import { describe, expect, test } from 'vitest'
import { Strip } from '../../src/logic/strip'
import { createCamera, fitCamera } from '../../src/view/camera'
import { DragPlane, pickPaper, toScreen, type Viewport } from '../../src/view/picker'

function viewportOf(width: number, height: number): Viewport {
  const camera = createCamera()
  fitCamera(camera, width, height)
  return { camera, width, height }
}

const rows = new Strip().rows()
const tip = rows[rows.length - 1]

describe.each([[390, 844], [320, 900], [844, 390]])('%d × %d の画面', (width, height) => {
  const viewport = viewportOf(width, height)
  const pick = (x: number, y: number) => pickPaper({ x, y }, rows, 0.055, viewport)

  test('触れた場所に最も近い行をつかむ', () => {
    const at = toScreen(rows[3], viewport)
    expect(pick(at.x, at.y)).toEqual(rows[3])
  })

  test('左右は紙の端から 24 px 外側までつかめる', () => {
    const edge = toScreen({ ...tip, x: 0.057 }, viewport)
    expect(pick(edge.x + 23, edge.y)).toEqual(tip)
    expect(pick(edge.x + 25, edge.y)).toBeNull()
    expect(pick(width - edge.x - 23, edge.y)).toEqual(tip)
    expect(pick(width - edge.x - 25, edge.y)).toBeNull()
  })

  test('先端の下も 24 px までつかめ、その先の背景ではつかめない', () => {
    const { x, y } = toScreen(tip, viewport)
    expect(pick(x, y + 23)).toEqual(tip)
    expect(pick(x, y + 25)).toBeNull()
  })

  test('ロールの正面に触れると、出口の行をつかむ', () => {
    const front = toScreen({ x: 0, y: 0.4, z: 0.03 }, viewport)
    expect(pick(front.x, front.y)).toEqual(rows[0])
    expect(pick(front.x, 0)).toBeNull()
  })

  test('つかんだ瞬間の指は、つかんだ点と同じ位置になる', () => {
    const at = toScreen(rows[3], viewport)
    const offCenter = { x: at.x + 30, y: at.y + 5 }
    const hand = new DragPlane(rows[3], offCenter, viewport).toWorld(offCenter, viewport)
    expect(hand.x).toBeCloseTo(rows[3].x, 6)
    expect(hand.y).toBeCloseTo(rows[3].y, 6)
    expect(hand.z).toBeCloseTo(rows[3].z, 6)
  })

  test('下へ動かすと、10 度の傾きで手前に出る', () => {
    const at = toScreen(rows[3], viewport)
    const hand = new DragPlane(rows[3], at, viewport).toWorld({ x: at.x, y: at.y + 100 }, viewport)
    expect(hand.y).toBeLessThan(rows[3].y)
    expect((hand.z - rows[3].z) / (rows[3].y - hand.y)).toBeCloseTo(0.17633, 4)
  })
})

test('帯がないときはつかめない', () => {
  const viewport = viewportOf(390, 844)
  expect(pickPaper(toScreen(rows[0], viewport), [], 0.02, viewport)).toBeNull()
})
```

- [ ] **Step 2：指の追跡の失敗するテストを `tests/input/pointer.test.ts` に書く**

Node.js の `EventTarget` と `Event` を使い、DOM を再現するパッケージは足さない。

```ts
import { expect, test } from 'vitest'
import { attachPointer, suppressBrowserGestures } from '../../src/input/pointer'

function setup() {
  const captured: number[] = []
  const calls: unknown[][] = []
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture: (id: number) => captured.push(id),
  })
  attachPointer(canvas as unknown as HTMLElement, {
    down: ({ x, y }) => calls.push(['down', x, y]),
    move: ({ x, y }) => calls.push(['move', x, y]),
    up: (cancelled) => calls.push(['up', cancelled]),
  })
  const fire = (type: string, pointerId: number, init: object = {}) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), { pointerId, clientX: 10, clientY: 20, button: 0, isPrimary: true, ...init }),
    )
  return { calls, captured, fire }
}

test('触れた指を画面の端まで追い、離したことを 1 度だけ伝える', () => {
  const { calls, captured, fire } = setup()
  fire('pointerdown', 1)
  fire('pointermove', 1, { clientY: 50 })
  fire('pointerup', 1)
  fire('lostpointercapture', 1)
  expect(captured).toEqual([1])
  expect(calls).toEqual([['down', 10, 20], ['move', 10, 50], ['up', false]])
})

test('2 本目の指は、触れても動かしても離しても無視する', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1)
  fire('pointerdown', 2, { isPrimary: false })
  fire('pointermove', 2, { isPrimary: false })
  fire('pointerup', 2, { isPrimary: false })
  fire('pointermove', 1)
  expect(calls).toEqual([['down', 10, 20], ['move', 10, 20]])
})

test.each(['pointercancel', 'lostpointercapture'])('%s は取り消しとして伝える', (type) => {
  const { calls, fire } = setup()
  fire('pointerdown', 1)
  fire(type, 1)
  expect(calls).toEqual([['down', 10, 20], ['up', true]])
})

test('離した通知が届かなくても、次に触れた指で操作できる', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1)
  fire('pointerdown', 7)
  fire('pointermove', 7)
  expect(calls).toEqual([['down', 10, 20], ['up', true], ['down', 10, 20], ['move', 10, 20]])
})

test('マウスの右ボタンと、押していないマウスの動きは無視する', () => {
  const { calls, fire } = setup()
  fire('pointerdown', 1, { button: 2 })
  fire('pointermove', 1)
  expect(calls).toEqual([])
})

test.each(['touchmove', 'gesturestart', 'contextmenu'])('%s の既定動作を止める', (type) => {
  const target = new EventTarget()
  suppressBrowserGestures(target as unknown as Document)
  const event = new Event(type, { cancelable: true })
  target.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})
```

- [ ] **Step 3：既定動作を止める CSS の失敗するテストを、`tests/pwa/page.test.ts` の `describe` に足す**

```ts
  test.each(['touch-action:none', 'overscroll-behavior:none', 'overflow:hidden', '-webkit-touch-callout:none', 'user-select:none'])(
    '公開する CSS に %s がある',
    (declaration) => {
      const css = distFiles().filter((file) => file.endsWith('.css')).map(readDist).join('')
      expect(css.replaceAll(/\s/g, '')).toContain(declaration)
    },
  )
```

- [ ] **Step 4：失敗することを確かめる**

Run: `npm test`
Expected: `tests/view/picker.test.ts` と `tests/input/pointer.test.ts` は読み込めずに FAIL、足した CSS のテスト 5 件も FAIL。ほかは PASS

- [ ] **Step 5：`src/view/picker.ts` を書く**

`pickPaper`：

- 上の限界は、ロールの中心からカメラの上方向へ `radius` だけ離れた点を画面に変え、その 24 px 上とする。下の限界は、画面で最も下にある行の 24 px 下とする
- その間なら、画面の距離が最も近い行を選び、その行の左右の端から 24 px 外側までを許す。出口より上では自然に `rows[0]` が選ばれる

`DragPlane`：

- 平面は `grabbed` を通り、法線は `(0, sin 10°, cos 10°)`
- つかんだ瞬間の交点と `grabbed` の差を覚え、以後の交点に足す

- [ ] **Step 6：`src/input/pointer.ts` を書く**

- 追跡中の `pointerId` を 1 つだけ持つ。追跡中に `isPrimary` が `true` の `pointerdown` が来たら、前の指は離れたのに通知が届かなかったとみなし、`up(true)` を呼んでから新しい指を追う
- `button` が 0 でない `pointerdown` は無視する
- `suppressBrowserGestures` は 3 つのイベントを `passive: false` で登録し、`preventDefault` を呼ぶ

- [ ] **Step 7：`src/style.css` に既定動作の抑止を足す**

`html` と `body` の両方に、`position: fixed`、`inset: 0`、`margin: 0`、`overflow: hidden`、`overscroll-behavior: none`、`touch-action: none`、`-webkit-touch-callout: none`、`-webkit-user-select: none`、`user-select: none` を指定する。`touch-action` は継承されないので `#stage` にも指定する。`html` の背景色は残す。

- [ ] **Step 8：`src/main.ts` でつなぐ**

Task 5 の `ResizeObserver` は残し、次の形でつなぐ。

```ts
const viewport = () => ({ camera: stage.camera, width: canvas.clientWidth, height: canvas.clientHeight })
let plane: DragPlane | null = null

const loop = new FrameLoop(
  (callback) => requestAnimationFrame(callback),
  (id) => cancelAnimationFrame(id),
  (steps) => {
    session.advance(steps)
    draw()
    return !session.idle
  },
)

attachPointer(canvas, {
  down(at) {
    const point = pickPaper(at, paper.rows(), radiusAt(session.remaining), viewport())
    if (point && session.grab(point)) plane = new DragPlane(point, at, viewport())
    loop.wake()
  },
  move(at) {
    if (plane) session.moveHand(plane.toWorld(at, viewport()))
  },
  up(cancelled) {
    plane = null
    session.release(cancelled)
  },
})
```

- `draw()` は、ロール、帯の順に `session` と `paper` の値を反映し、`stage.render()` を呼ぶ。`ResizeObserver` の通知では `stage.resize()` のあとに `draw()` を呼ぶ
- `suppressBrowserGestures(document)` を呼ぶ
- `visibilitychange` で、`document.hidden` なら `loop.sleep()`、そうでなければ `loop.wake()` を呼ぶ
- キャンバスの `webglcontextrestored` で `loop.wake()` を呼ぶ。隠れている間に描画の資源を失うと、ループが止まったままでは画面が空になるため

- [ ] **Step 9：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 10：パソコンのブラウザで、マウスで引いて確かめる**

`npm run dev` を起動し、Chrome で `http://localhost:5173/PullTheToiletPaper/` を開き、端末の表示の 390 × 844 にする。

| 操作 | 期待する結果 |
| --- | --- |
| 紙の先端を押したまま下へ動かす | 紙が付いてきて、ロールの手前の面が下へ回る |
| 動かしながら離す | 少し出続けて 1 秒ほどで止まる |
| 押したまま止め、1 秒待って離す | 紙は出ない |
| 押したまま下へ動かし、上へ戻し、また下へ動かす | 戻す間は回らず、前の一番低い位置を過ぎてから再び回る |
| 勢いで出ている途中で、ロールの正面を押す | すぐに止まる |
| 背景を押して動かす | 何も起きない |
| 20 回ほど引き続ける | ロールが細くなり、最後は茶色の芯だけになる。約 1.5 秒後に新しいロールと短い紙が現れて止まる |
| 引き終えたときに押したままにし、新しいロールが出てから動かす | 紙は出ない。一度離すとつかめる |
| 開発者ツールの Performance で、止まってから 3 秒間を記録する | アプリの描画のフレームが動いていない |

帯が床に届いたあとは、帯そのものの見た目は変わらない。紙が出ていることは、ロールの線の動きと太さで判断する。

- [ ] **Step 11：コミットする**

```bash
git add src tests
git commit -m "紙をつかんで引く操作を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 7：長さの表示

**Files：**
- Create: `src/hud/lengthLabel.ts`
- Modify: `index.html`、`src/style.css`、`src/main.ts`
- Test: `tests/hud/lengthLabel.test.ts`

**Interfaces：**
- Consumes: Task 3 の `Session.pulled`、Task 6 の `draw()`
- Produces:
  - `formatLength(pulled: number): string`
  - `createLengthLabel(element: { textContent: string | null }): { update(pulled: number): void }`

- [ ] **Step 1：失敗するテストを `tests/hud/lengthLabel.test.ts` に書く**

```ts
import { expect, test } from 'vitest'
import { createLengthLabel, formatLength } from '../../src/hud/lengthLabel'

test.each([
  [0, '0.0 m'],
  [0.0999, '0.0 m'],
  [0.1, '0.1 m'],
  [3.4, '3.4 m'],
  [3.4999, '3.4 m'],
  [9.9999, '9.9 m'],
  [10, '10.0 m'],
])('%d m は「%s」と表示する', (pulled, text) => {
  expect(formatLength(pulled)).toBe(text)
})

test('表示が変わったときだけ書き換える', () => {
  const writes: string[] = []
  const label = createLengthLabel({
    get textContent() { return writes.at(-1) ?? null },
    set textContent(text) { writes.push(text ?? '') },
  })
  for (const pulled of [0, 0.05, 0.12, 0.19, 0]) label.update(pulled)
  expect(writes).toEqual(['0.0 m', '0.1 m', '0.0 m'])
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/hud/lengthLabel.test.ts`
Expected: `src/hud/lengthLabel` を読み込めずに FAIL

- [ ] **Step 3：`src/hud/lengthLabel.ts` を書き、画面に組み込む**

- `index.html` のキャンバスの次に `<div id="length">0.0 m</div>` を足す
- `src/style.css` の `#length`：`position: fixed`、`top: calc(env(safe-area-inset-top) + 16px)`、`left: 0`、`right: 0`、`text-align: center`、`font: 600 28px system-ui, sans-serif`、`font-variant-numeric: tabular-nums`、`color: #33525F`、`pointer-events: none`。`font` は数字の指定も初期化するので、`font-variant-numeric` を後に書く
- `src/main.ts` の `draw()` で `label.update(session.pulled)` を呼ぶ。ロール、帯、長さが同じフレームで最初に戻る

- [ ] **Step 4：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 5：パソコンのブラウザで、マウスで引いて確かめる**

`npm run dev` を起動し、Task 6 と同じ画面で紙を引く。

Expected:
- 上部の中央に「0.0 m」と出て、引くと 0.1 m ずつ増え、数字の幅が揺れない
- 芯だけになったときに「10.0 m」になり、新しいロールが現れると同時に「0.0 m」に戻る
- 文字の上から下へなぞっても、文字が選択されない

- [ ] **Step 6：コミットする**

```bash
git add index.html src tests
git commit -m "引き出した長さの表示を追加する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 8：公開と実機での確認

**Files：** なし。問題が見つかったときだけ該当するファイルを直す

**Interfaces：**
- Consumes: Task 1〜7 のコミットと、段階 1 の `deploy.yml`
- Produces: 更新された `https://tonionagauzzi.github.io/PullTheToiletPaper/` と、段階 2 の完了の判定

- [ ] **Step 1：ワークフローと同じ手順を手元で通す**

```bash
npm ci && npm run typecheck && npm test && npm run build
git status --short
git log --oneline origin/main..main
```

Expected: すべて成功し、未コミットの変更がなく、Task 1〜7 のコミットだけが並ぶ

- [ ] **Step 2：ビルドした版をオフラインで開く**

1. `npm run preview` を起動し、Chrome で `http://localhost:4173/PullTheToiletPaper/` を開く
2. 開発者ツールの Application で Service Worker が有効になるのを待ち、preview を止めて読み込み直す

Expected: ロールが表示され、マウスで引ける。終わったら Service Worker の登録を Application から解除する

- [ ] **Step 3：ユーザーの了承を得てから、push する**

Step 1 のコミットの一覧を見せ、push すると公開サイトに配置されることを伝えて了承を得る。以前の push の了承は使い回さない。

```bash
git push origin main
gh run list -R tonionagauzzi/PullTheToiletPaper --workflow deploy.yml --limit 1
gh run watch <実行の ID> -R tonionagauzzi/PullTheToiletPaper --exit-status
```

Expected: `build` と `deploy` の両方が成功する

- [ ] **Step 4：公開 URL をパソコンの Chrome で開く**

Expected: ロールが表示されてマウスで引け、Console にエラーがない。前の版が出たら、タブをすべて閉じて開き直す

- [ ] **Step 5：ユーザーが Android で確かめる**

このステップと次のステップはユーザーが手持ちの端末で実施する。実装者は手順を渡して結果を聞き、結果を推測で埋めない。

準備：
- ホーム画面の「ペーパー」を起動して 10 秒ほど待ち、履歴から消して終了し、もう一度起動する。段階 2 でも新しい版を自動では反映しないため

手順：
1. 紙の先端をつかんで、ゆっくり下へなぞる
2. 速くなぞって離す
3. なぞったまま指を止めてから離す
4. 紙の左右の少し外側、ロールの正面、背景からそれぞれなぞる
5. 引いている途中で 2 本目の指を触れ、離す
6. 指を画面の下端まで動かす。横や上にも動かす
7. 何も引いていない状態で、画面の上端から下へなぞる
8. 2 本の指を広げる。画面を長押しする
9. 続けて引き、10.0 m まで出し切る
10. 勢いで出ている途中で別のアプリに移り、数秒後に戻る
11. 機内モードにし、アプリを終了して起動する

期待する結果：
- 指に紙が付いてきて、ロールが回って細くなる
- 離すと少し出て止まる。指を止めてから離すと出ない
- 紙の少し外側とロールの正面からはつかめ、背景からはつかめない
- 2 本目の指を触れても、紙は最初の指に従う
- 指を下端まで動かしても紙やロールが乱れず、上へ戻しても巻き戻らない
- 画面がスクロール、再読み込み、拡大されず、長押しでメニューや文字の選択が出ない
- 上部の長さが読め、カメラの穴や時刻の表示と重ならない
- 10.0 m で芯だけになり、約 1.5 秒後に新しいロールと 0.0 m に戻って止まる
- 戻ったときに紙が一気に出ず、続きから遊べる
- 機内モードでも遊べる
- 目で見て分かるカクつきがない

- [ ] **Step 6：ユーザーが iOS で確かめる**

準備と手順は Android と同じ。加えて次を試す。

1. 引っぱり更新：画面の上端と中央から、下へ大きくなぞる
2. ピンチ：紙の上と背景で、2 本の指を広げる、縮める。背景をすばやく 2 回たたく
3. 長押しのメニュー：紙、背景、長さの文字をそれぞれ 2 秒ほど押す
4. 端からの戻る操作：画面の左端から右へ、右端から左へなぞる
5. 紙を引いたまま、指を画面の下端まで動かす
6. Safari でも公開 URL を開き、紙を引く

期待する結果：
- Android の期待する結果がすべて当てはまる
- 引っぱり更新の印が出ず、画面がゴムのように動かない
- 拡大されない
- メニュー、虫眼鏡、文字の選択が出ない
- 端からの戻る操作が働いても、紙の途中でなければ許容する。紙を引いているときに働いたら記録する
- 指が下端でホームへ戻る操作と重なり、アプリから離れた場合も、戻ったあとに紙をつかめる
- 画面の上下に白や黒の帯がない

- [ ] **Step 7：合わない項目を直す**

- 直したら `npm test` と `npm run typecheck` を通し、ユーザーの了承を得てから push し、公開 URL と端末で確かめ直す
- 紙の出る速さや止まり方の好みは、`src/config.ts` の値で調整する。1 ロールの 10 m は変えない
- テストの期待値に関わる定数を変えたら、設計文書の式から期待値を計算し直す

- [ ] **Step 8：完了を判定する**

Android と iOS の期待する結果がすべてそろったら、段階 2 を完了とし、段階 3 の計画に進んでよいかをユーザーに聞く。

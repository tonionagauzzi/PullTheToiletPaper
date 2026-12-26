# Pull The Toilet Paper 段階 4「音」実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** なぞる速さに合わせて、紙がこすれる音とロールが回る音が変わり、紙が止まれば音も止まる状態にする。

**Architecture：** 紙の速さと、4 分の 1 回転したかどうかは、残りの長さの変化から `logic/sound` で求める。`audio/paperSound` は、その 2 つを受け取って Web Audio のノードの値を変えるだけにする。`Session`、`FrameLoop`、`input/pointer` は変えない。

**Tech Stack：** TypeScript 7、Vite 8、Vitest 5、Web Audio。依存パッケージは足さない

**Spec：** `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`。段階 4 の範囲は 6 章の表、中心は 5.6、ほかに 5.1、5.10、7 章

## 完了の定義

- Android と iOS の両方で、なぞる速さに合わせて音が変わる
- 紙が止まれば音も止まる。指を離して勢いで出ている間も、速さに合った音が続く
- 出し切ったあとと、最初に戻る間は鳴らない
- 画面を閉じて戻っても、次の操作で音が戻る
- 音のために描画が止まったり、止まるはずのフレームのループが回り続けたりしない

## Global Constraints

- 入れないもの：音を消すボタン、出し切ったときや新しいロールに戻るときの音、録音素材、更新の反映。画面には何も足さない
- 消音スイッチが入った iPhone で鳴らないことは許容する。`navigator.audioSession` は触らない
- `logic` は Web Audio、Three.js、DOM、現在時刻、`Math.random` を使わない。乱数は関数で受け取る。依存の向きは `main` から各モジュール、各モジュールから `logic` への一方向にする
- 毎フレームの処理では、配列もオブジェクトも Web Audio のノードも作らない
- 定数は `src/config.ts` に集める。テストの期待値は数値で書く
- コードのコメントは「なぜ」だけを書く。ビルドファイルにはコメントを入れない
- テストは `npm test`、型の検査は `npm run typecheck` で動かす
- コミットは main に直接する。メッセージは日本語の 1 文とし、空行を挟んで、実装したセッションに指定された `Co-Authored-By` の行を付ける。以下のコマンドの `<モデル名>` はその値に置き換える
- push は公開サイトへの配置を伴うので、Task 5 で了承を得るまでしない

## Review Focus

設計文書に明記がなく、使う人が困りやすい条件を、起きやすい順に並べる。

1. 最初の操作がなぞりで、軽く触れて離す操作を一度もしない場合：遅くとも 2 回目のなぞりから音が出る。Task 5 の実機の確認
2. 電話などで中断された場合や、画面を閉じて戻った場合：次の操作で音が戻り、触れた瞬間に前の音の続きが鳴らない。Task 2 のテストと Task 5 の実機の確認
3. 指の位置が 1 フレームおきにしか届かない場合：同じ速さで引いている間、音が細かく途切れない。Task 1 のテスト
4. 別のアプリで音楽を再生している場合：音楽が止まらず、紙の音が重なる。Task 5 の実機の確認
5. `AudioContext` を作れない場合：音なしのまま、紙は引ける。Task 2 のテストと Task 3 のブラウザでの確認

## 確かめた結果

2026-12-26 に、リポジトリの外の作業用コピーで、この計画のテストとコードをすべて動かした。268 件のテストと型の検査、ビルドが通っている。

### ヘッドレスの Chrome

タッチの操作を模して、390 × 844 の画面で動かした。

- 触れている間は `suspended` で、指を離すと 0.05 秒ほどで `running` になった。最初のなぞりは離すまで無音で、離したあとの勢いの分から鳴った
- 速くなぞるほど、ゲインもフィルターの周波数も大きくなった。300 px を 0.9 秒でなぞる途中は 0.07 と 1,095 Hz、0.35 秒では 0.11 と 1,393 Hz
- 指を止めて 0.4 秒後には、つかんだままでもゲインが 0 になった。紙が止まったあとはループも止まり、1 秒間に描画の予約が 1 回も増えなかった
- 隠すと `suspended` になった。戻ったあと背景に触れて離すと `running` になり、ゲインは 0 から始まった。隠す操作は `document.hidden` の差し替えで模した
- 例外とエラーはない。最初に触れたとき、`The AudioContext was not allowed to start` の警告が 3 件出る。触れた時点では操作とみなされないためで、動きに影響はないので許容する
- `AudioContext` を消した環境でも、エラーなしで紙を引けた

### 波形

`OfflineAudioContext` で描き出した。44.1 kHz と 48 kHz で差はほとんどない。

| 条件 | 最大の振幅 | 実効値 |
| --- | --- | --- |
| 止まっている | 0 | 0 |
| こすれる音、0.1 m/s | 0.04 | 0.009 |
| こすれる音、1 m/s | 0.13 | 0.035 |
| こすれる音、2.5 m/s 以上 | 0.25 | 0.07 |
| 回る音、1 秒に 30 回 | 0.12 | 0.046 |
| 両方を最大で 4 秒、10 回 | 0.36 | 測っていない |

- 振幅の上限 1 に対して余裕があり、クリップしない
- 目標を 0 にしてから 0.1 秒後の実効値は、直前の 1% ほどになる

耳で聞いた確認はしていない。音色と音量のよしあしは、Task 5 で実機で聞いて決める。

### iOS の制約と出典

2026-12-26 に確かめた。

| 確かめたこと | 出典 | 設計への反映 |
| --- | --- | --- |
| 接頭辞なしの `AudioContext` は Safari 14.1 から使える | [MDN の互換性データ](https://github.com/mdn/browser-compat-data/blob/main/api/AudioContext.json) | `webkitAudioContext` は使わない。Three.js 0.188 が要る WebGL 2 は Safari 15 からなので、対象の端末は減らない |
| タッチの `pointerdown` は操作とみなされず、`pointerup` と `touchend` はみなされる | [MDN の User activation](https://developer.mozilla.org/en-US/docs/Web/Security/User_activation) | 両方で `resume()` を呼ぶ。最初のなぞりは離すまで鳴らないことがある |
| Android の Chrome は、ホーム画面に追加したサイトの音を操作の前でも許す | [Chrome の自動再生の方針](https://developer.chrome.com/blog/autoplay) | ホーム画面のアプリでは、最初のなぞりから鳴る見込み |
| iOS の Safari は、画面を離れると `interrupted` になり、`resume()` が要る | [MDN の state](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state) | 状態の名前で分けず、`running` でなければ次の操作で `resume()` を呼ぶ |
| なぞって離した `touchend` では再開できないという報告がある。未解決 | [WebKit 248265](https://bugs.webkit.org/show_bug.cgi?id=248265) | 画面のどこに軽く触れても再開できるようにする。実機で確かめる |
| 裏に回って戻ると、`resume()` が終わらないか、`running` でも無音になる報告が複数ある。未解決 | WebKit [263627](https://bugs.webkit.org/show_bug.cgi?id=263627)、[276016](https://bugs.webkit.org/show_bug.cgi?id=276016)、[281566](https://bugs.webkit.org/show_bug.cgi?id=281566)、[291892](https://bugs.webkit.org/show_bug.cgi?id=291892) | 隠れたときに自分で `suspend()` する。戻らない場合の直し方は Task 5 に書く |
| Web Audio は消音スイッチで消える | [WebKit 237322](https://bugs.webkit.org/show_bug.cgi?id=237322) | 許容すると決めてあるので、既定のままにする |

## 設計の判断

| 判断 | 理由 |
| --- | --- |
| 紙の速さは `session.remaining` の変化から求め、`Session` に読み取り口を足さない | 引いている間も勢いの間も同じ式になり、たるんだ紙を動かしたときや指を上へ戻したときは自然に 0 になる |
| 速さは直前 0.05 秒の平均とする | 指の位置が届かないフレームでは紙が出ない。試作で 1 フレームごとの速さを使うと、音量の目標が 0 と 0 以外を行き来した |
| こすれる音の音量は速さの平方根、周波数は速さに比例させ、2.5 m/s で上限にする | 比例だと、ゆっくり引いたときにほとんど聞こえない |
| 回る音は 1 フレームに 1 回、1 秒に 30 回までとする | 芯の近くを最大の速さで引くと 1 秒に 126 回になり、ブザーのように聞こえる |
| 上限で鳴らせなかった分は、1 回だけ待たせて次に鳴らす | 捨てると、上限を少し超えた速さで、回数が半分近くまで減る |
| 回る音は、鳴らし続けている発振器の音量を上げ下げして作る | 鳴らすたびにノードを作らずに済み、音が重なっても音量が上限を超えない |
| 回る音の高さは 220 Hz の三角波とする | スマホのスピーカーは低い音が小さい。三角波なら倍音で聞こえやすい |
| 音量を変える指示は、`running` のときだけ出す | 止まっている間は時刻が進まず、指示が同じ時刻にたまる |
| 隠れたときと中断されたときは、予約を消して音量を 0 にする | 残したまま止めると、次に触れた瞬間に前の音の続きが鳴る |
| `resume()` は `window` の `pointerdown` と `pointerup` で呼ぶ | `attachPointer` は、紙をつかまなかった指の `pointerup` を伝えない |
| 紙が止まっても `AudioContext` は動かしたままにする | 触れるたびに再開すると音が遅れ、iOS の再開の不具合にも当たりやすい |
| `index.html` とマニフェストは変えない | 音に必要な指定はなく、音のファイルもないので事前のキャッシュも増えない |

ループが止まるのは紙が 0.25 秒静かになったあとなので、速さが 0 になる 0.05 秒より必ず遅い。最後の指示は必ず音量 0 になる。最初に戻るときは、その前の `empty` の 1.5 秒で 0 になっている。

## ファイル構成

| ファイル | 役割 | タスク |
| --- | --- | --- |
| `src/config.ts` | 音の定数を足す | 1 |
| `src/logic/sound.ts` | 速さ、回る音の時機、音量と周波数、雑音の値 | 1 |
| `src/audio/paperSound.ts` | Web Audio のノードと、作成、再開、停止 | 2 |
| `src/main.ts` | 組み立て | 3 |
| `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md` | 決定と、試作で決めた値を反映する | 4 |

---

### Task 1：音の値を決める計算

**Files：**
- Create: `src/logic/sound.ts`
- Modify: `src/config.ts`
- Test: `tests/logic/sound.test.ts`

**Interfaces：**
- Consumes: 既存の `rotationAt(remaining: number): number`、`ROLL_LENGTH`、`TIME_STEP`
- Produces:
  - `rubVolumeAt(speed: number): number`、`rubFrequencyAt(speed: number): number`。速さは m/s、周波数は Hz
  - `fillNoise(samples: Float32Array, random: () => number): void`
  - `class PullMonitor { get speed(): number; get turned(): boolean; advance(remaining: number, steps: number): void }`。`steps` は 1 以上。`turned` は、直前の `advance` で回る音を鳴らすべきかを表す

- [ ] **Step 1：失敗するテストを `tests/logic/sound.test.ts` に書く**

```ts
import { expect, test } from 'vitest'
import type { Paper } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'
import { fillNoise, PullMonitor, rubFrequencyAt, rubVolumeAt } from '../../src/logic/sound'

function pull(feed: number, steps: number, frames: number, from = 10) {
  const monitor = new PullMonitor()
  const turns: number[] = []
  let remaining = from
  for (let frame = 1; frame <= frames; frame++) {
    remaining = Math.max(0, from - feed * steps * frame)
    monitor.advance(remaining, steps)
    if (monitor.turned) turns.push(frame * steps)
  }
  return { monitor, turns, remaining }
}

test('こすれる音は、止まっていれば無音で、速いほど大きく高くなり、2.5 m/s で上限に達する', () => {
  expect(rubVolumeAt(0)).toBe(0)
  expect(rubFrequencyAt(0)).toBe(900)
  const speeds = [0, 0.05, 0.2, 0.5, 1, 2, 2.5]
  for (let i = 1; i < speeds.length; i++) {
    expect(rubVolumeAt(speeds[i])).toBeGreaterThan(rubVolumeAt(speeds[i - 1]))
    expect(rubFrequencyAt(speeds[i])).toBeGreaterThan(rubFrequencyAt(speeds[i - 1]))
  }
  for (const speed of [2.5, 3.96, 1000]) {
    expect(rubVolumeAt(speed)).toBeCloseTo(0.25, 10)
    expect(rubFrequencyAt(speed)).toBeCloseTo(3200, 10)
  }
})

test('雑音は、渡した乱数を -1 から 1 に広げて並べる', () => {
  const values = [0, 0.25, 0.5, 0.75]
  const samples = new Float32Array(4)
  fillNoise(samples, () => values.shift()!)
  expect([...samples]).toEqual([-1, -0.5, 0, 0.5])
})

test.each([1, 2, 5])('1 フレームの刻みが %d 回でも、同じ速さになる', (steps) => {
  expect(pull(1 / 120, steps, 6).monitor.speed).toBeCloseTo(1, 5)
})

test('指の位置が 1 フレームおきに届いても、速さは揺れない', () => {
  const monitor = new PullMonitor()
  for (let frame = 1; frame <= 30; frame++) {
    monitor.advance(10 - Math.ceil(frame / 2) / 60, 1)
    if (frame >= 6) expect(monitor.speed).toBeCloseTo(1, 5)
  }
})

test('紙が止まると、0.05 秒でちょうど 0 になる', () => {
  const { monitor, remaining } = pull(0.01, 2, 5)
  monitor.advance(remaining, 4)
  expect(monitor.speed).toBeGreaterThan(0)
  monitor.advance(remaining, 2)
  expect(monitor.speed).toBe(0)
})

test('4 分の 1 回転ごとに 1 回、出し切るまでに 169 回鳴り、細いロールほど間隔が短い', () => {
  const { turns } = pull(0.002, 1, 5000)
  expect(turns).toHaveLength(169)
  expect(turns[0]).toBe(44)
  expect(turns[1] - turns[0]).toBeGreaterThan(40)
  expect(turns.at(-1)! - turns.at(-2)!).toBeLessThan(18)
})

test.each([1, 2, 4, 5])('最大の速さで出し切っても、1 秒に 30 回までしか鳴らない。1 フレームに %d 刻み', (steps) => {
  const { turns } = pull(0.033, steps, Math.ceil(304 / steps))
  for (let i = 1; i < turns.length; i++) expect(turns[i] - turns[i - 1]).toBeGreaterThanOrEqual(4)
  expect(turns.length).toBeGreaterThan(50)
  expect(turns.length).toBeLessThanOrEqual(76)
})

test('上限で待たせた音は、紙が止まってからでも 1/30 秒以内に 1 回だけ鳴る', () => {
  const late = Array.from({ length: 20 }, (_, i) => {
    const { monitor, remaining } = pull(0.033, 1, i + 1, 1)
    return Array.from({ length: 20 }, () => {
      monitor.advance(remaining, 1)
      return monitor.turned
    })
  })
  expect(late.some((turned) => turned.includes(true))).toBe(true)
  for (const turned of late) {
    expect(turned.filter(Boolean).length).toBeLessThanOrEqual(1)
    expect(turned.slice(3)).not.toContain(true)
  }
})

test('出し切ったあとと新しいロールに戻るときは鳴らず、次のロールは最初と同じ時機に鳴る', () => {
  const paper: Paper = { settled: true, grab() {}, demand: () => 1, advance() {}, reset() {} }
  const session = new Session(paper)
  const monitor = new PullMonitor()
  const frames = (count: number) =>
    Array.from({ length: count }, () => {
      session.advance(2)
      monitor.advance(session.remaining, 2)
      return { speed: monitor.speed, turned: monitor.turned }
    })
  session.grab({ x: 0, y: 0.3, z: 0.055 })
  const first = frames(152)
  expect(session.state).toBe('empty')
  frames(2)
  const silent = frames(93)
  expect(session).toMatchObject({ state: 'ready', remaining: 10 })
  expect(silent.every(({ speed, turned }) => speed === 0 && !turned)).toBe(true)
  session.grab({ x: 0, y: 0.3, z: 0.055 })
  expect(frames(152)).toEqual(first)
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/logic/sound.test.ts`
Expected: `src/logic/sound` を読み込めずに FAIL

- [ ] **Step 3：`src/config.ts` の末尾に定数を足す**

```ts
export const SPEED_WINDOW = 0.05
export const RUB_FULL_SPEED = 2.5
export const RUB_VOLUME = 0.25
export const RUB_LOW_FREQUENCY = 900
export const RUB_HIGH_FREQUENCY = 3200
export const RUB_Q = 0.7
export const RUB_SMOOTHING = 0.03
export const NOISE_LENGTH = 2

export const TURN_INTERVAL = 1 / 30
export const TURN_VOLUME = 0.12
export const TURN_FREQUENCY = 220
export const TURN_ATTACK = 0.002
export const TURN_HOLD = 0.008
export const TURN_DECAY = 0.02
```

- [ ] **Step 4：`src/logic/sound.ts` を書く**

- 音量は `RUB_VOLUME * √t`、周波数は `RUB_LOW_FREQUENCY` から `RUB_HIGH_FREQUENCY` までを `t` で補間する。`t` は `min(speed / RUB_FULL_SPEED, 1)`
- `PullMonitor` は、直前 6 刻みに出た長さを、確保済みの `Float32Array` に循環させて持つ。1 フレームに出た長さは、そのフレームの刻みに等分して入れる。`speed` は合計を 0.05 秒で割った値とし、足し引きの誤差が残らないよう毎回合計し直す
- 残りの長さが増えるのは新しいロールに戻ったときなので、出た長さを 0 とする
- 回転角を 4 分の 1 回転で割って切り捨てた番号が増えたら、鳴らす予定を 1 つ立てる。1 フレームで何回またいでも 1 つとする
- 予定があり、前に鳴らしてから 4 刻み以上たっていれば、`turned` を `true` にして予定を消す。最初の 1 回は待たせない

- [ ] **Step 5：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 6：コミットする**

```bash
git add src/config.ts src/logic/sound.ts tests/logic/sound.test.ts
git commit -m "紙の速さから音量と高さを決め、ロールが 4 分の 1 回転する時機を求める" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 2：Web Audio で鳴らす

**Files：**
- Create: `src/audio/paperSound.ts`
- Test: `tests/audio/paperSound.test.ts`

**Interfaces：**
- Consumes: Task 1 の `rubVolumeAt`、`rubFrequencyAt`、`fillNoise` と定数
- Produces: `class PaperSound`
  - `constructor(createContext: () => AudioContext, random: () => number)`
  - `unlock(): void`。操作のたびに呼ぶ
  - `update(speed: number, turned: boolean): void`。物理計算が進んだフレームごとに呼ぶ
  - `suspend(): void`。画面が隠れたときに呼ぶ

- [ ] **Step 1：失敗するテストを `tests/audio/paperSound.test.ts` に書く**

偽の `AudioContext` では呼び出しだけを確かめ、音そのものは確かめない。`resume` と `suspend` は必ず失敗させ、処理されない失敗があれば Vitest が知らせるようにする。

```ts
import { expect, test } from 'vitest'
import { PaperSound } from '../../src/audio/paperSound'

class FakeParam {
  value = 0
  calls: unknown[][] = []
  setTargetAtTime(...args: number[]) { this.calls.push(['target', ...args]) }
  setValueAtTime(...args: number[]) { this.calls.push(['value', ...args]) }
  cancelScheduledValues(...args: number[]) { this.calls.push(['cancel', ...args]) }
}

class FakeContext extends EventTarget {
  state = 'suspended'
  currentTime = 0
  sampleRate = 100
  destination = {}
  resumes = 0
  suspends = 0
  gains: FakeParam[] = []
  filter = this.node({ frequency: new FakeParam(), Q: new FakeParam() })
  node<T extends object>(extra: T) { return { connect: (next: unknown) => next, start() {}, ...extra } }
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) } }
  createBufferSource() { return this.node({}) }
  createOscillator() { return this.node({ frequency: new FakeParam() }) }
  createBiquadFilter() { return this.filter }
  createGain() {
    const gain = new FakeParam()
    this.gains.push(gain)
    return this.node({ gain })
  }
  resume() { this.resumes++; return Promise.reject(new Error('操作ではない')) }
  suspend() { this.suspends++; return Promise.reject(new Error('閉じている')) }
  change(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

function setup() {
  const contexts: FakeContext[] = []
  const create = () => {
    contexts.push(new FakeContext())
    return contexts.at(-1) as unknown as AudioContext
  }
  return { sound: new PaperSound(create, () => 0.5), contexts }
}

function running() {
  const { sound, contexts } = setup()
  sound.unlock()
  const [context] = contexts
  context.change('running')
  const [rub, turn] = context.gains
  return { sound, context, rub, turn, frequency: context.filter.frequency }
}

test('最初の操作で 1 つだけ作り、鳴り始めるまで操作のたびに再開を試す', () => {
  const { sound, contexts } = setup()
  sound.update(1, true)
  sound.suspend()
  expect(contexts).toHaveLength(0)
  sound.unlock()
  sound.unlock()
  expect(contexts).toHaveLength(1)
  expect(contexts[0].resumes).toBe(2)
  contexts[0].change('running')
  sound.unlock()
  expect(contexts[0].resumes).toBe(2)
})

test('速さが変わったときだけ、音量と周波数をなめらかに変える', () => {
  const { sound, context, rub, frequency } = running()
  context.currentTime = 3
  sound.update(2.5, false)
  sound.update(2.5, false)
  sound.update(0, false)
  expect(rub.calls).toEqual([['target', 0.25, 3, 0.03], ['target', 0, 3, 0.03]])
  expect(frequency.calls).toEqual([['target', 3200, 3, 0.03], ['target', 900, 3, 0.03]])
})

test('回る音は、立ち上げてすぐ 0 に戻す', () => {
  const { sound, context, turn } = running()
  context.currentTime = 3
  sound.update(1, false)
  expect(turn.calls).toEqual([])
  sound.update(1, true)
  expect(turn.calls).toEqual([['target', 0.12, 3, 0.002], ['target', 0, 3.008, 0.02]])
})

test('画面を隠すと、音量を 0 にしてから止める', () => {
  const { sound, context, rub, turn } = running()
  sound.update(1, true)
  sound.suspend()
  for (const { calls } of [rub, turn]) expect(calls.slice(-2)).toEqual([['cancel', 0], ['value', 0, 0]])
  expect(context.suspends).toBe(1)
})

test.each(['suspended', 'interrupted'])('%s の間は変化をためず、次の操作で再開し、同じ速さでも音量を送り直す', (state) => {
  const { sound, context, rub, turn } = running()
  sound.update(1, false)
  context.change(state)
  expect(rub.calls.at(-1)).toEqual(['value', 0, 0])
  const before = [rub.calls.length, turn.calls.length]
  sound.update(2, true)
  expect([rub.calls.length, turn.calls.length]).toEqual(before)
  sound.unlock()
  expect(context.resumes).toBe(2)
  context.change('running')
  sound.update(1, false)
  expect(rub.calls).toHaveLength(before[0] + 1)
})

test('AudioContext を作れなくても、例外を出さずに音なしで動く', () => {
  const sound = new PaperSound(() => { throw new Error('使えない') }, () => 0.5)
  expect(() => {
    sound.unlock()
    sound.update(1, true)
    sound.suspend()
  }).not.toThrow()
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/audio/paperSound.test.ts`
Expected: `src/audio/paperSound` を読み込めずに FAIL

- [ ] **Step 3：`src/audio/paperSound.ts` を書く**

ノードのつなぎ方は次のとおり。どちらも作った時点で `start()` し、ゲインは 0 から始める。テストに合わせ、ゲインはこすれる音、回る音の順に作る。

| 音 | つなぎ方 | 設定 |
| --- | --- | --- |
| こすれる音 | 雑音、フィルター、ゲイン、出力 | 雑音は `NOISE_LENGTH` 秒のモノラルのバッファーを `loop` で繰り返す。フィルターは `bandpass`、`Q` は `RUB_Q`、周波数は `RUB_LOW_FREQUENCY` から始める |
| 回る音 | 発振器、ゲイン、出力 | `triangle`、`TURN_FREQUENCY` |

- `unlock`：まだなければ `AudioContext` とノードを作る。作成中の例外は受け止め、次の操作でまた試す。`running` でなければ `resume()` を呼び、失敗は無視する
- `update`：`running` でなければ何もしない。速さが前回と違うときだけ、こすれる音の音量と周波数を `RUB_SMOOTHING` で動かす。`turned` なら、回る音の音量を `TURN_VOLUME` へ `TURN_ATTACK` で上げ、`TURN_HOLD` 秒後から 0 へ `TURN_DECAY` で下げる。どちらも `setTargetAtTime` を使う
- 音量を 0 にする処理：2 つの音量で `cancelScheduledValues` と `setValueAtTime(0, …)` を今の時刻で呼び、前回の速さを 0 に戻す。再開後の最初の `update` で、必ず音量を送り直すため
- `suspend`：音量を 0 にしてから `suspend()` を呼び、失敗は無視する
- `statechange`：`running` 以外になったら音量を 0 にする。`interrupted` もここで扱う

- [ ] **Step 4：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし。処理されない例外の報告がない

- [ ] **Step 5：コミットする**

```bash
git add src/audio tests/audio
git commit -m "紙がこすれる音とロールが回る音を Web Audio で合成する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 3：組み立て

**Files：**
- Modify: `src/main.ts`

**Interfaces：**
- Consumes: Task 1 の `PullMonitor`、Task 2 の `PaperSound`
- Produces: 音の出るアプリ

- [ ] **Step 1：`src/main.ts` に組み込む**

`loop` より前に置く。

```ts
const monitor = new PullMonitor()
const sound = new PaperSound(() => new AudioContext(), Math.random)
```

`loop` のコールバックで、`draw()` の行と `if (session.idle) meter.pause()` の間に置く。描画と同じく、0 刻みのフレームでは何もしない。

```ts
if (steps > 0) {
  monitor.advance(session.remaining, steps)
  sound.update(monitor.speed, monitor.turned)
}
```

`suppressBrowserGestures(document)` のあとに置く。

```ts
// 紙に触れなかった指でも音を出せるようにする
for (const type of ['pointerdown', 'pointerup']) window.addEventListener(type, () => sound.unlock())
```

`visibilitychange` で隠れたときは、`loop.sleep()` に続けて `sound.suspend()` を呼ぶ。戻ったときは何も足さず、次の操作に任せる。

- [ ] **Step 2：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 3：ブラウザで確かめる**

`npm run dev` で開き、DevTools でスマホの画面を模す。紙に触れる前に Console で次を実行し、状態と 2 つの音量を表示させる。

```js
const gains = []
const createGain = BaseAudioContext.prototype.createGain
BaseAudioContext.prototype.createGain = function () { const gain = createGain.call(this); gains.push(gain); return gain }
setInterval(() => console.log(gains[0]?.context.state, ...gains.map((gain) => gain.gain.value.toFixed(3))), 200)
```

Expected:
- 触れる前は `undefined`、1 回目に離したあとは `running`
- 速くなぞるほど 1 つ目の数値が大きくなり、0.25 を超えない。指を止めると、つかんだままでも 0.000 になる
- 勢いで出ている間は 0 より大きく、紙が止まると 0.000 になる。出し切ったあとと最初に戻るときも 0.000
- 別のタブに移って戻ると `suspended` で、次に触れて離すと `running` になる
- エラーは出ない。最初に触れたときの `The AudioContext was not allowed to start` の警告は出てよい

ページを読み込み直し、触れる前に Console で `delete window.AudioContext` を実行する。
Expected: エラーなしで紙を引ける

- [ ] **Step 4：コミットする**

```bash
git add src/main.ts
git commit -m "紙を引く速さとロールの回転に合わせて音を鳴らす" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 4：設計文書を合わせる

**Files：**
- Modify: `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`

**Interfaces：**
- Consumes: 「設計の判断」と「確かめた結果」、Task 1〜3 で決まった値
- Produces: 実装と食い違わない設計文書

- [ ] **Step 1：次の箇所を直す**

| 章 | 直す内容 |
| --- | --- |
| 5.1 の表 | `logic/sound` を足す。役割は「紙の速さ、回る音の時機、音量と周波数、雑音の値」、依存先は `logic` 内。`audio` の依存先を「Web Audio、`logic` の計算」にする |
| 5.1 の処理の順序 | 4 を「`logic/sound` が、残りの長さの変化から速さと回る音の時機を求め、`audio` が反映する」にする |
| 5.6「ユーザーの決定」 | 2026-12-26 の日付で 2 つ足す。アプリの中に音を消すボタンを置かず、音量は端末の音量ボタンと消音スイッチに任せること。音はこすれる音と回る音の 2 つだけとし、出し切ったときや新しいロールに戻るときの音は入れないこと |
| 5.6「設計者の判断」 | `audio` が受け取るのは、速さと、回る音を鳴らすかどうかの 2 つとする |
| 5.6 のこすれる音 | 速さは直前 0.05 秒に出た長さから求める。音量は速さの平方根、周波数は速さに比例し、2.5 m/s で上限の 0.25 と 3,200 Hz になる。止まっているときの周波数は 900 Hz |
| 5.6 の回る音 | 220 Hz の三角波、音量 0.12。1 秒に 30 回までとし、上限で鳴らせなかった分は 1 回だけ待たせる |
| 5.6「iOS の制約への対応」 | `resume()` は画面のどこに触れても呼ぶ。`running` 以外になったら音量を 0 にし、`interrupted` も次の操作で再開する。`webkitAudioContext` は使わない。Android の Chrome のタブでも、最初のなぞりは離すまで鳴らない。`AudioContext` を作れなければ音なしで動かす |
| 5.10 | `logic` に `sound.ts`、`tests` に `audio/` を足す |
| 7 章「Vitest で確かめること」 | 「音」を足す。止まれば音量が 0、速いほど大きく高くなり上限で止まる、4 分の 1 回転ごとに鳴り 1 秒に 30 回を超えない、最初に戻るときに鳴らない |

- [ ] **Step 2：古い記述が残っていないことを確かめる**

Run: `grep -n "速さと回転角" docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`
Expected: 0 件

- [ ] **Step 3：コミットする**

```bash
git add docs
git commit -m "設計書に、音の種類と音量の扱いの決定と、試作で決めた値を反映する" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 5：公開と実機での確認

**Files：** なし。問題が見つかったときだけ該当するファイルを直す

**Interfaces：**
- Consumes: Task 1〜4 のコミットと、既存の `deploy.yml`
- Produces: 更新された `https://tonionagauzzi.github.io/PullTheToiletPaper/` と、段階 4 の完了の判定

- [ ] **Step 1：ワークフローと同じ手順を手元で通す**

```bash
npm ci && npm run typecheck && npm test && npm run build
git status --short
git log --oneline origin/main..main
```

Expected: すべて成功し、未コミットの変更がなく、Task 1〜4 のコミットが並ぶ。計画のコミットが未反映なら、それも並ぶ

- [ ] **Step 2：ユーザーの了承を得てから、push する**

Step 1 のコミットの一覧を見せ、push すると公開サイトに配置されることを伝えて了承を得る。以前の push の了承は使い回さない。

```bash
git push origin main
gh run list -R tonionagauzzi/PullTheToiletPaper --workflow deploy.yml --limit 1
gh run watch <実行の ID> -R tonionagauzzi/PullTheToiletPaper --exit-status
```

Expected: `build` と `deploy` の両方が成功する

- [ ] **Step 3：ユーザーが Android で確かめる**

このステップと次のステップはユーザーが手持ちの端末で実施する。実装者は手順を渡して結果を聞き、結果を推測で埋めない。

準備：
- 新しい版はまだ自動では反映されない。このサイトのタブとホーム画面のアプリをすべて閉じ、開き直して 10 秒ほど待ち、もう一度すべて閉じて開き直す
- 音量を中ほどにする

手順は、ホーム画面の「ペーパー」と Chrome のタブのそれぞれで試す。

1. 開いてすぐ、紙をゆっくり下へなぞって離す。どこから音が出たかを覚えておく
2. ゆっくり、速く、もう一度なぞる
3. なぞったまま指を止める。次に、指を上へ戻す
4. 速くなぞって離し、紙が止まるまで聞く
5. 速いなぞりを続けて 10 m を出し切り、最初に戻るまで聞く
6. 勢いで出ている途中で別のアプリに移り、数秒後に戻って、もう一度なぞる
7. 引いている途中に電話かアラームを鳴らし、止めてからなぞる
8. 別のアプリで音楽を流したまま開き、なぞる

期待する結果：
- ホーム画面のアプリでは、最初のなぞりから鳴る見込み。タブでは、最初のなぞりは指を離すまで鳴らない。どちらも、2 回目からは触れてすぐ鳴る
- 速いほど、こすれる音が大きく高くなり、回る音の間隔が短くなる。音が割れたり、細かく途切れたり、ぷつぷつ鳴ったりしない
- 指を止めたときと上へ戻したときは、すぐに静かになる
- 離したあとは、紙の速さに合わせて小さくなり、紙と一緒に止まる
- 出し切ったあとと最初に戻るときは鳴らない
- 裏に回ると音が止まる。戻ったあとや中断のあとは、次になぞると音が戻る。遅くともその次のなぞりで戻る
- 音楽が止まらない
- 紙の動きが、音のない版と同じくなめらかに見える

- [ ] **Step 4：ユーザーが iOS で確かめる**

準備と手順は Android と同じ。ホーム画面の「ペーパー」と Safari のタブのそれぞれで、消音スイッチを切って試す。加えて次を試す。

1. 開き直し、軽く触れて離す操作をせずに、なぞりだけを 3 回続ける。何回目から鳴ったかを覚えておく
2. 鳴らなければ、背景に軽く触れて離してから、もう一度なぞる
3. 引いたあとに画面を消し、10 秒後に点けてなぞる
4. 消音スイッチを入れてなぞり、切ってもう一度なぞる

期待する結果：
- 1 回目は離すまで鳴らないことがある。2 回目のなぞりからは鳴る
- 画面を消して戻ったあと、次の操作で音が戻る
- 消音スイッチを入れると鳴らず、切ると鳴る。入れている間に鳴らないのは許容する
- ほかは Android の期待する結果と同じ

- [ ] **Step 5：iOS で音が出ないか、戻らないときに直す**

当てはまるものだけを、上から順に 1 つずつ試す。直すたびに `npm test` と `npm run typecheck` を通し、ユーザーの了承を得て push し、同じ端末で確かめる。

| 起きたこと | 直し方 |
| --- | --- |
| なぞりだけでは鳴らず、軽く触れると鳴る | `main.ts` で `unlock` を呼ぶ種類に `touchend` を足す。それでも鳴らなければ、最初に軽く触れる必要があることを許容するか、ユーザーに確認する |
| 画面を閉じて戻ると鳴らない | `unlock` で、`resume()` の前に `suspend()` を呼ぶ。だめなら、隠れたときに `close()` して手放し、次の操作で作り直す |
| 作り直しても鳴らない | iOS の不具合の可能性が高い。iOS の版を書き留め、許容するかをユーザーに確認する |

- [ ] **Step 6：音の好みを調整する**

| 気になる点 | 変える定数 |
| --- | --- |
| こすれる音が大きい、小さい | `RUB_VOLUME`。0.05 ずつ |
| 回る音が大きい、小さい | `TURN_VOLUME`。0.04 ずつ |
| こすれる音が鋭い、こもる | `RUB_HIGH_FREQUENCY` を 500 ずつ、`RUB_LOW_FREQUENCY` を 200 ずつ |
| 回る音が高い、聞こえにくい | `TURN_FREQUENCY`。下げるとスマホでは聞こえにくくなる |
| 回る音が短い、長い | `TURN_DECAY`。0.01 ずつ |
| 速く引いたときに回る音がうるさい | `TURN_INTERVAL` を `1 / 20` にする |

2 つの音量の合計は 0.8 以下に収め、音が割れないようにする。値を変えたら `sound.test.ts` と `paperSound.test.ts` の期待値と、設計文書 5.6 の値も直す。テストと型の検査を通し、ユーザーの了承を得てから push する。合成した音では物足りないという結果なら、録音素材に替えるかをユーザーに確認する。

- [ ] **Step 7：完了を判定する**

Android と iOS の期待する結果がすべてそろったら、段階 4 を完了とし、段階 5 の計画に進んでよいかをユーザーに聞く。

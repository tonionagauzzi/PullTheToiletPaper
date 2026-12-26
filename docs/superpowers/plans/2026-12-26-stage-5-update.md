# Pull The Toilet Paper 段階 5「更新の反映」実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** 公開した新しい版が、開いたままのアプリにも届き、遊んでいる途中では決して再読み込みされない状態にする。

**Architecture：** 反映してよい時機かどうかは `logic/update` の `UpdateGate` が決める。`pwa/update` の `Updates` は、Service Worker の通知を `UpdateGate` に伝え、返ってきた指示どおりに切り替えか再読み込みをするだけにする。`main` は、毎フレームの終わりと、画面に戻ったときに `Updates` を呼ぶ。

**Tech Stack：** TypeScript 7、Vite 8、Vitest 5、vite-plugin-pwa 2.0.0、workbox-window 7.4.1。依存パッケージは足さない

**Spec：** `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`。中心は 5.8「更新の反映」、ほかに 2 章「避けたい結果」、5.1、5.2、5.10、6、7、9 章

> **実装後の変更：** コミット b4f90db で、新しい版の見つけ方を、ライブラリーの `onNeedRefresh` から、ブラウザの `updatefound` を直接受け取る形に変えた。以下の「確かめた結果」と Task 1〜3 は、変更前の記録として残す。今の動きは設計文書の 5.8 に示す。Task 4 は今のコードに合わせてある。

## 完了の定義

- 紙に触れていない新しいロールの画面では、新しい版が見つかると、操作なしで 1 回だけ再読み込みされて新しい版になる
- 紙を引き出したあとは、つかんだまま、勢いで出ている間、途中で止めたままのどれでも、何分たっても再読み込みされない
- 出し切って新しいロールに替わった時点で、新しい版になる
- オフラインで開いても、画面に戻っても、エラーが出ず遊べる
- 再読み込みを繰り返さない

## Global Constraints

- 画面には何も足さない。確認の画面、ボタン、文字のどれも入れない
- 入れないもの：負荷を下げる変更、感触や見た目や音の定数の調整、既知の限界の修正
- `logic` は Service Worker、DOM、現在時刻、`Math.random` を使わない。依存の向きは `main` から各モジュール、各モジュールから `logic` への一方向にする
- 毎フレームの処理では、配列もオブジェクトも作らない
- 定数は `src/config.ts` に集める。この段階で足す定数はない。テストの期待値は数値で書く
- コードのコメントは「なぜ」だけを書く。ビルドファイルとワークフローにはコメントを入れない
- 依存パッケージは足さず、版も変えない。`vite.config.ts` の `registerType` は `prompt` のままにする
- テストは `npm test`、型の検査は `npm run typecheck` で動かす
- コミットは main に直接する。メッセージは日本語の 1 文とし、空行を挟んで、実装したセッションに指定された `Co-Authored-By` の行を付ける。以下のコマンドの `<モデル名>` はその値に置き換える
- push は公開サイトへの配置を伴うので、Task 4 で了承を得るまでしない

## Review Focus

設計文書に明記がなく、使う人が困りやすい条件を、起きやすい順に並べる。

1. 切り替えを頼んでから新しい版が有効になるまでの約 1 秒に、紙をつかんだ場合：そのロールは最後まで引ける。Task 2 の「新しい版が有効になるのを待つ間につかまれたら」のテスト
2. ホーム画面に追加して初めて開き、そのまま閉じずに使い続けた場合：その画面にも新しい版が届く。Task 2 の「初回の起動で Service Worker の管理下にない画面も」のテスト
3. タブとホーム画面のアプリを同時に開き、片方だけ遊んでいる途中の場合：もう片方が新しい版に替わっても、引き出した長さは残る。Task 2 の「ほかの画面が切り替えたときは」のテストと Task 4 の実機の確認
4. オフラインで画面に戻った場合：処理されない失敗を残さず、次に戻ったときにまた確認する。Task 2 の「画面に戻るたびに更新を確認し」のテスト
5. 紙が止まって描画のループが眠っている間に、新しい版が見つかった場合：触れるのを待たずに反映する。Task 2 の「描画が止まっていても」のテスト

2 章の「遊んでいる途中でアプリの更新が入り、引き出した長さが 0 に戻る」を防ぐテストは、1 と 3 に、Task 2 の「何分たっても引き出した長さが残る」と、Task 1 の `UpdateGate` と `fresh` のテストを加えたものになる。

## 確かめた結果

2026-12-26 に、リポジトリの外の作業用コピーで、この計画のテストとコードをすべて動かした。289 件のテストと型の検査、ビルドが通っている。

### 入っているライブラリーの動き

`node_modules` の `vite-plugin-pwa/dist/client/build/register.js` と `workbox-window/Workbox.js` を読んで確かめた。

| 確かめたこと | 設計への反映 |
| --- | --- |
| `registerSW()` が返す関数は、待機中の Service Worker に `SKIP_WAITING` を送るだけ。引数の `reloadPage` は、型の説明にも「not used anymore」とある | 再読み込みはアプリが自分でする |
| 新しい版を知らせたあとで制御が移ると、`onNeedReload` がなければ `window.location.reload()` を呼ぶ | 何もしない `onNeedReload` を必ず渡す |
| `onNeedRefresh` は、同じ版で 2 回呼ばれることがある。登録から 60 秒以上たって見つかると、`installed` と `waiting` の両方で呼ぶ | 何回呼ばれても、切り替えも再読み込みも 1 回にする |
| `onNeedReload` は、`onNeedRefresh` より先に制御が移ると呼ばれない。`waiting` は 0.2 秒待ってから知らせるので、ほかの画面がその間に切り替えると起こりうる | `controllerchange` を直接受け取る |
| 生成された `sw.js` は `SKIP_WAITING` を受け取ると `skipWaiting()` を呼び、`clientsClaim` は使わない | 初めて開いた画面には制御が移らず、`controllerchange` も届かない。待機中の Service Worker の状態を見る |

### ヘッドレスの Chrome

Chrome 159 で、390 × 844 の画面にタッチの操作を模した。`/PullTheToiletPaper/` で配信する本番用のビルドを、版 1、2、3 の順に差し替えた。版の番号と `session` を読めるように、確認用のビルドだけ `main.ts` に 1 行足した。画面を隠す操作は、別のタブを前に出して `document.hidden` が実際に変わることを確かめた。

| 条件 | 結果 |
| --- | --- |
| 手つかずのまま、画面に戻る | 約 0.6 秒後に切り替わり、約 1.6 秒後に 1 回だけ再読み込みされて版 2 になった |
| 手つかずのまま、開き直しただけ | 読み込みの約 3 秒後に 1 回だけ再読み込みされて版 2 になった |
| 初めて開いた画面で、画面に戻る | 1 回だけ再読み込みされて版 2 になった |
| 0.3575 m 引いてつかんだまま、画面に戻って 3 秒 | 再読み込みなし。長さは 0.3575 m のまま。新しい版は待機中 |
| 離して勢いで出ている間と、止まってから 20 秒、もう一度画面に戻る | 再読み込みなし。長さは 0.7643 m のまま |
| 出し切る | 新しいロールに替わった直後に 1 回だけ再読み込みされて版 3 になった |
| 途中で版 2、続けて版 3 を公開してから出し切る | 1 回だけ再読み込みされて版 3 になった |
| 切り替えの途中でつかんで 0.3575 m 引く | 再読み込みなし。出し切ったあとに 1 回だけ再読み込みされた |
| タブ A は手つかず、B は 0.4072 m 引いた状態 | A だけが版 2 になり、B は続きを引けた。B は出し切ったあとに版 2 になった |
| 画面を隠している間に見つかる | 隠れたまま再読み込みされ、戻ると新しいロールが描かれた |
| サーバーを止めて画面に戻る、読み込み直す | エラーなし。キャッシュから起動し、紙を引けた |
| 反映後に画面に戻る、読み込み直す | 余分な再読み込みは 0 回 |

- 例外とエラーは 0 件。警告は段階 4 と同じ `The AudioContext was not allowed to start` だけで、最初に触れたときに 3 件出る
- `onNeedReload` でそのまま再読み込みする作りに変えると、タブ B の 0.4072 m が 0 に戻った。Review Focus の 3 は実際に起きる

### 再読み込みにかかる時間

- 切り替わりの通知から新しい版が有効になるまで、手つかずの画面では毎回約 1 秒かかった。出し切った直後は 0.02 秒のことも 1 秒のこともあった。理由は調べていない
- 通知の時点で再読み込みを呼ぶと、この間は古い画面が動き続け、引いた紙が約 1 秒後に消える。有効になってから呼ぶと、古い画面が動いているのは 5〜18 ms だった
- 古い画面が消えてから最初の描画までは 33〜46 ms、CPU を 6 倍遅くしても約 120 ms だった
- 録画では、ロールのない画面は写らないか、約 0.03 秒だけ写った。CPU を 6 倍遅くすると約 0.1 秒だった
- 空の画面の色は壁と同じ `#DFF1F7` なので、ロールとホルダーが一瞬消えるだけに見える。和らげる処理は足さない

### 音

再読み込みの直前、2 つの音量はどちらも 0.00000 だった。手つかずのロールでは紙が動いておらず、出し切ったあとも 1.5 秒の間に 0 になっているため、音が途切れたり残ったりしない。

再読み込みのあとは `AudioContext` がまだないので、初めて開いたときと同じになる。ブラウザのタブでは、次の最初のなぞりは指を離すまで音が出ない。Android のホーム画面のアプリでは、触れてすぐ鳴る見込み。

### 確かめていないこと

- iOS の Safari とホーム画面のアプリのすべて。画面に戻ったときの更新の確認、切り替わりの通知、凍結から戻ったあとの動き、再読み込みで見える空白の長さ
  - iOS 15 までは、ホーム画面のアプリで新しい版が有効にならない不具合があった。修正は iOS 16.0 に入った。出典は [WebKit 199110](https://bugs.webkit.org/show_bug.cgi?id=199110)
  - iOS 13 では、裏に回したホーム画面のアプリが固まる報告があった。今は解決済みの扱い。出典は [WebKit 211018](https://bugs.webkit.org/show_bug.cgi?id=211018)
- Android の実機と、ホーム画面に追加したアプリでの動き
- 新しい版が有効になってから古い画面が消えるまでの数ミリ秒につかんだ場合。その 1 回のなぞりは失われる。引き出した長さはほぼ 0 なので許容する

## 設計の判断

| 判断 | 理由 |
| --- | --- |
| 反映してよいのは `Session.fresh` のときだけとする。状態が `ready` で、残りが `ROLL_LENGTH` と等しいこと | つかんでいる間は `dragging` なので、紙に触れている指も同時に除ける。背景に触れているだけなら、失うものがない |
| 紙の揺れが収まるのは待たない | 何も引き出していなければ、揺れの途中でも失うものがない |
| 判断は毎フレームの終わりと、Service Worker の通知が届いたときの両方でする | 手つかずのときはループが眠っているので、フレームだけでは反映されない。遊んでいる間はループが動いているので、タイマーはいらない |
| 切り替えも再読み込みも、別々に `fresh` を確かめる | 切り替えを頼んでから有効になるまでに、紙をつかめる |
| 再読み込みは、新しい版が `activated` になってからにする | それより前に呼ぶと、約 1 秒の間に引いた紙が失われる |
| 遊んでいる間は、再読み込みだけでなく切り替えも頼まない | 5.8 の決定どおり。今の画面と Service Worker の版がそろったままになる |
| 再読み込みは 1 つの画面で 1 回までとし、切り替わりの通知がなければしない | 切り替えに失敗しても、読み込みを繰り返さない |
| 開いたときの確認は、ブラウザに任せる | ページを開くとブラウザが `sw.js` を確認する。Chrome で確かめた |
| 画面に戻ったときは `registration.update()` を呼び、失敗は無視する | 凍結から戻るアプリでは、ページが開き直されない。失敗するのは主にオフラインのときで、次に戻れば試し直せる |
| 開いている間の定期的な確認はしない | 数分だけ開くアプリなので、開いたときと戻ったときで足りる。タイマーは、止めた描画のループの代わりに電池を使う |
| 隠れている間も、手つかずなら反映する | 失うものがなく、見えない間に済む |

## ファイル構成

| ファイル | 役割 | タスク |
| --- | --- | --- |
| `src/logic/session.ts` | 手つかずかどうかを返す `fresh` を足す | 1 |
| `src/logic/update.ts` | 切り替えと再読み込みの時機の判断 | 1 |
| `src/pwa/update.ts` | Service Worker の登録、通知の受け取り、更新の確認 | 2 |
| `src/main.ts` | 組み立て | 2 |
| `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md` | 決定と結果を反映する | 3 |

---

### Task 1：反映してよい時機の判断

**Files：**
- Create: `src/logic/update.ts`
- Modify: `src/logic/session.ts`
- Test: `tests/logic/update.test.ts`、`tests/logic/session.test.ts`

**Interfaces：**
- Consumes: 既存の `ROLL_LENGTH`
- Produces:
  - `Session` の `get fresh(): boolean`
  - `type UpdateStep = 'none' | 'activate' | 'reload'`
  - `class UpdateGate { find(): void; takeOver(): void; next(fresh: boolean): UpdateStep }`。`find` は新しい版が見つかったこと、`takeOver` は新しい版が有効になったことを伝える

- [ ] **Step 1：失敗するテストを書く**

`tests/logic/session.test.ts` の末尾に足す。

```ts
test('手つかずなのは、触れていないときと、新しいロールに替わったあとだけ', () => {
  const { paper, session } = start(0)
  expect(session.fresh).toBe(false)
  session.release(false)
  expect(session.fresh).toBe(true)
  session.grab(point)
  paper.wants = 1
  session.advance(10)
  session.release(false)
  expect(session).toMatchObject({ state: 'coasting', fresh: false })
  session.advance(180)
  expect(session).toMatchObject({ state: 'ready', fresh: false })
  session.grab(point)
  session.advance(304)
  expect(session).toMatchObject({ state: 'empty', fresh: false })
  session.advance(180)
  expect(session.fresh).toBe(true)
})
```

`tests/logic/update.test.ts` を作る。

```ts
import { expect, test } from 'vitest'
import { UpdateGate } from '../../src/logic/update'

test('新しい版がなければ、何もしない', () => {
  const gate = new UpdateGate()
  expect(gate.next(true)).toBe('none')
})

test('手つかずのロールなら、切り替えを 1 回だけ頼み、切り替わったら 1 回だけ再読み込みする', () => {
  const gate = new UpdateGate()
  gate.find()
  expect([gate.next(true), gate.next(true)]).toEqual(['activate', 'none'])
  gate.find()
  expect(gate.next(true)).toBe('none')
  gate.takeOver()
  expect([gate.next(true), gate.next(true)]).toEqual(['reload', 'none'])
  gate.takeOver()
  expect(gate.next(true)).toBe('none')
})

test('遊んでいる間は切り替えも頼まず、手つかずに戻ったら頼む', () => {
  const gate = new UpdateGate()
  gate.find()
  expect(gate.next(false)).toBe('none')
  expect(gate.next(true)).toBe('activate')
})

test('切り替えを頼んだあとにつかまれたら、次に手つかずに戻るまで再読み込みしない', () => {
  const gate = new UpdateGate()
  gate.find()
  gate.next(true)
  gate.takeOver()
  expect(gate.next(false)).toBe('none')
  expect(gate.next(true)).toBe('reload')
})

test('ほかの画面が先に切り替えたときも、手つかずに戻るまで再読み込みしない', () => {
  const gate = new UpdateGate()
  gate.takeOver()
  expect(gate.next(false)).toBe('none')
  expect(gate.next(true)).toBe('reload')
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/logic/session.test.ts tests/logic/update.test.ts`
Expected: `fresh` が `undefined` になり、`src/logic/update` を読み込めずに FAIL

- [ ] **Step 3：`Session` に `fresh` を足す**

`idle` の次に置く。状態が `ready` で、`remainingLength` が `ROLL_LENGTH` と等しいときに `true` を返す。

- [ ] **Step 4：`src/logic/update.ts` を書く**

`next` は次の順に決める。返す文字列のほかには何も作らない。

1. `fresh` でないか、すでに `reload` を返していれば `none`
2. `takeOver` が呼ばれていれば `reload`
3. `find` が呼ばれていて、まだ `activate` を返していなければ `activate`
4. ほかは `none`

- [ ] **Step 5：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし

- [ ] **Step 6：コミットする**

```bash
git add src/logic tests/logic
git commit -m "紙に手を付けていないときだけ、新しい版への切り替えと再読み込みを許す" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 2：Service Worker とつなぐ

**Files：**
- Modify: `src/pwa/update.ts`、`src/main.ts`
- Test: `tests/pwa/update.test.ts`

**Interfaces：**
- Consumes: Task 1 の `UpdateGate` と `Session.fresh`、`virtual:pwa-register` の `registerSW`
- Produces:
  - `interface UpdatePorts { register: typeof registerSW; workers: ServiceWorkerContainer | undefined; reload(): void }`
  - `class Updates { constructor(ports: UpdatePorts, isFresh: () => boolean); apply(): void; check(): void }`。作った時点で Service Worker を登録する。`apply` は毎フレームの終わり、`check` は画面に戻ったときに呼ぶ
  - `registerServiceWorker` はなくす

- [ ] **Step 1：失敗するテストを `tests/pwa/update.test.ts` に書く**

`Session` は本物を使い、Service Worker と再読み込みだけを偽物にする。

```ts
import type { RegisterSWOptions } from 'virtual:pwa-register'
import { expect, test, vi } from 'vitest'
import type { Paper } from '../../src/logic/paper'
import { Session } from '../../src/logic/session'
import { Updates } from '../../src/pwa/update'

const point = { x: 0, y: 0.3, z: 0.055 }

class FakeWorker extends EventTarget {
  state = 'installed'
  change(state: string) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

function setup({ controlled = true } = {}) {
  let options: RegisterSWOptions = {}
  const waiting = new FakeWorker()
  const workers = Object.assign(new EventTarget(), { controller: controlled ? new FakeWorker() : null })
  const activate = vi.fn(async () => {})
  const reload = vi.fn()
  const paper: Paper & { wants: number } = {
    settled: true,
    wants: 0,
    grab() {},
    demand: () => paper.wants,
    advance() {},
    reset() {},
  }
  const session = new Session(paper)
  const updates = new Updates(
    {
      register: (given = {}) => {
        options = given
        return activate
      },
      workers: workers as unknown as ServiceWorkerContainer,
      reload,
    },
    () => session.fresh,
  )
  const frames = (count: number) => {
    for (let frame = 0; frame < count; frame++) {
      session.advance(2)
      updates.apply()
    }
  }
  const startTakeOver = (state = 'activating') => {
    waiting.change(state)
    workers.controller = waiting
    workers.dispatchEvent(new Event('controllerchange'))
    options.onNeedReload!()
  }
  const takeOver = () => {
    startTakeOver()
    waiting.change('activated')
  }
  return { options, waiting, activate, reload, paper, session, updates, frames, startTakeOver, takeOver }
}

test('描画が止まっていても、新しい版が見つかった時点で切り替え、切り替わった時点で 1 回だけ再読み込みする', () => {
  const { options, activate, reload, takeOver } = setup()
  options.onNeedRefresh!()
  options.onNeedRefresh!()
  expect(activate).toHaveBeenCalledTimes(1)
  expect(reload).not.toHaveBeenCalled()
  takeOver()
  takeOver()
  expect(reload).toHaveBeenCalledTimes(1)
})

test('引いている間、勢いで出ている間、途中で止まっている間は、何分たっても引き出した長さが残る', () => {
  const { options, activate, reload, paper, session, frames, takeOver } = setup()
  session.grab(point)
  options.onNeedRefresh!()
  frames(10)
  paper.wants = 1 / 120
  frames(60)
  expect(session.state).toBe('dragging')
  session.release(false)
  frames(1)
  expect(session.state).toBe('coasting')
  frames(36_000)
  expect(session.state).toBe('ready')
  expect(session.pulled).toBeGreaterThan(1)
  expect(activate).not.toHaveBeenCalled()
  takeOver()
  frames(36_000)
  expect(session.pulled).toBeGreaterThan(1)
  expect(reload).not.toHaveBeenCalled()
})

test('出し切ったあとは芯の間も待ち、新しいロールに替わったフレームで切り替える', () => {
  const { options, activate, reload, paper, session, frames, takeOver } = setup()
  session.grab(point)
  paper.wants = 1
  options.onNeedRefresh!()
  frames(152)
  expect(session.state).toBe('empty')
  frames(89)
  expect(activate).not.toHaveBeenCalled()
  frames(1)
  expect(session.fresh).toBe(true)
  expect(activate).toHaveBeenCalledTimes(1)
  takeOver()
  frames(100)
  expect(reload).toHaveBeenCalledTimes(1)
})

test('新しい版が有効になるのを待つ間につかまれたら、そのロールを使い切るまで再読み込みしない', () => {
  const { options, waiting, reload, paper, session, frames, startTakeOver } = setup()
  options.onNeedRefresh!()
  startTakeOver()
  expect(reload).not.toHaveBeenCalled()
  session.grab(point)
  waiting.change('activated')
  paper.wants = 1
  frames(241)
  expect(reload).not.toHaveBeenCalled()
  frames(1)
  expect(reload).toHaveBeenCalledTimes(1)
})

test('ほかの画面が切り替えたときは、すでに有効でも、手つかずに戻るまで再読み込みしない', () => {
  const { reload, paper, session, frames, startTakeOver } = setup()
  session.grab(point)
  paper.wants = 1
  startTakeOver('activated')
  frames(241)
  expect(reload).not.toHaveBeenCalled()
  frames(1)
  expect(reload).toHaveBeenCalledTimes(1)
})

test('初回の起動で Service Worker の管理下にない画面も、新しい版が有効になったら再読み込みする', () => {
  const { options, waiting, reload } = setup({ controlled: false })
  options.onRegisteredSW!('sw.js', { waiting } as unknown as ServiceWorkerRegistration)
  options.onNeedRefresh!()
  expect(reload).not.toHaveBeenCalled()
  waiting.change('activated')
  expect(reload).toHaveBeenCalledTimes(1)
})

test('画面に戻るたびに更新を確認し、オフラインで失敗しても例外を出さない', () => {
  const { options, updates } = setup()
  updates.check()
  let checks = 0
  // vi.fn で包むと、処理されない失敗を Vitest が知らせない
  const update = () => {
    checks++
    return Promise.reject(new TypeError('オフライン'))
  }
  options.onRegisteredSW!('sw.js', { update } as unknown as ServiceWorkerRegistration)
  updates.check()
  updates.check()
  expect(checks).toBe(2)
})

test('Service Worker を使えない環境でも、例外を出さない', () => {
  const register = () => async () => {}
  const updates = new Updates({ register, workers: undefined, reload() {} }, () => true)
  expect(() => {
    updates.check()
    updates.apply()
  }).not.toThrow()
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/pwa/update.test.ts`
Expected: `Updates` がなく FAIL

- [ ] **Step 3：`src/pwa/update.ts` を書き換える**

`registerSW` は型だけを取り込み、本体は `main` から受け取る。

- `apply`：`UpdateGate.next(isFresh())` が `activate` なら `register` が返した関数を、`reload` なら `ports.reload` を呼ぶ
- `check`：覚えた `registration` の `update()` を呼び、失敗は無視する。登録が済んでいなければ何もしない
- 有効になるのを待つ処理：受け取った Service Worker の `state` が `activated` なら `takeOver` と `apply` を呼ぶ。まだなら `statechange` のたびに確かめる

`register` に渡す値と、直接受け取る通知は次のとおり。

| 通知 | 処理 |
| --- | --- |
| `onNeedRefresh` | `find` と `apply` を呼ぶ。`workers.controller` がなければ、続けて `registration.waiting` が有効になるのを待つ |
| `onNeedReload` | 何もしない |
| `onRegisteredSW` | `registration` を覚える |
| `workers` の `controllerchange` | 新しい `controller` が有効になるのを待つ |

コードから理由が読み取れない次の 5 か所にコメントを付ける。

- 空の `onNeedReload`：渡さないと、遊んでいる途中でもライブラリーが再読み込みする
- `controllerchange`：ほかの画面がすぐに切り替えると、ライブラリーは `onNeedReload` を呼ばない
- `controller` がない場合：管理下にない画面には、切り替わりの通知が届かない
- 有効になるのを待つ処理：先に再読み込みすると、終わるまで 1 秒ほど紙を引けてしまい、その長さが失われる
- `check` で失敗を無視するところ：オフラインでは失敗するが、次に戻ったときにまた試す

- [ ] **Step 4：`src/main.ts` に組み込む**

`registerSW` を `virtual:pwa-register` から取り込み、`loop` より前に置く。

```ts
const updates = new Updates(
  { register: registerSW, workers: navigator.serviceWorker, reload: () => location.reload() },
  () => session.fresh,
)
```

- `loop` のコールバックで、`if (session.idle) meter.pause()` の直前に `updates.apply()` を置く。新しいロールを描いてから反映するので、再読み込みの間も新しいロールが見えたままになる
- `visibilitychange` で戻ったとき、`loop.wake()` に続けて `updates.check()` を呼ぶ
- 末尾の `registerServiceWorker()` と、その取り込みを消す

- [ ] **Step 5：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: 全件 PASS、型の検査はエラーなし。`Unhandled Errors` の報告がない

- [ ] **Step 6：ブラウザで確かめる**

開発サーバーは Service Worker を使わないので、本番用のビルドで確かめる。

```bash
npm run build && npx vite preview --port 4173 --strictPort
```

1. `http://localhost:4173/PullTheToiletPaper/` を開き、もう一度読み込む。DevTools の Console で「Preserve log」を入れる
2. `src/view/holder.ts` の `HOLDER_COLOR` を `'#FF8A3D'` に変え、別のターミナルで `npm run build` を実行する
3. 紙に触れずに、別のタブに移って戻る
   - Expected：2 秒ほどで 1 回だけ読み込み直され、ホルダーがオレンジになる
4. 紙を途中まで引く。`HOLDER_COLOR` を `'#3D8AFF'` に変えてビルドし、別のタブに移って戻る
   - Expected：1 分待っても、ホルダーはオレンジ、ロールは細いまま。DevTools の Application に「waiting to activate」の Service Worker が出る
5. 最後まで引き出す
   - Expected：新しいロールが現れた直後に 1 回だけ読み込み直され、ホルダーが青になる
6. サーバーを止め、別のタブに移って戻る。続けて読み込み直す
   - Expected：Console に例外がなく、アプリが起動して紙を引ける
7. `git restore src/view/holder.ts` で色を戻し、`git diff --stat` に `holder.ts` がないことを確かめる

- [ ] **Step 7：コミットする**

```bash
git add src/pwa/update.ts src/main.ts tests/pwa/update.test.ts
git commit -m "新しい版が見つかったら、遊んでいない間に切り替えて再読み込みする" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 3：設計文書を合わせる

**Files：**
- Modify: `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`

**Interfaces：**
- Consumes: 「確かめた結果」と「設計の判断」、Task 1 と 2 のコード
- Produces: 実装と食い違わない設計文書

- [ ] **Step 1：次の箇所を直す**

| 章 | 直す内容 |
| --- | --- |
| 5.1 の表 | `logic/update` を足す。役割は「新しい版への切り替えと再読み込みの時機の判断」、依存先は「なし」。`pwa` の役割を「Service Worker の登録、更新の確認と反映」、依存先を「vite-plugin-pwa、`logic` の判断」にする |
| 5.1 の処理の順序 | 5 として「紙に手を付けていなければ、`pwa` が新しい版を反映する」を足す |
| 5.3「限界」 | スマホの fps の項目を「両方の端末で、続けて数ロール遊んでもなめらかに動くことをユーザーが確かめた。fps の数値は記録していない」に直す。Mac での所要時間は残す |
| 5.8「更新の反映」 | 切り替えと再読み込みのそれぞれで、手つかずかを確かめること。再読み込みは新しい版が有効になってからにすること。ライブラリーの自動の再読み込みを止めること。ほかの画面が先に切り替えても、遊んでいる画面は新しいロールまで待つこと。初めて開いた画面にも反映すること。開いている間の定期的な確認はしないこと |
| 5.8「更新の反映」 | 再読み込みの間の空白と、そのあと最初のなぞりで音が出ないことがある点を、許容する動作として書く |
| 5.8 | 「まだ確かめていないこと」として、この計画の同名の項目を移す |
| 5.10 | `logic` に `update.ts` を「更新を反映する時機」の説明付きで足す |
| 6 章の表 | 段階 5 の名前を「更新の反映」、作るものを「新しい版の確認と、遊んでいない間の反映」、確かめられることを「遊んでいる途中に再読み込みされず、新しいロールに替わると新しい版になる」にする |
| 6 章の表の下 | 2026-12-26 のユーザーの決定を 3 つ足す。下に示す |
| 7 章「Vitest で確かめること」 | 「更新」を足す。下に示す |
| 8 章の冒頭 | 段階 5 では実施していないことを足す。あとで重くなったときの手順として残す |
| 9 章 | 5 章の数値の調整は、ユーザーが別に依頼したときに進めることを足す |

6 章に足す決定：

- 負荷を下げる変更はしない。両方のスマホで、続けて数ロール遊んでもなめらかに動いたため
- 感触、見た目、音の定数の調整は段階 5 に含めず、ユーザーが別に依頼する
- 既知の限界は直さず、5.3 の「限界」に残す

7 章に足す項目：

- 引いている間、勢いで出ている間、途中で止まっている間、芯だけの間は、新しい版が見つかっても再読み込みしない
- 手つかずなら、描画が止まっていても反映する。再読み込みは 1 回だけ
- 切り替えの途中でつかまれたときと、ほかの画面が先に切り替えたときも、新しいロールに替わるまで再読み込みしない
- 初めて開いた画面にも反映する
- オフラインで更新の確認に失敗しても、例外が出ない

- [ ] **Step 2：古い記述が残っていないことを確かめる**

Run: `grep -nE "5：仕上げ|fps はまだ測っていない" docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`
Expected: 0 件

- [ ] **Step 3：コミットする**

```bash
git add docs/superpowers/specs
git commit -m "設計書に、段階 5 の範囲の決定と、更新を反映する時機と確かめた結果を書く" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
```

---

### Task 4：公開と実機での確認

ユーザーの了承と実機の操作が要るので、サブエージェントには任せない。

**Files：** `src/view/holder.ts` の色を一時的に変えて戻す。ほかは、問題が見つかったときだけ直す

**Interfaces：**
- Consumes: Task 1〜3 とそのあとの修正のコミット、既存の `deploy.yml`
- Produces: 更新された `https://tonionagauzzi.github.io/PullTheToiletPaper/` と、段階 5 の完了の判定

実機で更新を見るには、段階 5 の版が端末に入ったあとに、見た目の違う版をさらに公開する必要がある。画面には何も足さないので、ホルダーの色を一時的に変えて見分ける。push は次の 3 回になる。

| 回 | 内容 | 確かめること |
| --- | --- | --- |
| 1 | 段階 5 | 端末に段階 5 の版を入れる |
| 2 | ホルダーをオレンジにする | 手つかずの画面に反映される |
| 3 | ホルダーを灰色に戻す | 遊んでいる途中には反映されず、新しいロールで反映される |

- 文書だけを変えた push では `sw.js` が変わらず、更新は起きない。同じソースから 2 回ビルドして、同じ内容になることを確かめた
- 壁の色はテストで固定されているので、変えるとワークフローが失敗する。ホルダーの色を変えても、301 件のテストは通る

- [x] **Step 1：ワークフローと同じ手順を手元で通す**

```bash
npm ci && npm run typecheck && npm test && npm run build
git status --short
git log --oneline origin/main..main
```

Expected: 301 件のテストを含めてすべて成功し、未コミットの変更がなく、Task 1〜3 とそのあとの修正のコミットが並ぶ。計画のコミットが未反映なら、それも並ぶ

- [x] **Step 2：ユーザーの了承を得てから、1 回目を push する**

コミットの一覧と上の表を見せ、push のたびに公開サイトに配置されることと、確認の間だけホルダーがオレンジになることを伝える。3 回分をまとめて了承するか、毎回聞くかも確かめる。以前の push の了承は使い回さない。

```bash
curl -s https://tonionagauzzi.github.io/PullTheToiletPaper/sw.js | shasum
git push origin main
gh run list -R tonionagauzzi/PullTheToiletPaper --workflow deploy.yml --limit 1
gh run watch <実行の ID> -R tonionagauzzi/PullTheToiletPaper --exit-status
curl -s https://tonionagauzzi.github.io/PullTheToiletPaper/sw.js | shasum
```

Expected: `build` と `deploy` の両方が成功し、`sw.js` の値が push の前と変わる。変わらなければ、配信側のキャッシュが切れるまで最大 10 分待つ

- [x] **Step 3：ユーザーが、両方の端末に段階 5 の版を入れる**

このステップと、Step 5、7 はユーザーが手持ちの端末で実施する。実装者は手順を渡して結果を聞き、結果を推測で埋めない。

段階 4 の版には反映の処理がないので、この 1 回だけは手で入れ替える。

1. このサイトのタブとホーム画面のアプリをすべて閉じる。アプリの一覧からも消す
2. ホーム画面の「ペーパー」を開き、10 秒待つ
3. もう一度すべて閉じて、開き直す

期待する結果：
- 見た目は変わらない。紙を引けて、音も鳴る
- 手順 3 を省くと段階 4 の版のままで、次の確認が失敗したように見える

- [x] **Step 4：2 回目を push する**

push の前に、両方の端末でユーザーに次の準備をしてもらい、済んだことを聞く。Step 3 で紙を引いた画面のままでは、そのロールを使い切るまで反映されない。

1. アプリを閉じる。アプリの一覧からも消す
2. 開き直し、紙に触れずに、別のアプリに移って裏に回す

紙に触れてしまったら、手順 1 からやり直す。見た目に動かなくても、触れただけで手つかずではなくなることが多い。

`src/view/holder.ts` の `HOLDER_COLOR` を `'#FF8A3D'` に変え、`npm test` と `npm run typecheck` を通す。了承を確かめてから push し、Step 2 と同じ方法で配置を待つ。

```bash
git add src/view/holder.ts
git commit -m "更新の反映を実機で見分けるため、ホルダーの色を一時的に変える" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
git push origin main
```

- [x] **Step 5：ユーザーが、手つかずの画面への反映を確かめる**

Android と iOS のそれぞれで、ホーム画面の「ペーパー」を使う。Step 4 で裏に回したアプリをそのまま使い、ホルダーの色が変わるまで紙に触れない。

1. アプリを終了せずに画面へ戻し、紙に触れずに 10 秒待つ
2. 変わらなければ、紙に触れずに別のアプリに移って戻り、もう 10 秒待つ
3. ホルダーがオレンジに変わったあと、紙を 2 回なぞる
4. 別のアプリに移って戻り、10 秒待つ

期待する結果：
- 操作なしでホルダーがオレンジになる。ロールとホルダーが一瞬消えることがある
- 読み込み直されるのは 1 回だけで、手順 4 では長さがそのまま残る
- 音は、遅くとも 2 回目のなぞりから鳴る

- [x] **Step 6：3 回目を push する**

Step 4 のコミットを取り消し、`npm test` と `npm run typecheck` を通す。了承を確かめてから push し、配置を待つ。

```bash
git revert --no-edit HEAD
git commit --amend -m "更新の反映の確認が済んだので、ホルダーの色を戻す" -m "Co-Authored-By: <モデル名> <noreply@anthropic.com>"
git push origin main
```

- [x] **Step 7：ユーザーが、遊んでいる途中に反映されないことを確かめる**

配置の前に、両方の端末で紙を途中まで引いておく。Android では、Chrome のタブでも同じサイトを開き、タブの紙には触れずにおく。

1. 配置のあと、アプリを画面に戻して 1 分待つ
2. つかんだまま 10 秒止める。離して、勢いで出る間も見る
3. Android では、Chrome のタブに移って 10 秒待ち、アプリに戻る
4. 最後まで引き出す。新しいロールが現れたら、ホルダーの色が変わるまで紙に触れずに待つ
5. 機内モードにして、別のアプリに移って戻る。アプリを終了して開き直し、紙を引く

期待する結果：
- 手順 1〜3 では、アプリのホルダーはオレンジ、ロールは細いまま。手順 3 のタブは灰色になる
- 手順 4 では、新しいロールが現れてから数秒のうちにホルダーが灰色になる。その前に紙に触れると、次のロールに替わるまで反映されない
- 手順 5 でも、今の版のまま起動して遊べる

- [ ] **Step 8：反映されないか、途中で戻ったときに直す**

実機の確認がすべて期待どおりだったので、このステップは不要だった。

当てはまるものだけを直す。直すたびにテストと型の検査を通し、ユーザーの了承を得て push する。もう一度確かめるには、ホルダーの色を変える push も要る。

| 起きたこと | 調べることと直し方 |
| --- | --- |
| 画面に戻っても変わらず、アプリを終了して開き直すと変わる | 先に、色が変わる前に紙に触れたかを聞く。触れていれば今の仕様どおりなので、直さない。触れていなければ、画面に戻ったときの確認が動いていないか、切り替わりの通知が届いていない。端末と OS の版を聞く。`pageshow` でも `check` を呼ぶ変更を試す |
| 何度開き直しても変わらない | 公開中の `sw.js` の値と、Step 3 を済ませたかを確かめる |
| 途中で長さが 0 に戻った | 完了にしない。どの操作の直後かを聞き、`update.test.ts` に再現するテストを足してから直す |
| 何度も読み込み直される | 完了にしない。Step 6 の版に戻すかをユーザーに確認し、原因を調べる |
| 空白が長く、気になる | 時間を聞く。画面に何かを足す案は決定に反するので、ユーザーに確認する |

- [x] **Step 9：完了を判定する**

Android と iOS の期待する結果がすべてそろい、ホルダーの色が灰色に戻っていれば、段階 5 と全段階を完了とする。設計文書 5.8 の「更新でまだ確かめていないこと」に結果を反映し、コミットする。文書だけの変更なので、push するかはユーザーに聞く。

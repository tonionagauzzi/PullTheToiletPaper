# Pull The Toilet Paper 段階 1「土台と公開」実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** https://tonionagauzzi.github.io/PullTheToiletPaper/ で淡い水色の画面を公開し、Android と iPhone のホーム画面に「ペーパー」として追加でき、機内モードでも起動する状態にする。

**Architecture：** Vite で静的ファイルを作り、vite-plugin-pwa がマニフェストと Service Worker を生成する。アイコンは 1 つの SVG から手動で PNG を作ってコミットする。GitHub Actions が型の検査、テスト、ビルドを通した `dist` だけを GitHub Pages に配置する。

**Tech Stack：** TypeScript 7、Vite 8、vite-plugin-pwa 2、@vite-pwa/assets-generator 2、Vitest 5、GitHub Actions、GitHub Pages

**Spec：** `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`。段階 1 の範囲は 6 章の表、関係する設計は 3 章、5.8、5.9、5.10、7 章

## Global Constraints

- 公開 URL は `https://tonionagauzzi.github.io/PullTheToiletPaper/`。Vite の `base` と、マニフェストの `id`、`start_url`、`scope` は `/PullTheToiletPaper/` にする
- 正式な名前は `Pull The Toilet Paper`、ホーム画面の名前は `ペーパー`、背景とテーマの色は `#DFF1F7`
- サーバー側の処理は持たない。外部の CDN やフォントは使わない
- `registerType` は `prompt` にする。更新を反映する処理は段階 6 で作る
- Three.js、ロール、入力、音、HUD、スクロールの抑止は段階 2 以降で作るので入れない
- Node.js は 24 系、npm は 11 系を使う
- 依存パッケージは次の版に固定する。2026-12-26 時点の安定版で、vite-plugin-pwa 2.0.0 の peerDependencies は vite `^8.0.0` と assets-generator `^2.0.0` を、vitest 5.1.2 は vite `^8.0.0` を含む
  - vite 8.4.6、typescript 7.1.2、vitest 5.1.2、vite-plugin-pwa 2.0.0、@vite-pwa/assets-generator 2.0.0
  - @types/node 24.19.5。使う Node.js のメジャー版に合わせ、最新の 26 系にはしない
- アクションは次の版に固定する
  - actions/checkout v7.0.1、actions/setup-node v7.2.0、actions/configure-pages v6.0.0、actions/upload-pages-artifact v5.0.1、actions/deploy-pages v5.0.1
- テストは必ず `npm test` で動かす。`pretest` が先に `dist` を作り直すので、古い `dist` を検証せずに済む
- コードのコメントは「なぜ」だけを書く。ビルドファイルとワークフローにはコメントを入れない
- コミットメッセージは日本語の 1 文とし、空行を挟んで `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` を付ける
- 「ユーザーの了承を得てから」と書いたステップは、チャットで了承を得るまで進めない。1 つの了承を別のステップに使い回さない

## Review Focus

設計文書に明記がなく、使う人が困りやすい条件を、起きやすい順に並べる。確かめる場所を末尾に示す。

1. サブパスを付け忘れたファイルの参照：公開後だけ 404 になる。HTML が参照する全ファイルがサブパスで始まり、`dist` に実在する。Task 2 のテスト
2. キャッシュから漏れたファイル：機内モードで画面やアイコンが欠ける。`dist` の全ファイルが事前キャッシュの一覧にある。Task 4 のテスト
3. クエリー付きの URL をオフラインで開いた場合：エラー画面ではなく同じ画面が出る。Task 4 のテスト
4. 起動中に新しい版が公開された場合：勝手に再読み込みされない。Task 4 のテスト
5. 末尾の `/` を省いた URL を開いた場合：404 ではなく正しい URL へ移る。Task 6 の `curl`

## ファイル構成

| ファイル | 役割 | 作るタスク |
| --- | --- | --- |
| `docs/superpowers/specs/…-design.md`、`docs/superpowers/plans/…-foundation.md` | 設計と計画 | 1 |
| `.gitignore`、`package.json`、`package-lock.json`、`tsconfig.json` | 土台の設定 | 2 |
| `vite.config.ts` | サブパスと PWA の設定 | 2、4 |
| `index.html`、`src/main.ts`、`src/style.css` | 淡い水色の画面 | 2、4 |
| `tests/pwa/helpers.ts` | `dist` と PNG を読む補助の関数 | 2、3、4 |
| `tests/pwa/page.test.ts` | HTML の検証 | 2、4 |
| `assets/icon.svg`、`pwa-assets.config.ts`、`public/*.png` | アイコンの元の絵、生成の設定、生成物 | 3 |
| `tests/pwa/icons.test.ts` | PNG の寸法の検証 | 3 |
| `src/pwa/update.ts` | Service Worker の登録 | 4 |
| `tests/pwa/manifest.test.ts`、`tests/pwa/serviceWorker.test.ts` | マニフェストと Service Worker の検証 | 4 |
| `.github/workflows/deploy.yml` | 検証と配置 | 5 |

---

### Task 1：リポジトリの用意と文書の配置

**Files：**
- Create: `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md`
- Create: `docs/superpowers/plans/2026-12-26-stage-1-foundation.md`

**Interfaces：**
- Consumes: なし
- Produces: `main` ブランチを持つ `~/Project/Personal/PullTheToiletPaper`。以降のコマンドはすべて `~/Project/Personal/PullTheToiletPaper` で実行する

- [ ] **Step 1：空のリポジトリをクローンし、ブランチ名を `main` にする**

```bash
gh repo clone tonionagauzzi/PullTheToiletPaper ~/Project/Personal/PullTheToiletPaper
git -C ~/Project/Personal/PullTheToiletPaper symbolic-ref HEAD refs/heads/main
git -C ~/Project/Personal/PullTheToiletPaper symbolic-ref --short HEAD
```

Expected: 最後の行が `main`。空のリポジトリという警告は出てよい

- [ ] **Step 2：公開される個人の情報の扱いをユーザーに聞く**

公開後は、コミットの作成者のメールアドレスと文書の中身を誰でも読める。後から消すには履歴の書き換えが必要なので、最初のコミットの前に次の 2 点を決めてもらう。

- メールアドレス：`git -C ~/Project/Personal/PullTheToiletPaper config user.email` の値をそのまま使うか、GitHub の公開用アドレスにするか。推奨は後者
- 設計文書：手元のパスを書いた「決定の記録」の行と、目的の「自分や子どもの暇つぶし」を残すか、消すか

公開用アドレスを選んだ場合は、このリポジトリだけに設定する。

```bash
git -C ~/Project/Personal/PullTheToiletPaper config user.email "$(gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"')"
```

- [ ] **Step 3：文書を置く**

`~/workspace/PullTheToiletPaper実装方針.md` を `docs/superpowers/specs/2026-12-26-pull-the-toilet-paper-design.md` に、この計画の全文を `docs/superpowers/plans/2026-12-26-stage-1-foundation.md` にコピーする。設計文書には Step 2 で決めた変更だけを加える。元のファイルは消さない。

Run: `ls docs/superpowers/specs docs/superpowers/plans`
Expected: 2 つのファイルが表示される

- [ ] **Step 4：コミットする**

```bash
git add docs
git commit -m "設計文書と段階 1 の実装計画を追加する" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2：サブパスで動く淡い水色の画面

**Files：**
- Create: `.gitignore`、`package.json`、`package-lock.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`src/main.ts`、`src/style.css`
- Test: `tests/pwa/helpers.ts`、`tests/pwa/page.test.ts`

**Interfaces：**
- Consumes: Task 1 の `main` ブランチ
- Produces:
  - npm スクリプト `dev`、`typecheck`、`pretest`、`test`、`build`、`preview`、`icons`
  - `tests/pwa/helpers.ts` の `BASE`、`readDist(path: string): string`、`distFiles(): string[]`、`attributes(html: string, tag: string): Record<string, string>[]`、`metaContent(html: string, name: string): string | undefined`

- [ ] **Step 1：`package.json`、`.gitignore`、`tsconfig.json` を書き、依存パッケージを入れる**

`package.json`：

```json
{
  "name": "pull-the-toilet-paper",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=24" },
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "pretest": "vite build",
    "test": "vitest run",
    "build": "vite build",
    "preview": "vite preview",
    "icons": "pwa-assets-generator"
  }
}
```

`.gitignore` は `node_modules/`、`dist/`、`.DS_Store` の 3 行。

`tsconfig.json`：

```json
{
  "compilerOptions": {
    "target": "es2023",
    "module": "esnext",
    "moduleResolution": "bundler",
    "lib": ["ES2023", "DOM"],
    "types": ["vite/client", "vite-plugin-pwa/vanillajs", "node"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "verbatimModuleSyntax": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  },
  "include": ["src", "tests", "vite.config.ts", "pwa-assets.config.ts"]
}
```

```bash
npm install --save-dev --save-exact vite@8.4.6 typescript@7.1.2 vitest@5.1.2 vite-plugin-pwa@2.0.0 @vite-pwa/assets-generator@2.0.0 @types/node@24.19.5
```

Expected: `ERESOLVE` が出ずに終わり、`package-lock.json` ができる

- [ ] **Step 2：補助の関数を `tests/pwa/helpers.ts` に書く**

- `BASE`：定数 `'/PullTheToiletPaper/'`。設定ファイルから読み込まず、期待する値としてここに直接書く
- `readDist(path)`：`dist` からの相対パスのファイルを UTF-8 で読む
- `distFiles()`：`dist` の全ファイルを、`/` 区切りの相対パスで返す。ディレクトリは含めない
- `attributes(html, tag)`：指定した名前の開始タグごとに、属性名と値の組を返す。値のない属性は空文字にする。正規表現で書き、HTML を解析するパッケージは足さない
- `metaContent(html, name)`：`name` 属性が一致する `meta` の `content` を返す

- [ ] **Step 3：失敗するテストを `tests/pwa/page.test.ts` に書く**

```ts
import { describe, expect, test } from 'vitest'
import { attributes, BASE, distFiles, metaContent, readDist } from './helpers'

describe('公開する HTML', () => {
  const html = readDist('index.html')

  test('参照するファイルはすべてサブパスで始まり、実在する', () => {
    const references = [
      ...attributes(html, 'link').map((link) => link.href),
      ...attributes(html, 'script').map((script) => script.src),
    ].filter(Boolean)
    expect(references.length).toBeGreaterThan(0)
    for (const reference of references) {
      expect(reference.startsWith(BASE), reference).toBe(true)
      expect(distFiles()).toContain(reference.slice(BASE.length))
    }
  })

  test('言語、題名、表示領域、テーマの色を指定する', () => {
    expect(attributes(html, 'html')[0].lang).toBe('ja')
    expect(html).toContain('<title>Pull The Toilet Paper</title>')
    expect(metaContent(html, 'viewport')).toBe('width=device-width, initial-scale=1, viewport-fit=cover')
    expect(metaContent(html, 'theme-color')).toBe('#DFF1F7')
  })

  test('背景は淡い水色にする', () => {
    const css = distFiles().filter((file) => file.endsWith('.css')).map(readDist).join('')
    expect(css.toLowerCase()).toContain('#dff1f7')
  })
})
```

- [ ] **Step 4：画面のファイルを書く**

`index.html`：

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#DFF1F7">
    <title>Pull The Toilet Paper</title>
  </head>
  <body>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`src/main.ts` は `import './style.css'` の 1 行。`src/style.css` は `html` に `background: #DFF1F7`、`body` に `margin: 0` だけを指定する。

- [ ] **Step 5：サブパスのテストが失敗することを確かめる**

Run: `npm test`
Expected: ビルドは成功し、「参照するファイルはすべてサブパスで始まり、実在する」だけが FAIL。参照が `/assets/…` で始まっている

- [ ] **Step 6：`vite.config.ts` を書く**

```ts
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/PullTheToiletPaper/',
})
```

- [ ] **Step 7：テストが通ることを確かめる**

Run: `npm test`
Expected: 3 件すべて PASS

- [ ] **Step 8：コミットする**

型の検査は `pwa-assets.config.ts` と Service Worker の登録がそろう Task 4 で通す。

```bash
git add .gitignore package.json package-lock.json tsconfig.json vite.config.ts index.html src tests
git commit -m "サブパスで動く淡い水色の画面を追加する" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 3：アイコン

**Files：**
- Create: `assets/icon.svg`、`pwa-assets.config.ts`、`public/` の PNG 4 つ
- Modify: `tests/pwa/helpers.ts`
- Test: `tests/pwa/icons.test.ts`

**Interfaces：**
- Consumes: npm スクリプト `icons`
- Produces:
  - `public/pwa-192x192.png`、`public/pwa-512x512.png`、`public/maskable-icon-512x512.png`、`public/apple-touch-icon-180x180.png`
  - `tests/pwa/helpers.ts` の `pngSize(path: string): { width: number; height: number }`

- [ ] **Step 1：`pngSize` を足し、失敗するテストを `tests/pwa/icons.test.ts` に書く**

`pngSize` はリポジトリの直下からの相対パスを受け取る。PNG の幅はファイルの 16 バイト目、高さは 20 バイト目から始まる 4 バイトの符号なし整数で、ビッグエンディアンで読む。

```ts
import { expect, test } from 'vitest'
import { pngSize } from './helpers'

test.each([
  ['pwa-192x192.png', 192],
  ['pwa-512x512.png', 512],
  ['maskable-icon-512x512.png', 512],
  ['apple-touch-icon-180x180.png', 180],
])('%s は名前どおりの寸法', (name, size) => {
  expect(pngSize(`public/${name}`)).toEqual({ width: size, height: size })
})
```

- [ ] **Step 2：失敗することを確かめる**

Run: `npm test -- tests/pwa/icons.test.ts`
Expected: 4 件が `ENOENT` で FAIL

- [ ] **Step 3：`assets/icon.svg` を書く**

絵は中央の 6 割に収まり、四隅も半径 4 割の円の内側にあるので、円形に切り抜かれても欠けない。

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#DFF1F7"/>
  <g fill="#FFFFFF" stroke="#5E8CA0" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
    <path d="M150 130H362A34 80 0 0 1 362 290H150A34 80 0 0 1 150 130Z"/>
    <ellipse cx="362" cy="210" rx="34" ry="80"/>
    <path d="M166 214V388H318V214"/>
  </g>
  <ellipse cx="362" cy="210" rx="13" ry="30" fill="#C9A27A"/>
  <path d="M184 334H300" fill="none" stroke="#5E8CA0" stroke-width="6" stroke-dasharray="14 12"/>
</svg>
```

- [ ] **Step 4：`pwa-assets.config.ts` を書く**

```ts
import { defineConfig } from '@vite-pwa/assets-generator/config'

const background = '#DFF1F7'
const filled = { padding: 0, resizeOptions: { fit: 'contain', background } } as const

export default defineConfig({
  images: ['assets/icon.svg'],
  manifestIconsEntry: false,
  preset: {
    transparent: { ...filled, sizes: [192, 512] },
    maskable: { ...filled, sizes: [512] },
    apple: { ...filled, sizes: [180] },
    png: { compressionLevel: 9 },
    assetName: (type, { width, height }) => {
      const prefix = { transparent: 'pwa', maskable: 'maskable-icon', apple: 'apple-touch-icon' }[type]
      return `../public/${prefix}-${width}x${height}.png`
    },
  },
})
```

この設定を選ぶ理由は次のとおり。ファイルの中には書かない。

- 生成物は元の絵と同じディレクトリに出る仕様なので、`assetName` で `public/` に向ける
- 余白は SVG の側で取ってあるので、`padding` は 0 にする
- 既定の `quality: 60` は色数を減らし、地の色が `#DFF1F7` からずれるおそれがあるので、`png` を上書きする

- [ ] **Step 5：PNG を生成する**

```bash
mkdir -p public
npm run icons
ls public assets
```

Expected: `public` に PNG が 4 つ、`assets` には `icon.svg` だけがある。`assetName` の `../public/` が効かず `assets` に PNG が出た場合は、`assetName` から `../public/` を外し、生成後に `public` へ移す形に npm スクリプトを変える。画面に表示される `link` タグの例は `../public/` を含むので使わない

- [ ] **Step 6：テストが通ることを確かめる**

Run: `npm test`
Expected: 全件 PASS

- [ ] **Step 7：絵を目で確かめる**

`public/maskable-icon-512x512.png` と `public/apple-touch-icon-180x180.png` を開く。
Expected: 四隅まで淡い水色で、白いロールと茶色の芯、下に垂れた紙が中央にある。黒や白の縁がない

- [ ] **Step 8：コミットする**

```bash
git add assets pwa-assets.config.ts public tests
git commit -m "白いロールのアイコンを追加する" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4：マニフェスト、iOS 向けの指定、Service Worker

**Files：**
- Create: `src/pwa/update.ts`
- Modify: `vite.config.ts`、`index.html`、`src/main.ts`、`tests/pwa/page.test.ts`
- Test: `tests/pwa/manifest.test.ts`、`tests/pwa/serviceWorker.test.ts`

**Interfaces：**
- Consumes: Task 2 の補助の関数、Task 3 の PNG 4 つ
- Produces:
  - `src/pwa/update.ts` の `registerServiceWorker(): void`。段階 6 で更新の反映をここに足す
  - `dist/manifest.webmanifest`、`dist/sw.js`

- [ ] **Step 1：マニフェストのテストを `tests/pwa/manifest.test.ts` に書く**

```ts
import { expect, test } from 'vitest'
import { BASE, distFiles, readDist } from './helpers'

test('マニフェストは設計どおりの値だけを持つ', () => {
  expect(JSON.parse(readDist('manifest.webmanifest'))).toEqual({
    name: 'Pull The Toilet Paper',
    short_name: 'ペーパー',
    lang: 'ja',
    id: BASE,
    start_url: BASE,
    scope: BASE,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#DFF1F7',
    theme_color: '#DFF1F7',
    icons: [
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  })
})

test('マニフェストのアイコンは公開するファイルに含まれる', () => {
  const { icons } = JSON.parse(readDist('manifest.webmanifest')) as { icons: { src: string }[] }
  for (const { src } of icons) expect(distFiles()).toContain(src)
})
```

- [ ] **Step 2：iOS 向けの指定のテストを `tests/pwa/page.test.ts` の `describe` に足す**

```ts
  test('ホーム画面への追加に必要な指定がある', () => {
    const hrefOf = (rel: string) => attributes(html, 'link').find((link) => link.rel === rel)?.href
    expect(hrefOf('manifest')).toBe(`${BASE}manifest.webmanifest`)
    expect(hrefOf('apple-touch-icon')).toBe(`${BASE}apple-touch-icon-180x180.png`)
    expect(hrefOf('icon')).toBe(`${BASE}pwa-192x192.png`)
    expect(metaContent(html, 'apple-mobile-web-app-title')).toBe('ペーパー')
    expect(metaContent(html, 'mobile-web-app-capable')).toBe('yes')
    expect(metaContent(html, 'apple-mobile-web-app-capable')).toBe('yes')
    expect(metaContent(html, 'apple-mobile-web-app-status-bar-style')).toBe('default')
  })
```

- [ ] **Step 3：Service Worker のテストを `tests/pwa/serviceWorker.test.ts` に書く**

圧縮後は引用符の種類とキーの書き方が変わるので、どの形でも一致する正規表現にする。

```ts
import { expect, test } from 'vitest'
import { BASE, distFiles, readDist } from './helpers'

test('Service Worker 自身を除く全ファイルを事前にキャッシュする', () => {
  const cached = [...readDist('sw.js').matchAll(/["']?\burl["']?:\s*["'`]([^"'`]+)["'`]/g)].map((match) => match[1])
  const expected = distFiles().filter((file) => !/^(sw|workbox-[^/]+)\.js$/.test(file))
  expect([...new Set(cached)].sort()).toEqual(expected.sort())
})

test('クエリー付きの URL でもオフラインで index.html を返す', () => {
  expect(readDist('sw.js')).toMatch(/createHandlerBoundToURL\(["'`]index\.html["'`]\)/)
})

test('新しい版は合図があるまで待機する', () => {
  const sw = readDist('sw.js')
  expect(sw).toContain('SKIP_WAITING')
  expect(sw).not.toContain('clientsClaim')
})

test('サブパスの Service Worker をサブパスの範囲で登録する', () => {
  const js = distFiles().filter((file) => /^assets\/.+\.js$/.test(file)).map(readDist).join('\n')
  expect(js).toContain(`${BASE}sw.js`)
  expect(js).toMatch(/scope:\s*["'`]\/PullTheToiletPaper\/["'`]/)
})
```

- [ ] **Step 4：失敗することを確かめる**

Run: `npm test`
Expected: マニフェストと Service Worker のテストが `ENOENT` などで、iOS 向けの指定のテストが `undefined` で FAIL。Task 2 と Task 3 のテストは PASS

- [ ] **Step 5：`vite.config.ts` を書き換える**

`apple-touch-icon` はマニフェストに載らず、自動ではキャッシュの対象に入らないので `includeAssets` に加える。

```ts
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = '/PullTheToiletPaper/'

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Pull The Toilet Paper',
        short_name: 'ペーパー',
        lang: 'ja',
        id: base,
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#DFF1F7',
        theme_color: '#DFF1F7',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
```

- [ ] **Step 6：`index.html` の `theme-color` の次に指定を足す**

`manifest` の `link` はプラグインがビルド時に入れるので書かない。`/` で始まる `href` には Vite がサブパスを付ける。

```html
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-title" content="ペーパー">
    <meta name="apple-mobile-web-app-status-bar-style" content="default">
    <link rel="icon" type="image/png" sizes="192x192" href="/pwa-192x192.png">
    <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">
```

- [ ] **Step 7：`src/pwa/update.ts` に `registerServiceWorker(): void` を書き、`src/main.ts` から呼ぶ**

`virtual:pwa-register` の `registerSW()` を引数なしで呼ぶ。更新の通知を受ける処理は段階 6 まで足さない。

- [ ] **Step 8：テストと型の検査が通ることを確かめる**

Run: `npm test && npm run typecheck`
Expected: テストは全件 PASS、型の検査はエラーなし

- [ ] **Step 9：手元でオフラインの起動を確かめる**

1. `npm run preview` を起動し、Chrome で `http://localhost:4173/PullTheToiletPaper/` を開く
2. 開発者ツールの Application で、マニフェストにエラーがなく、Service Worker が有効になるのを待つ
3. preview を止め、ページと `?debug` を付けた URL をそれぞれ読み込む

Expected: どちらも淡い水色の画面が出る。終わったら Service Worker の登録を Application から解除する

- [ ] **Step 10：コミットする**

```bash
git add vite.config.ts index.html src tests
git commit -m "PWA のマニフェストと Service Worker の登録を追加する" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5：GitHub Actions のワークフロー

**Files：**
- Create: `.github/workflows/deploy.yml`

**Interfaces：**
- Consumes: npm スクリプト `typecheck`、`test`、`build` と `package-lock.json`
- Produces: ワークフロー `deploy.yml`、ジョブ `build` と `deploy`

- [ ] **Step 1：`.github/workflows/deploy.yml` を書く**

配置の条件はブランチで判定する。プルリクエストの `github.ref` は `refs/pull/…` なので配置されず、別のブランチからの手動の起動でも配置されない。

```yaml
name: Deploy

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1
      - uses: actions/setup-node@v7.2.0
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v5.0.1
        if: github.ref == 'refs/heads/main'
        with:
          path: dist

  deploy:
    if: github.ref == 'refs/heads/main'
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    concurrency:
      group: pages
      cancel-in-progress: false
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/configure-pages@v6.0.0
      - id: deployment
        uses: actions/deploy-pages@v5.0.1
```

- [ ] **Step 2：ワークフローと同じ手順を手元で通す**

Run: `npm ci && npm run typecheck && npm test && npm run build`
Expected: すべて成功し、`dist/index.html`、`dist/manifest.webmanifest`、`dist/sw.js` がある

- [ ] **Step 3：コミットする**

```bash
git add .github
git commit -m "GitHub Pages に配置するワークフローを追加する" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 6：リポジトリの公開と Pages への配置

**Files：** なし。問題が見つかったときだけ該当するファイルを直す

**Interfaces：**
- Consumes: Task 5 の `deploy.yml`
- Produces: 公開された `https://tonionagauzzi.github.io/PullTheToiletPaper/`

- [ ] **Step 1：秘密の値や個人の情報がないことを、全履歴で確かめる**

```bash
git status --short
git log --all --format='%an <%ae>%n%cn <%ce>' | sort -u
git ls-files
git grep -nIE 'ghp_|gho_|github_pat_|AKIA|xox[abp]-|BEGIN [A-Z ]*PRIVATE KEY|password|secret' $(git rev-list --all) -- ':!package-lock.json'
git grep -nIE '/Users/|~/|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[a-z]{2,}' $(git rev-list --all) -- ':!package-lock.json'
```

Expected:
- 未コミットの変更がない
- 作成者のメールアドレスが Task 1 で決めたもの
- ファイルの一覧が、この計画の「ファイル構成」と一致する
- 検索で当たるのは、この計画に書いた検索語、公開用アドレスの書式、`noreply@anthropic.com`、`~/workspace` のパスと、Task 1 で残すと決めた行だけ

ほかに当たった行があれば、進めずにユーザーに見せる。

- [ ] **Step 2：ユーザーの了承を得てから、最初の push をする**

Step 1 の結果と、非公開のままの `main` へ push することを伝えて了承を得る。

```bash
git push -u origin main
gh repo view tonionagauzzi/PullTheToiletPaper --json defaultBranchRef,visibility
```

Expected: 既定ブランチが `main`、公開範囲が `PRIVATE`

- [ ] **Step 3：GitHub Actions で `build` が通ることを確かめる**

```bash
gh run list -R tonionagauzzi/PullTheToiletPaper --workflow deploy.yml --limit 1
gh run watch <実行の ID> -R tonionagauzzi/PullTheToiletPaper
```

Expected: `build` は成功する。Pages がまだ無効なので `deploy` は `configure-pages` で失敗する。この失敗は想定どおりで、直さない。`build` が失敗したら、公開に進まずに直す

- [ ] **Step 4：ユーザーの了承を得てから、リポジトリを公開に変える**

コード、文書、全履歴、Actions のログを誰でも読めるようになることを伝えて了承を得る。

```bash
git fetch origin && git diff --quiet HEAD origin/main && echo same
gh repo edit tonionagauzzi/PullTheToiletPaper --visibility public --accept-visibility-change-consequences
gh repo view tonionagauzzi/PullTheToiletPaper --json visibility
```

Expected: `same` のあとに `PUBLIC`。Step 1 より後にコミットを足していたら、公開の前に Step 1 をやり直す

- [ ] **Step 5：ユーザーの了承を得てから、Pages の Source を GitHub Actions にする**

```bash
gh api --method POST repos/tonionagauzzi/PullTheToiletPaper/pages -f build_type=workflow
gh api repos/tonionagauzzi/PullTheToiletPaper/pages --jq '.build_type, .html_url'
```

Expected: `workflow` と `https://tonionagauzzi.github.io/PullTheToiletPaper/`

- 1 行目が 409 なら Pages は作成済みなので、`--method PUT` に替えて同じ引数で実行する
- どちらも失敗したら、ユーザーに GitHub の Settings、Pages、Build and deployment の順に開き、Source を「GitHub Actions」に変えてもらう

- [ ] **Step 6：ワークフローを手動で起動し、配置まで通す**

```bash
gh workflow run deploy.yml -R tonionagauzzi/PullTheToiletPaper --ref main
gh run list -R tonionagauzzi/PullTheToiletPaper --workflow deploy.yml --event workflow_dispatch --limit 1
gh run watch <実行の ID> -R tonionagauzzi/PullTheToiletPaper --exit-status
```

Expected: `build` と `deploy` の両方が成功する

- [ ] **Step 7：公開 URL を確かめる**

```bash
SITE=https://tonionagauzzi.github.io/PullTheToiletPaper
for path in / /manifest.webmanifest /sw.js /pwa-192x192.png /pwa-512x512.png /maskable-icon-512x512.png /apple-touch-icon-180x180.png; do
  curl -s -o /dev/null -w "%{http_code} $path\n" "$SITE$path"
done
curl -s "$SITE/manifest.webmanifest"
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$SITE"
```

Expected: 7 行とも `200`。マニフェストの `short_name` が `ペーパー`、`start_url` が `/PullTheToiletPaper/`。最後の行は `301 https://tonionagauzzi.github.io/PullTheToiletPaper/`

配置の直後に `404` が出たら、数分おいて 1 度だけやり直す。それでも出るなら `gh run view` で配置の結果を調べる。

- [ ] **Step 8：パソコンの Chrome で開く**

Expected: 全面が淡い水色で、開発者ツールの Console にエラーがなく、Application で Service Worker が有効になっている

---

### Task 7：実機での確認

**Files：** なし

**Interfaces：**
- Consumes: Task 6 の公開 URL
- Produces: 段階 1 の完了の判定

このタスクはユーザーが手持ちの端末で実施する。実装者は手順を渡して結果を聞き、合わない項目があれば原因を調べる。結果を推測で埋めない。

- [ ] **Step 1：ユーザーが Android の Chrome で確かめる**

手順：
1. Chrome で `https://tonionagauzzi.github.io/PullTheToiletPaper/` を開き、10 秒ほど待つ
2. 右上のメニューから「ホーム画面に追加」を選び、選択肢が出たら「インストール」を選ぶ
3. ホーム画面のアイコンから起動する
4. 端末を横に傾ける
5. アプリを履歴から消して終了し、機内モードにして Wi-Fi も切れていることを見てから、アイコンで起動する

期待する結果：
- 追加前の画面が、全面とも淡い水色である
- ホーム画面の名前が「ペーパー」で、省略されていない
- アイコンが淡い水色の地に白いロールで、切り抜かれても絵が欠けていない
- 起動するとアドレスバーがなく、全面が淡い水色である
- 横に傾けても縦のまま表示される
- 機内モードでも同じ画面が出て、恐竜の画面やエラーにならない

- [ ] **Step 2：ユーザーが iOS の Safari で確かめる**

手順：
1. Safari で同じ URL を開き、10 秒ほど待つ
2. 共有のメニューから「ホーム画面に追加」を選ぶ。「Web アプリとして開く」が出たらオンのままにする
3. 名前の欄を見てから追加する
4. オンラインのまま、ホーム画面のアイコンから 1 度起動して 10 秒ほど待つ
5. アプリを終了し、機内モードにして Wi-Fi も切れていることを見てから、アイコンで起動する

手順 4 は、Safari のキャッシュがホーム画面のアプリに引き継がれない場合に備えたもの。

期待する結果：
- 名前の欄に、最初から「ペーパー」と入っている
- アイコンの四隅に黒や白の縁がなく、淡い水色の地に白いロールが見える
- 起動すると Safari のアドレスバーがなく、時刻や電池の表示が背景に埋もれずに読める
- 上下の端まで淡い水色で、白や黒の帯がない
- 機内モードでも同じ画面が出る
- 横に傾けると画面が回る場合があるが、全面が淡い水色なら合格とする

- [ ] **Step 3：合わない項目を直す**

- 直したら `npm test` を通し、ユーザーの了承を得てから push し、公開 URL と端末で確かめ直す
- 段階 1 では新しい版を反映する処理がない。直した版は、アプリを終了して起動し、もう 1 度終了して起動すると表示される
- 名前とアイコンは、ホーム画面から削除して追加し直すと確実に変わる

- [ ] **Step 4：完了を判定する**

Android と iOS の期待する結果がすべてそろったら、段階 1 を完了とし、段階 2 の計画に進んでよいかをユーザーに聞く。

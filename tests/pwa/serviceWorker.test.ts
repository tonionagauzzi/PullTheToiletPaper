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

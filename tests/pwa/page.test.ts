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

  test('引き出した長さを表示する要素がない', () => {
    expect(html).toContain('id="stage"')
    expect(html).not.toMatch(/id="?length/)
  })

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

  test.each(['touch-action:none', 'overscroll-behavior:none', 'overflow:hidden', '-webkit-touch-callout:none', /(?<![-\w])user-select:none/])(
    '公開する CSS に %s がある',
    (declaration) => {
      const css = distFiles().filter((file) => file.endsWith('.css')).map(readDist).join('')
      expect(css.replaceAll(/\s/g, '')).toMatch(declaration)
    },
  )
})

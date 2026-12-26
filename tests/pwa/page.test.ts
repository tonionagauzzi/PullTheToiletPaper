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

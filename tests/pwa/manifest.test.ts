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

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

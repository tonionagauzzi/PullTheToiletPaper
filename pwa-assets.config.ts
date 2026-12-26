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

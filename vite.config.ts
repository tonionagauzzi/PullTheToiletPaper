import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = '/PullTheToiletPaper/'

export default defineConfig({
  base,
  build: { chunkSizeWarningLimit: 700 },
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

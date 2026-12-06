import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'ITPrep – IBPS SO IT Officer',
        short_name: 'ITPrep',
        description: 'Subject-wise question bank, exam-style tests and revision for the IBPS SO IT Officer exam.',
        theme_color: '#0f766e',
        background_color: '#0b1220',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        globIgnores: ['content/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/content\//],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/content/') && url.pathname.endsWith('.json'),
            // network first, so new tests and questions show at once; the saved copy is used offline
            handler: 'NetworkFirst',
            options: { cacheName: 'app-content-json', networkTimeoutSeconds: 4, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            // image packs have the content hash in their name, so a cached copy never goes stale
            urlPattern: ({ url }) => url.pathname.startsWith('/content/') && url.pathname.endsWith('.pack'),
            handler: 'CacheFirst',
            options: { cacheName: 'app-content-packs', expiration: { maxEntries: 400 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
})

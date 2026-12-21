import { defineConfig } from 'vite'
import { giftPlayer } from './scripts/player'
export default defineConfig({
  plugins: [giftPlayer()],
  base: './',
  define: {
    'import.meta.env.VITE_GIFTS_API': JSON.stringify(
      process.env.STARDUST_SHARE_ENABLED === '1' ||
        (process.env.VERCEL_ENV === 'production' &&
          process.env.VERCEL_PROJECT_PRODUCTION_URL === 'noelglow.vercel.app'),
    ),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/')) return 'three'
          if (id.includes('/src/i18n/')) return 'languages'
        },
      },
    },
  },
  server: { host: '0.0.0.0' },
})

import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  define: { 'import.meta.env.VITE_GIFTS_API': JSON.stringify(process.env.STARDUST_SHARE_ENABLED === '1') },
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

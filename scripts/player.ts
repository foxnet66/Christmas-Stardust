import { build, type Plugin } from 'vite'

// The recipient can open this bundle from file:// with no server or module loader.
// Keep it off the critical path of the website. It contains only the player, never a gift.
async function compile() {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    base: './',
    define: { 'import.meta.env.OFFLINE_GIFT': 'true' },
    build: {
      write: false,
      target: 'es2022',
      cssCodeSplit: false,
      modulePreload: false,
      rollupOptions: {
        input: 'src/main.ts',
        output: { format: 'iife', inlineDynamicImports: true },
      },
    },
  })
  if (!('output' in result)) throw Error('Missing gift player')
  const js = result.output.find((f) => f.type === 'chunk')
  const css = result.output.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
  if (js?.type !== 'chunk' || css?.type !== 'asset') throw Error('Incomplete gift player')
  return JSON.stringify({ js: js.code, css: String(css.source) })
}

export function giftPlayer(): Plugin {
  const fileName = 'gift-player-v1.json'
  return {
    name: 'standalone-gift',
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName, source: await compile() })
    },
    configureServer(server) {
      server.middlewares.use('/' + fileName, async (_req, res, next) => {
        try {
          res.setHeader('Content-Type', 'application/json')
          res.end(await compile())
        } catch (e) {
          next(e)
        }
      })
    },
  }
}

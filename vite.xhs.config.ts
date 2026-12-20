import { defineConfig } from 'vite'
import { resolve } from 'node:path'
export default defineConfig({
  publicDir:false,base:'./',
  resolve:{alias:[
    {find:/^\.\.\/studio$/,replacement:resolve('src/xhs/studio.ts')},
    {find:/^\.\/other\.json$/,replacement:resolve('src/xhs/empty.json')}
  ]},
  build:{outDir:'dist-xhs',cssCodeSplit:false,target:['chrome61','es2017'],cssTarget:'chrome61',
    lib:{entry:'src/xhs/main.ts',name:'Noel',formats:['iife'],fileName:()=> 'app.js',cssFileName:'style'},
    rollupOptions:{output:{inlineDynamicImports:true}}
  }
})

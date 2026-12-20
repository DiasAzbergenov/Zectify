import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
const server = await createServer({server:{host:'127.0.0.1',port:5192,strictPort:true}})
await server.listen()
const browser = await chromium.launch({ channel:'chrome', args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5192/src/mascot/states.ts')
  const renders = await page.evaluate(async () => {
    const Dias = {...await import('/src/mascot/zecRenderer.ts'), ...await import('/src/mascot/states.ts')}
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const renderer = Dias.createRenderer(canvas.getContext('webgl', {alpha:true, antialias:true,premultipliedAlpha:false}))
    return Object.keys(Dias.LOOKS).map(state => {
      renderer.draw(state,0,0,0,0)
      return [state,canvas.toDataURL().split(',')[1]]
    })
  })
  mkdirSync('public/assets/dias',{recursive:true})
  for (const [state,png] of renders) writeFileSync('public/assets/dias/'+state+'.png',Buffer.from(png,'base64'))
} finally { await browser.close(); await server.close() }

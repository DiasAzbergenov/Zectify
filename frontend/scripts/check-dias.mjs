import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'

const url = 'http://127.0.0.1:8194/'
for (const mobile of [false,true]) {
  const browser = await chromium.launch({channel:'chrome', args: mobile ? ['--disable-webgl'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try {
    const page = await browser.newPage({ viewport:mobile ? {width:390,height:844} : {width:1440,height:940}, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce' })
    page.setDefaultTimeout(12000)
    const btn = name => page.getByRole('button',{name,exact:true})
    const shot = async name => {
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('svg.robot image')].map(el=>{
          const img=new Image()
          img.src=el.href.baseVal
          return img.decode()
        }))
      })
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
      await page.screenshot({path:'../docs/screenshots/'+name+'.png',animations:'disabled'})
      console.log(name)
    }
    await page.goto(url)
    await page.locator('[data-renderer="'+(mobile?'frame':'webgl')+'"]:visible').first().waitFor()
    await shot(mobile?'workspace-mobile':'workspace')
    if (!mobile) {
      await page.evaluate(async files => {
        for (const file of files) {
          const img=new Image()
          img.src='/assets/dias/'+file
          await img.decode()
          if (img.naturalWidth!==512) throw Error(file)
        }
      },readdirSync('public/assets/dias'))
      await shot('home')
    }
    await btn('Copilot').click()
    await page.getByText('Hi, I’m Dias',{exact:false}).waitFor()
    assert.equal(await page.locator('#spec-copilot image:visible').count(),2)
    await shot(mobile?'mobile':'copilot')
    await btn('Close Copilot').click()
    await btn('Run demo audit').click()
    await page.getByRole('heading',{name:'Audit results'}).waitFor()
    await shot(mobile?'audit-mobile':'audit')
    if(mobile) continue
    await btn('Create commitment').click()
    await btn('Create commitment').click()
    await btn('Change one byte').click()
    await page.getByText('Report rejected').waitFor()
    await shot('test')
    await page.goto(url)
    await btn('Verify a proof').click()
    for(const [label,name] of [['Source files','sample.md'],['JSON report','audit.json'],['Opening or receipt','opening.json']])
      await page.getByLabel(label).setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from('{}')})
    await btn('Verify files').click()
    await page.locator('[data-state="proof_rejected"]').first().waitFor()
    await shot('fail')
  } finally { await browser.close() }
}

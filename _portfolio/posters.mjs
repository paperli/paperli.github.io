// Render the same deterministic still for every form, with a transparent background.
import {chromium} from 'playwright'
import {writeFile,readFile} from 'node:fs/promises'
const {principles} = JSON.parse(await readFile('content.json','utf8'))
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||4173)+'/')
  await page.waitForSelector('#sculpture.ready')
  await page.click('#camera-close')
  for (const [i,{poster}] of principles.entries()) {
    await page.locator('.dot').nth(i).click()
    // Capture in the same ResizeObserver delivery as the WebGL draw, before compositing.
    const data = await page.locator('#sculpture').evaluate(canvas=>new Promise(resolve=>{
      const area=canvas.parentNode.style
      area.height='1364px'
      area.width=area.width==='1550px'?'1551px':'1550px'
      new ResizeObserver((_,observer)=>{
        observer.disconnect()
        resolve(canvas.toDataURL('image/webp',.96))
      }).observe(canvas)
    }))
    const bytes = Buffer.from(data.split(',')[1],'base64')
    if (bytes.length < 12000) throw Error('Empty WebGL frame for '+poster)
    await writeFile('../assets/portfolio/'+poster,bytes)
  }
} finally {await browser.close()}

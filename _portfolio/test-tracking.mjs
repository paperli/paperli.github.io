import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Supply the MediaPipe portrait fixture locally. Never open a real camera.
const photo = await readFile(process.argv[2] || '.snapshots/portrait.jpg','base64')
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const context = await browser.newContext({viewport:{width:1050,height:740}})
  const page = await context.newPage()
  page.on('pageerror',console.error)
  page.on('console',m=>{if(m.type()==='error') console.error(m.text())})
  const requests = []
  page.on('request',r=>requests.push(r.url()))
  await context.addInitScript(src=>{
    navigator.mediaDevices.getUserMedia = async options=>{
      if (options.audio!==false) throw Error('Unexpected audio request')
      const img = new Image()
      img.src = 'data:image/jpeg;base64,'+src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 480
      canvas.height = 360
      const ctx = canvas.getContext('2d')
      window.shift = 0
      setInterval(()=>{
        ctx.fillStyle = 'white'
        ctx.fillRect(0,0,480,360)
        ctx.drawImage(img,window.shift,0,480,480*img.height/img.width)
      },50)
      const stream = canvas.captureStream(20)
      window.track = stream.getVideoTracks()[0]
      return stream
    }
  },photo)
  await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:'+(process.env.PORT||4173)+'/')
  await page.waitForSelector('#sculpture.ready')
  await page.waitForTimeout(2100)
  assert(!requests.some(s=>/wasm|blazeface|vision_bundle/.test(s)))
  assert(!await page.evaluate(()=>!!window.track))
  await page.waitForSelector('#camera-dialog[open]')
  await page.click('#camera-start')

  const calibrated = ()=>page.waitForFunction(()=>document.querySelector('#tracking.recording') && !document.querySelector('#camera-status').textContent)
  await calibrated()
  await page.emulateMedia({reducedMotion:'reduce'})
  console.log('Calibrated with real BlazeFace inference')
  for (const id of ['sculpture','lounge','headset','phones']) {
    const canvas = page.locator('#'+id)
    await canvas.evaluate(c=>c.scrollIntoView({block:'center',behavior:'instant'}))
    await page.waitForSelector('#'+id+'.ready')
    const shot = async x=>{
      await page.evaluate(x=>window.shift=x,x)
      await page.waitForTimeout(1100)
      return canvas.screenshot()
    }
    const left = await shot(-78), right = await shot(78)
    assert(!left.equals(right),id+' should move')
    console.log(id,'responded')
  }
  await page.evaluate(()=>window.shift=600)
  await page.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('resume'))
  await page.click('#tracking')
  assert.equal(await page.evaluate(()=>window.track.readyState),'ended')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.reload()
  await page.waitForTimeout(2200)
  assert(!await page.evaluate(()=>!!window.track))
  await page.waitForSelector('#camera-dialog[open]')
  await page.click('#camera-close')
  await page.click('#tracking')
  await page.check('#camera-remember')
  await page.click('#camera-start')
  await calibrated()
  await page.reload()
  await calibrated()
  assert.equal(await page.evaluate(()=>window.track.readyState),'live')
  assert(!await page.locator('#camera-dialog').evaluate(el=>el.open))
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
  assert.equal(await page.evaluate(()=>window.track.readyState),'ended')
  await page.click('#tracking')
  assert(await page.isChecked('#camera-remember'),'Keep the saved choice after suspension')
  await page.click('#camera-start')
  await calibrated()
  await page.click('#tracking')
  await page.reload()
  assert(!await page.evaluate(()=>!!window.track || document.querySelector('#camera-dialog').open))
  console.log('Face loss, stop, manual restart, remembered auto-start and opt-out OK')

  // Simulate a newer choice from another window while the detector loads.
  for (const automatic of [true,false]) {
    await page.evaluate(auto=>{
      if (auto) localStorage.setItem('portfolio.headTracking','on')
      else localStorage.removeItem('portfolio.headTracking')
    },automatic)
    await page.route('**/blazeface.tflite',async route=>{
      await page.evaluate(()=>localStorage.setItem('portfolio.headTracking','off'))
      await route.continue()
    },{times:1})
    await page.reload()
    if (!automatic) {
      await page.check('#camera-remember')
      await page.click('#camera-start')
    }
    await calibrated()
    assert.equal(await page.evaluate(()=>localStorage.getItem('portfolio.headTracking')),'off')
  }
  console.log('Automatic and manual startup preserved a newer opt-out')

  // Both tabs start with tracking off. Repeating that decision must also win.
  await page.reload()
  const other = await context.newPage()
  await other.goto(page.url())
  await other.click('#tracking')
  assert(await other.isChecked('#camera-remember'))
  await page.route('**/blazeface.tflite',async route=>{
    await other.click('#camera-close')
    await route.continue()
  },{times:1})
  await page.click('#tracking')
  await page.click('#camera-start')
  await calibrated()
  await other.close()
  assert.equal(await page.evaluate(()=>localStorage.getItem('portfolio.headTracking')),'off')
  console.log('A repeated opt-out in another tab also takes precedence')
} finally {
  await browser.close()
}

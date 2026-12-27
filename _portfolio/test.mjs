import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const url = 'http://127.0.0.1:'+(process.env.PORT||4173)+'/'
const failures = []
async function open(browser, options={}) {
  const page=await browser.newPage({viewport:{width:1440,height:900},...options})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>failures.push(e.message))
  page.on('response',r=>{if(r.status()>=400) failures.push(r.status()+' '+r.url())})
  await page.goto(url)
  return page
}
const delay = (page)=>page.waitForTimeout(150)
async function reveal(page,selector) {
  await page.locator(selector).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await delay(page)
}
const selected = page=>page.locator('#number').textContent()
async function exercise(page,render3d) {
  if(render3d) await page.waitForSelector('#sculpture.ready')
  else assert.equal(await page.locator('canvas.ready').count(),0)
  assert.equal(await selected(page),'01')
  await page.click('#prev')
  assert.equal(await selected(page),'03')
  await page.click('#next')
  assert.equal(await selected(page),'01')
  await page.locator('.dot').nth(1).click()
  assert.equal(await selected(page),'02')
  await page.keyboard.press('ArrowRight')
  assert.equal(await selected(page),'03')
  await page.keyboard.press('Home')
  assert.equal(await selected(page),'01')
  await page.click('.scroll-link')
  await delay(page)
  assert.equal(new URL(page.url()).hash,'#work')
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.player>img')).every(img=>img.naturalWidth>0 && img.clientHeight>0))
  const hub = await page.locator('.hub').boundingBox()
  assert(hub.y>60 && hub.y+hub.height<=900)
  await reveal(page,'.xr')
  if(render3d) await page.waitForSelector('#headset.ready')
  await page.click('#tab-1')
  assert.equal(await page.locator('#tab-1').getAttribute('aria-selected'),'true')
  assert.match(await page.locator('[role=tabpanel]:visible').textContent(),/Dental/)
  assert.match(await page.locator('#visor').getAttribute('src'),/dental/)
  await page.keyboard.press('ArrowLeft')
  assert.match(await page.locator('[role=tabpanel]:visible').textContent(),/test drive/)
  await reveal(page,'.mobile')
  for (let i=0;i<3;i++) {
    await page.locator('.device').nth(i).click()
    await page.waitForFunction(i=>document.querySelectorAll('video')[i].currentTime>0.08,i)
    assert.equal(await page.locator('video').evaluateAll(vids=>vids.filter(v=>!v.paused).length),1)
    assert.equal(await page.locator('video').nth(i).evaluate(v=>v.muted&&v.playsInline),true)
  }
  await page.locator('.device').last().click()
  assert.equal(await page.locator('video').last().evaluate(v=>v.paused),true)
  await page.locator('.device').last().click()
  await reveal(page,'footer')
  assert.equal(await page.locator('header').evaluate(h=>h.inert),true)
  assert.equal(await page.locator('video').last().evaluate(v=>v.paused),true)
  assert.deepEqual(await page.locator('footer a').evaluateAll(ls=>ls.map(l=>l.href)),await page.locator('header nav a').evaluateAll(ls=>ls.map(l=>l.href)))
  const cv=await page.request.get(url+'assets/raw/cv.pdf')
  assert(cv.ok())
  assert.equal((await cv.body()).toString('ascii',0,5),'%PDF-')
  await reveal(page,'.hero')
  assert.equal(await page.locator('header').evaluate(h=>h.inert),false)
  const images=await page.locator('img').evaluateAll(list=>list.filter(el=>!el.naturalWidth).map(el=>el.src))
  assert.deepEqual(images,[])
}
async function responsive(page) {
  for (const [width,height] of [[320,568],[390,844],[430,932],[600,900],[750,1024],[768,1024],[844,390],[1024,768],[1280,720],[1440,900],[1920,1080]]) {
    await page.setViewportSize({width,height})
    await reveal(page,'.hero')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),'Overflow at '+width)
    for (const item of ['.identity','header nav','.pager','#motion','.scroll-link']) {
      const box=await page.locator(item).boundingBox()
      assert(box.x>=0&&box.x+box.width<=width,item+' at '+width)
    }
    if(width<760) {
      await page.click('.scroll-link')
      await delay(page)
      const tv=await page.locator('.hub').boundingBox()
      const title=await page.locator('.gaming .work-copy').boundingBox()
      assert(tv.y>=title.y+title.height+15,'TV spacing at '+width)
      await reveal(page,'.rail')
      const scroll=()=>page.locator('.rail').evaluate(el=>el.scrollLeft)
      await page.click('#forward')
      await delay(page)
      assert((await scroll())>0,'Next app at '+width)
      await page.click('#back')
      await delay(page)
      assert((await scroll())<2,'Previous app at '+width)
    }
  }
}
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await open(browser,{reducedMotion:'reduce'})
  await exercise(page,true)
  console.log('WebGL, navigation, keyboard, tabs, all reels, contact handoff, CV OK')
  await responsive(page)
  console.log('Responsive layout and app navigation OK')
  await page.close()
  const animated=await open(browser)
  await animated.waitForSelector('#sculpture.ready')
  await animated.waitForFunction(()=>document.querySelector('#number').textContent==='02',null,{timeout:15000})
  await animated.click('#motion')
  await delay(animated)
  const progress=()=>animated.locator('.pager').evaluate(el=>el.style.getPropertyValue('--time'))
  const paused=await progress()
  await animated.waitForTimeout(400)
  assert.equal(await progress(),paused)
  await animated.click('#motion')
  await delay(animated)
  assert.notEqual(await progress(),paused)
  console.log('Autoplay, pause and resume OK')
} finally { await browser.close() }
const fallback=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
try {
  const page=await open(fallback,{reducedMotion:'reduce'})
  await exercise(page,false)
  console.log('No-WebGL fallback OK')
} finally {await fallback.close()}
assert.deepEqual(failures,[])

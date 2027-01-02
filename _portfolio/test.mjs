import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

const url = 'http://127.0.0.1:'+(process.env.PORT||4173)+'/'
const failures = []
async function open(browser, options={}) {
  const page=await browser.newPage({viewport:{width:1440,height:900},...options})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>failures.push(e.message))
  page.on('response',r=>{if(r.status()>=400) failures.push(r.status()+' '+r.url())})
  await page.goto(url)
  if (await page.locator('#camera-dialog[open]').count()) await page.click('#camera-close')
  return page
}
const delay = (page)=>page.waitForTimeout(150)
async function reveal(page,selector) {
  await page.locator(selector).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await delay(page)
}
const selected = page=>page.locator('#number').textContent()
async function checkModel(browser,name) {
  // Exercise the real model and pose code without a headset or a WebGL context.
  const page=await browser.newPage()
  const {outputFiles}=await build({entryPoints:['test-'+name+'.js'],bundle:true,write:false,
    loader:{'.glb':'binary'},format:'iife',globalName:'modelTest'})
  await page.route(url+name+'-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(url+name+'-test')
  await page.addScriptTag({content:outputFiles[0].text})
  await page.evaluate(()=>modelTest.check())
  await page.close()
}
async function checkLabelMarks(page,playState) {
  const marks=page.locator('.label .asterisk[aria-hidden="true"]')
  const states=await marks.evaluateAll(items=>items.map(el=>{
    const turn=el.getAnimations().find(a=>a.animationName==='block-turn')
    return turn ? [turn.playState,turn.effect.getTiming().duration] : null
  }))
  const expected=playState ? [playState,6000] : null
  assert.deepEqual(states,[expected,expected],'Design principle and About me icon motion')
}
async function checkScene(page,id,fallback,render3d) {
  if (render3d) await page.waitForSelector('#'+id+'.ready')
  const canvas=page.locator('#'+id)
  const visible=locator=>locator.evaluate(el=>{
    const style=getComputedStyle(el)
    return style.opacity==='1' && style.visibility==='visible'
  })
  assert.equal(await visible(canvas),render3d,id+' visibility')
  assert.equal(await visible(page.locator(fallback).first()),!render3d,id+' fallback')
  if (render3d) assert(await canvas.evaluate(el=>!!el.getContext('webgl2') && el.width>0 && el.height>0))
}

// A ready canvas can still have both hands outside the camera frustum.
// Sample the two microphone colors in the lower part of the final frame.
async function checkPlayers(page,width,height) {
  await page.setViewportSize({width,height})
  await reveal(page,'.game-stage')
  const stage=page.locator('#lounge')
  const rect=await stage.boundingBox()
  assert(rect.height<=height+1,'Whole TV stage fits '+width+'×'+height)
  const image=await stage.screenshot()
  const [blue,orange]=await page.evaluate(async src=>{
    const img=new Image()
    img.src='data:image/png;base64,'+src
    await img.decode()
    const ctx=new OffscreenCanvas(160,100).getContext('2d')
    ctx.drawImage(img,0,0,160,100)
    const rgba=ctx.getImageData(0,48,160,43).data
    let blue=0,orange=0
    for(let i=0;i<rgba.length;i+=4) {
      const x=i/4%160
      if(x<56 && rgba[i]<75 && rgba[i+1]>90 && rgba[i+2]>235) blue++
      if(x>104 && rgba[i]>240 && rgba[i+1]>90 && rgba[i+1]<185 && rgba[i+2]<76) orange++
    }
    return [blue,orange]
  },image.toString('base64'))
  assert(blue>26 && orange>26,'Both controllers at '+width+'×'+height)
}
async function exercise(page,render3d) {
  const brand = await page.locator('.identity strong, footer h2').evaluateAll(async titles => {
    const faces = await document.fonts.load('600 24px "Pixelify Sans"', 'Paper Lee')
    return faces.length > 0 && titles.length === 2 &&
      titles.every(title => getComputedStyle(title).fontFamily.startsWith('"Pixelify Sans"'))
  })
  assert(brand, 'Pixelify Sans loads for both nameplates')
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
  await checkScene(page,'lounge','.players',render3d)
  assert.equal(await page.locator('.tv-flash').evaluate(el=>getComputedStyle(el).opacity),'0')
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.player>img')).every(img=>img.naturalWidth>0 && img.clientHeight>0))
  const hub = await page.locator('.hub').boundingBox()
  assert(hub.y>60 && hub.y+hub.height<=900)
  await reveal(page,'.xr')
  await checkScene(page,'headset','.vr-lab',render3d)
  await page.click('#tab-1')
  assert.equal(await page.locator('#tab-1').getAttribute('aria-selected'),'true')
  assert.match(await page.locator('[role=tabpanel]:visible').textContent(),/Dental/)
  assert.match(await page.locator('#visor').getAttribute('src'),/dental/)
  await page.keyboard.press('ArrowLeft')
  assert.match(await page.locator('[role=tabpanel]:visible').textContent(),/test drive/)
  await reveal(page,'.mobile')
  await checkScene(page,'phones','.device video',render3d)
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
async function checkCameraPrompt(browser) {
  const page=await browser.newPage({viewport:{width:320,height:568}})
  page.on('pageerror',error=>failures.push(error.message))
  await page.addInitScript(()=>{
    window.cameraRequests=0
    navigator.mediaDevices.getUserMedia=async ()=>{
      window.cameraRequests++
      throw new DOMException('Blocked','NotAllowedError')
    }
  })
  await page.goto(url)
  const dialog=page.locator('#camera-dialog')
  const remember=page.locator('#camera-remember')
  const trigger=page.locator('#tracking')
  await dialog.waitFor()
  assert(!await remember.isChecked())
  assert(await dialog.evaluate(el=>el.contains(document.activeElement) && el.scrollWidth===el.clientWidth))
  assert(await dialog.evaluate(el=>{
    const panel=getComputedStyle(el)
    const backdrop=getComputedStyle(el,'::backdrop')
    return el.offsetWidth<innerWidth && el.offsetHeight<innerHeight && panel.boxShadow!=='none' &&
      backdrop.backgroundColor==='rgba(0, 0, 0, 0)' && backdrop.backgroundImage==='none' && backdrop.backdropFilter==='none'
  }),'Only the panel casts a shadow, with no fullscreen shade or blur')
  assert(await page.locator('.landscape').evaluate(el=>el.getAnimations().length>0))
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'camera-close')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#tracking.highlight')
  assert(await trigger.evaluate(el=>el===document.activeElement))
  assert.equal(await page.evaluate(()=>window.cameraRequests),0)
  await page.reload()
  await dialog.waitFor()
  await remember.check()
  await page.click('#camera-close')
  await page.reload()
  assert(!await dialog.evaluate(el=>el.open))
  assert.equal(await page.evaluate(()=>window.cameraRequests),0)
  await page.emulateMedia({reducedMotion:'reduce'})
  await trigger.click()
  assert(await remember.isChecked())
  assert(await page.locator('.landscape').evaluate(el=>!el.getAnimations().length))
  await remember.uncheck()
  await page.setViewportSize({width:568,height:320})
  await page.click('#camera-start')
  await page.waitForSelector('#camera-error:not(:empty)')
  assert.match(await page.locator('#camera-error').textContent(),/Allow/)
  for (const [width,height] of [[568,320],[844,390],[932,430]]) {
    await page.setViewportSize({width,height})
    assert(await dialog.evaluate(el=>el.scrollHeight===el.clientHeight),'Camera error fits '+width+'×'+height)
  }
  assert.equal(await page.evaluate(()=>window.cameraRequests),1)
  await page.reload()
  await dialog.waitFor()
  assert.equal(await page.evaluate(()=>window.cameraRequests),0)
  await page.evaluate(()=>localStorage.setItem('portfolio.headTracking','on'))
  await page.reload()
  await page.waitForSelector('#camera-error:not(:empty)')
  assert.equal(await page.evaluate(()=>window.cameraRequests),1)
  await page.reload()
  await dialog.waitFor()
  assert.equal(await page.evaluate(()=>window.cameraRequests),0,'Do not repeat failed automatic camera requests')
  await page.close()
}
async function checkImmersiveEntry(browser) {
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(8000)
  page.on('pageerror',error=>failures.push(error.message))
  // Hold the support check open to catch a flash of the desktop hint in VR.
  await page.addInitScript(()=>{
    const xr=new EventTarget()
    xr.isSessionSupported=mode=>new Promise(resolve=>{
      if (mode==='immersive-vr') window.resolveVR=resolve
    })
    Object.defineProperty(navigator,'xr',{value:xr})
  })
  await page.goto(url)
  await page.click('#camera-close')
  const hint=page.locator('.xr-hint')
  const entry=page.locator('#xr-enter')
  const setSupport=async supported=>page.evaluate(value=>{
    navigator.xr.dispatchEvent(new Event('devicechange'))
    window.resolveVR(value)
  },supported)
  await page.waitForFunction(()=>window.resolveVR)
  assert(await hint.isHidden() && await entry.isHidden())
  await page.evaluate(()=>window.resolveVR(true))
  await entry.waitFor()
  assert(await hint.isHidden())
  await page.setViewportSize({width:320,height:568})
  await page.locator('#tracking').click({trial:true})
  assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
  await page.setViewportSize({width:1280,height:720})
  await setSupport(false)
  await hint.waitFor()
  assert(await entry.isHidden())
  await page.getByRole('button',{name:'Dismiss VR headset note'}).press('Enter')
  assert(await hint.isHidden())
  await page.reload()
  await page.click('#camera-close')
  await page.waitForFunction(()=>window.resolveVR)
  await page.evaluate(()=>window.resolveVR(false))
  assert(await hint.isHidden())
  await setSupport(true)
  await entry.waitFor()
  assert(await hint.isHidden())
  await page.close()
}
async function responsive(page) {
  for (const [width,height] of [[320,568],[390,844],[430,932],[600,900],[750,1024],[768,1024],[844,390],[1024,768],[1280,720],[1440,900],[1920,1080]]) {
    await page.setViewportSize({width,height})
    await reveal(page,'.hero')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),'Overflow at '+width)
    const hint=await page.locator('.xr-hint').boundingBox()
    assert.equal(!!hint,width>=760,'Desktop headset note at '+width)
    if (hint) {
      assert(hint.x>=0 && hint.x+hint.width<=width && hint.y>=0 && hint.y+hint.height<=height)
      const close=page.locator('.xr-hint button')
      await close.click({trial:true})
    }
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
  await checkModel(browser,'lamp')
  console.log('Controller grip, finger poses, rigid lamp, pointer and fallback OK')
  await checkModel(browser,'arcade')
  console.log('VR cabinets, curved displays, image orientation and walking boundaries OK')
  await checkCameraPrompt(browser)
  console.log('Head tracking welcome, dismissal, remembered choice and camera denial OK')
  await checkImmersiveEntry(browser)
  const page=await open(browser,{reducedMotion:'reduce'})
  assert.equal(await page.locator('.label use[href="#i-big-blocks"]').count(),2)
  assert.equal(await page.locator('#i-big-blocks path').count(),5)
  await checkLabelMarks(page,null)
  await exercise(page,true)
  console.log('WebGL, navigation, keyboard, tabs, all reels, contact handoff, CV OK')
  await responsive(page)
  console.log('Responsive layout and app navigation OK')
  for (const size of [[1440,900],[390,844],[667,375],[844,390],[2560,1080]]) await checkPlayers(page,...size)
  console.log('Visible 3D controllers on portrait, landscape and wide displays OK')
  await page.close()
  const animated=await open(browser)
  await animated.waitForSelector('#sculpture.ready')
  await animated.waitForFunction(()=>document.querySelector('#number').textContent==='02',null,{timeout:15000})
  await animated.click('#motion')
  await delay(animated)
  await checkLabelMarks(animated,'paused')
  const progress=()=>animated.locator('.pager').evaluate(el=>el.style.getPropertyValue('--time'))
  const paused=await progress()
  await animated.waitForTimeout(400)
  assert.equal(await progress(),paused)
  await animated.click('#motion')
  await delay(animated)
  await checkLabelMarks(animated,'running')
  assert.notEqual(await progress(),paused)
  console.log('Autoplay, pause and resume OK')
  const stage=animated.locator('.gaming')
  for (const offset of [-.55,0,-.55]) {
    await stage.evaluate((el,offset)=>scrollTo({top:el.offsetTop+innerHeight*offset,behavior:'instant'}),offset)
    await delay(animated)
    await checkScene(animated,'lounge','.players',true)
    const phase=await stage.evaluate(el=>['--tv-light','--player-one','--player-two'].map(p=>Number(el.style.getPropertyValue(p))))
    assert.deepEqual(phase,offset<0?[0,1,1]:[1,0,0])
  }
  console.log('TV assembly and reversal OK')
  async function sample(section, top, property) {
    await section.evaluate((el,top)=>{
      scrollTo({top:scrollY+el.getBoundingClientRect().top-innerHeight*top,behavior:'instant'})
    },top)
    await delay(animated)
    return section.evaluate((el,property)=>Number(el.style.getPropertyValue(property)),property)
  }
  const shine=top=>sample(stage,top,'--tv-flash')
  assert.equal(await shine(.39),0)
  const peak=await shine(.33)
  assert(peak>.9)
  await animated.waitForTimeout(600)
  assert.equal(await shine(.33),peak,'Shine holds while scrolling is paused')
  const falling=await shine(.28)
  assert(falling>0 && falling<peak)
  assert.equal(await shine(.19),0)
  assert.equal(await shine(.28),falling,'Shine follows reverse scrolling')
  const lab=top=>sample(animated.locator('.xr'),top,'--room')
  assert.equal(await lab(.6),0)
  const entering=await lab(.15)
  const pinned=await lab(0)
  assert(entering>0 && entering<pinned && pinned<1,'VR pullback starts before the section pins')
  assert.equal(await lab(-.54),1)
  assert.equal(await lab(.15),entering)
  console.log('Scroll-controlled TV shine and earlier VR pullback OK')
} finally { await browser.close() }
const fallback=await chromium.launch({channel:'chrome',args:['--disable-webgl']})
try {
  const page=await open(fallback,{reducedMotion:'reduce'})
  await exercise(page,false)
  await page.setViewportSize({width:844,height:390})
  await reveal(page,'.game-stage')
  const tv=await page.locator('.hub').boundingBox()
  assert(tv.y>(await page.locator('header').boundingBox()).height && tv.y+tv.height<390)
  console.log('No-WebGL fallback OK')
} finally {await fallback.close()}
assert.deepEqual(failures,[])

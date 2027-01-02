import {headTracking} from './tracking'
import content from '../content.json'

const {mobile, principles, xr} = content

const one = <T extends HTMLElement = HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
const all = <T extends HTMLElement = HTMLElement>(selector:string)=>Array.from(document.querySelectorAll<T>(selector))
const prefix = '/assets/portfolio/'
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(max-width: 759px)')
const hero = one('.hero')
const gaming = one('.gaming')
const vr = one('.xr')
const header = one('header')
const cameraDialog = one<HTMLDialogElement>('#camera-dialog')
const trackingButton = one('#tracking')
const contacts = one('footer nav')
const formCanvas = one<HTMLCanvasElement>('#sculpture')
const loungeCanvas = one<HTMLCanvasElement>('#lounge')
const headsetCanvas = one<HTMLCanvasElement>('#headset')
const phonesCanvas = one<HTMLCanvasElement>('#phones')
const quotes = all('.quote')
const pause = one('#motion')
const pager = one('.pager')
const dots = all('.dot')
const tabs = all('[role=tab]')
const posters = all('[role=tabpanel]')
const rail = one('.rail')
const articles = all('article')
const devices = all('.device')
const videos = all<HTMLVideoElement>('video')
const back = one<HTMLButtonElement>('#back')
const forward = one<HTMLButtonElement>('#forward')

type Form = Parameters<typeof import('./sculpture').sculpture>[1]
let sculpture: ReturnType<typeof import('./sculpture').sculpture> | undefined
let headset: Awaited<ReturnType<typeof import('./headset').headset>> | undefined
let lounge: Awaited<ReturnType<typeof import('./lounge').lounge>> | undefined
let phones: Awaited<ReturnType<typeof import('./phones').phones>> | undefined
const state = {principle:0,experience:0,stopped:motion.matches}
const period = 9000
let elapsed = 0, last = 0, ticker = 0, heroVisible = true, hover = false, focused = false
let immersiveActive = false
let tracking = false
let trackingControls: ReturnType<typeof headTracking> | undefined

function setupTracking() {
  const scenes = new Map<Element,()=>{view(x:number,y:number,z:number):void} | undefined>([
    [formCanvas, ()=>sculpture], [loungeCanvas, ()=>lounge],
    [headsetCanvas, ()=>headset], [phonesCanvas, ()=>phones],
  ] as const)
  const visible = new Set<Element>()
  let eye = {x:0,y:0,z:0}
  const observer = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (entry.isIntersecting) {
        visible.add(entry.target)
        scenes.get(entry.target)?.()?.view(eye.x,eye.y,eye.z)
      } else visible.delete(entry.target)
    }
  })
  scenes.forEach((_,canvas)=>observer.observe(canvas))
  trackingControls = headTracking(active=>{
    tracking = active
    sculpture?.point(0,0)
    requestLayout()
  },pose=>{
    eye = pose
    for (const [canvas,scene] of scenes) {
      if (!tracking || visible.has(canvas)) scene()?.view(eye.x,eye.y,eye.z)
    }
  })
}

// Input actions are shared between click, touch and keyboard paths.
function selectPrinciple(index:number) {
  index = (index+principles.length)%principles.length
  state.principle = index
  elapsed = 0
  const principle = principles[index]
  dots.forEach((dot,i)=>{
    dot.setAttribute('aria-current',String(index===i))
    quotes[i].setAttribute('aria-hidden',String(index!==i))
  })
  one('#number').textContent = String(index+1).padStart(2,'0')
  one<HTMLImageElement>('#placeholder').src = prefix+principle.poster
  sculpture?.select(principle.id as Form,!motion.matches)
  updateTimer()
}
function updateTimer() {
  // A full ring represents the time remaining.
  pager.style.setProperty('--time',String(elapsed/period))
}
function tick(time:number) {
  elapsed += Math.max(0,time-last)
  last = time
  if (elapsed>=period) selectPrinciple(state.principle+1)
  updateTimer()
  ticker = requestAnimationFrame(tick)
}
function updateMotion() {
  const running = !document.hidden && !cameraDialog.open && !immersiveActive && heroVisible && !state.stopped
  sculpture?.run(running)
  cancelAnimationFrame(ticker)
  if (running && !hover && !focused) {
    last = performance.now()
    ticker = requestAnimationFrame(tick)
  }
  pause.classList.toggle('stopped',state.stopped)
  pause.setAttribute('aria-label',state.stopped?'Play animation':'Pause animation')
}
function chooseExperience(index:number) {
  state.experience = index
  tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-selected',String(i===index))
    tab.tabIndex = i===index?0:-1
    posters[i].hidden = i!==index
  })
  const project = xr.experiences[index]
  const fallback = one<HTMLImageElement>('#visor')
  const world = one<HTMLImageElement>('#vr-world')
  world.alt = project.alt
  world.src = prefix+project.image
  fallback.src = prefix+project.poster
  headset?.select(index)
}
function pauseReels() {videos.forEach(video=>video.pause())}
async function toggleReel(index:number) {
  const video = videos[index]
  if (!video.paused) return video.pause()
  pauseReels()
  if (!video.hasAttribute('src')) video.src = prefix+mobile.projects[index].video
  try {
    await video.play()
  } catch(error) {
    if ((error as Error).name !== 'AbortError') {
      video.controls = true
      video.style.pointerEvents = 'auto'
      devices[index].classList.add('native-controls')
    }
  }
}

one('#prev').onclick = ()=>selectPrinciple(state.principle-1)
one('#next').onclick = ()=>selectPrinciple(state.principle+1)
dots.forEach((dot,i)=>dot.onclick=()=>selectPrinciple(i))
pager.onkeydown = event=>{
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
  event.preventDefault()
  selectPrinciple(event.key==='Home'?0:event.key==='End'?dots.length-1:state.principle+(event.key==='ArrowRight'?1:-1))
  dots[state.principle].focus({preventScroll:true})
}
pause.onclick = ()=>{state.stopped=!state.stopped;updateMotion()}
pager.onpointerenter = event=>{hover=event.pointerType==='mouse';updateMotion()}
pager.onpointerleave = ()=>{hover=false;updateMotion()}
pager.addEventListener('focusin',event=>{focused=(event.target as Element).matches(':focus-visible');updateMotion()})
pager.addEventListener('focusout',()=>{focused=false;updateMotion()})
hero.onpointermove = event=>{
  if (!tracking && event.pointerType !== 'touch') sculpture?.point(event.clientX/innerWidth*2-1,event.clientY/innerHeight*2-1)
}
hero.onpointerleave = ()=>sculpture?.point(0,0)
tabs.forEach((tab,i)=>{
  tab.onclick = ()=>chooseExperience(i)
  tab.onkeydown = event=>{
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
    event.preventDefault()
    const index = event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length
    chooseExperience(index)
    tabs[index].focus({preventScroll:true})
  }
})

videos.forEach((video,i)=>{
  const device = devices[i]
  const update = ()=>{
    device.classList.toggle('playing',!video.paused)
    device.setAttribute('aria-label',(video.paused?'Play ':'Pause ')+mobile.projects[i].name+' screen sequence')
  }
  device.onclick = ()=>{if (!video.controls) void toggleReel(i)}
  video.onplay = update
  video.onpause = update
  video.onended = ()=>{video.currentTime=0;update()}
})
const videoObserver = new IntersectionObserver(entries=>{
  for (const entry of entries) if (entry.intersectionRatio<.18) (entry.target as HTMLVideoElement).pause()
},{threshold:.18})
videos.forEach(v=>videoObserver.observe(v))
function railState() {
  back.disabled = rail.scrollLeft<2
  forward.disabled = rail.scrollWidth-rail.clientWidth-rail.scrollLeft<2
}
function stepRail(direction:number) {
  const step = articles[1].offsetLeft-articles[0].offsetLeft
  const current = rail.scrollLeft/step
  const target = direction>0?Math.floor(current+.05)+1:Math.ceil(current-.05)-1
  rail.scrollTo({left:step*target})
}
back.onclick = ()=>stepRail(-1)
forward.onclick = ()=>stepRail(1)
rail.onscroll = railState

function clamp(t:number){return Math.max(0,Math.min(1,t))}
function ease(t:number){return 1-(1-clamp(t))**3}
let scheduled = false
function layout(){
  scheduled = false
  const gameRect = gaming.getBoundingClientRect()
  const xrRect = vr.getBoundingClientRect()
  const appRect = rail.getBoundingClientRect()
  const contactRect = contacts.getBoundingClientRect()
  const end = contactRect.top < innerHeight - Math.min(120,contactRect.height*.5)
  const h = innerHeight
  header.classList.toggle('scrolled',scrollY>35)
  if (!header.contains(document.activeElement) || !document.activeElement?.matches(':focus-visible')) {
    const hide = end && !tracking && !cameraDialog.open && !trackingButton.classList.contains('highlight')
    header.classList.toggle('away',hide)
    header.inert = hide
    document.body.classList.toggle('links-in-header',!end)
  }
  if (gameRect.top<h && gameRect.bottom>0) {
    // Assemble as the room enters, leaving the sticky scroll for exploration.
    const revealDistance = h * .52
    const progress = motion.matches ? 1 : clamp(1 - gameRect.top / revealDistance)
    const settle = (start: number, end: number) => {
      const t = clamp((progress - start) / (end - start))
      return t * t * (3 - 2 * t)
    }
    const room = settle(0, .6)
    const screen = settle(.30, .67)
    // Peak just after the picture opens. Light and screen scrub together.
    const flash = settle(.30, .36) * (1 - settle(.36, .56)) ** 2
    const left = 1 - settle(.23, .82)
    const right = 1 - settle(.32, 1)
    gaming.style.setProperty('--room-scale', String(1.09 - room * .053))
    gaming.style.setProperty('--room-light', String(.59 + room * .41))
    gaming.style.setProperty('--tv-height', String(.025 + screen * .975))
    gaming.style.setProperty('--tv-light', String(screen))
    gaming.style.setProperty('--tv-flash', String(flash))
    gaming.style.setProperty('--player-one', String(left))
    gaming.style.setProperty('--player-two', String(right))
    lounge?.pose(room,screen,left,right,flash)
  }
  if (xrRect.top<h && xrRect.bottom>0) {
    // Begin as the section enters and reach the midpoint when it pins.
    const t = clamp(.5 - xrRect.top / (h * 1.08))
    const reveal = motion.matches ? 1 : t * t * (3 - 2 * t)
    // Align the full image to the poster's screen crop before the handoff.
    const fit = clamp(reveal / .25)
    vr.style.setProperty('--fallback-fit',String(fit * fit * (3 - 2 * fit)))
    vr.style.setProperty('--world',String(1 - clamp((reveal - .31) / .14)))
    vr.style.setProperty('--fallback-visor',String(clamp((reveal - .25) / .10)))
    vr.style.setProperty('--fallback-scale',String(1 + (1-reveal)**2 * 2.6))
    vr.style.setProperty('--room',String(clamp((reveal - .14) / .58)))
    vr.style.setProperty('--caption',String(clamp((reveal - .73) / .24)))
    vr.style.setProperty('--tab-rise',Math.round(reveal * 5) + 'svh')
    headset?.pose(reveal)
  }
  if (appRect.top<h+50 && appRect.bottom>0) {
    const progress = (h-appRect.top)/Math.min(h*.65,appRect.height*.88)
    const remainingByDevice = articles.map((item,i)=>{
      const remaining = motion.matches?0:1-ease((progress-i*.085)*1.2)
      const turn = phonesCanvas.classList.contains('ready')?0:remaining*(10+5*i)
      item.style.transform = remaining>.001
        ? `translateX(${remaining*(narrow.matches?65:235)}%) rotate(${turn}deg)`:''
      return remaining
    })
    phones?.layout(remainingByDevice)
  }
}
function requestLayout() {
  if (!scheduled) requestAnimationFrame(layout)
  scheduled = true
}
motion.onchange = ()=>{state.stopped=motion.matches;updateMotion();requestLayout()}
window.addEventListener('scroll',requestLayout,{passive:true})
window.addEventListener('resize',()=>{requestLayout();railState()})
header.addEventListener('focusout',requestLayout)
cameraDialog.addEventListener('toggle',()=>{
  updateMotion()
  requestLayout()
})
cameraDialog.addEventListener('close',updateMotion)
trackingButton.addEventListener('animationend',requestLayout)
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) pauseReels()
  updateMotion()
})
new IntersectionObserver(([entry])=>{heroVisible=entry.isIntersecting;updateMotion()}).observe(hero)

function setupImmersiveEntry() {
  const xrSystem = navigator.xr
  const hint = one('.xr-hint')
  const entry = one<HTMLButtonElement>('#xr-enter')
  const key = 'portfolio.xrHintDismissed'
  let dismissed = false
  try { dismissed = sessionStorage.getItem(key)==='1' } catch { /* Storage may be blocked. */ }
  one('.xr-hint button').onclick = () => {
    dismissed = true
    hint.hidden = true
    try { sessionStorage.setItem(key,'1') } catch { /* Keep this page dismissed. */ }
  }

  // Keep both hidden while support is unknown, including when a headset
  // connects or disconnects while the page is open.
  let check = 0
  let ready: Promise<void> | undefined
  async function refresh() {
    const current = ++check
    hint.hidden = entry.hidden = true
    const supported = xrSystem && isSecureContext && window.top===window &&
      await xrSystem.isSessionSupported('immersive-vr').catch(()=>false)
    if (current!==check) return
    if (!supported) {
      hint.hidden = dismissed
      return
    }
    ready ??= enableImmersiveEntry(xrSystem,entry)
    await ready
    if (current===check) entry.hidden = false
  }
  const update = () => { void refresh().catch(()=>{ ready = undefined }) }
  xrSystem?.addEventListener?.('devicechange',update)
  update()
}

async function enableImmersiveEntry(xrSystem: XRSystem, entry:HTMLButtonElement) {
  const [immersive, sculptures] = await Promise.all([
    import('./immersive'), import('./sculpture'),
  ])
  const status = one('.xr-status')
  const chapters = [
    ['Principles', hero], ['Gaming', gaming], ['VR', vr],
    ['Apps', one('.mobile')], ['About', one('footer')],
  ] as const
  entry.addEventListener('click', async () => {
    if (entry.getAttribute('aria-disabled') === 'true') return
    entry.setAttribute('aria-disabled','true')
    status.textContent = ''
    const returnScroll = scrollY
    const chapter = chapters.find(([, element]) => {
      const rect = element.getBoundingClientRect()
      return rect.top <= innerHeight / 2 && rect.bottom >= innerHeight / 2
    })?.[0] ?? 'Principles'
    let session: XRSession | undefined
    let contactId: string | undefined
    try {
      trackingControls?.stop()
      session = await xrSystem.requestSession('immersive-vr', {optionalFeatures:['local-floor']})
      immersiveActive = true
      pauseReels()
      updateMotion()
      const close = () => {
        immersiveActive = false
        entry.removeAttribute('aria-disabled')
        if (contactId) {
          const link = one<HTMLAnchorElement>('footer .contact.' + contactId)
          link.scrollIntoView({block:'center',behavior:'instant'})
          link.focus({preventScroll:true})
        } else {
          window.scrollTo({top:returnScroll,behavior:'instant'})
          requestAnimationFrame(() => {
            layout()
            if (!header.inert) entry.focus({preventScroll:true})
            else {
              const fallback = chapters.find(([id]) => id === chapter)![1]
              fallback.tabIndex = -1
              fallback.focus({preventScroll:true})
            }
          })
        }
        updateMotion()
      }
      session.addEventListener('end',close,{once:true})
      const activeSession = session
      await immersive.presentImmersive(activeSession,{
        content,
        factories:{sculpture:sculptures.createSpatialSculpture},
        onContact:id => {
          contactId = id
          void activeSession.end().catch(() => { contactId = undefined })
        },
      })
    } catch {
      await session?.end().catch(() => {})
      immersiveActive = false
      updateMotion()
      entry.removeAttribute('aria-disabled')
      status.textContent = 'Couldn’t start immersive view. Check your headset connection and try again.'
    }
  })
}

layout()
railState()
updateMotion()

// Progressive enhancement. Leave the matching poster visible on unsupported GPUs.
function lost(event:Event) {
  (event.target as HTMLCanvasElement).classList.remove('ready')
  requestLayout()
}
for (const canvas of [formCanvas,loungeCanvas,headsetCanvas,phonesCanvas]) {
  canvas.addEventListener('webglcontextlost',lost)
  canvas.addEventListener('webglcontextrestored',requestLayout)
}
function near(element: HTMLElement, load: () => Promise<void>) {
  const observer = new IntersectionObserver(([entry])=>{
    if (!entry.isIntersecting) return
    observer.disconnect()
    load().then(requestLayout).catch(error=>console.warn('Using static work preview',error))
  },{rootMargin:'550px'})
  observer.observe(element)
}
if ('WebGL2RenderingContext' in window && formCanvas.getContext('webgl2', {
  alpha:true,antialias:true,powerPreference:'low-power'
})) {
  if (isSecureContext && typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof HTMLDialogElement !== 'undefined') setupTracking()
  import('./sculpture').then(({sculpture:create})=>{
    sculpture = create(formCanvas,principles[state.principle].id as Form)
    updateMotion()
  }).catch(error=>console.warn('Using sculpture poster',error))
  near(gaming,async ()=>{
    const module = await import('./lounge')
    lounge = await module.lounge(loungeCanvas,prefix,content.gaming)
  })
  near(vr,async ()=>{
    const module = await import('./headset')
    headset = await module.headset(headsetCanvas,prefix,xr)
    headset.select(state.experience)
  })
  near(rail,async ()=>{
    const module = await import('./phones')
    phones = await module.phones(phonesCanvas,devices,videos)
  })
}
setupImmersiveEntry()

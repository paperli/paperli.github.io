type Pose = {x:number, y:number, z:number}
const neutral = ():Pose => ({x:0, y:0, z:0})
const axes = ['x','y','z'] as const
const limit = (v:number) => Math.max(-1, Math.min(1,v))

async function loadDetector() {
  const {FaceDetector,FilesetResolver} = await import('@mediapipe/tasks-vision')
  const root = '/assets/portfolio'
  return FaceDetector.createFromOptions(await FilesetResolver.forVisionTasks(root), {
    baseOptions:{modelAssetPath:root+'/blazeface.tflite',delegate:'CPU'},
    runningMode:'VIDEO', minDetectionConfidence:.65,
  })
}

export function headTracking(change:(active:boolean)=>void, view:(pose:Pose)=>void) {
  const button = document.querySelector<HTMLButtonElement>('#tracking')!
  const dialog = document.querySelector<HTMLDialogElement>('#camera-dialog')!
  const close = document.querySelector<HTMLButtonElement>('#camera-close')!
  const start = document.querySelector<HTMLButtonElement>('#camera-start')!
  const remember = document.querySelector<HTMLInputElement>('#camera-remember')!
  const error = document.querySelector('#camera-error')!
  const status = document.querySelector('#camera-status')!
  let session:AbortController | undefined

  const key = 'portfolio.headTracking'
  const revisionKey = key+'.revision'
  function read(name:string) {
    try { return localStorage.getItem(name) } catch { return null }
  }
  function preference() {
    const saved = read(key)
    return saved==='on' || saved==='off' ? saved : null
  }
  function save(choice:'on'|'off'|null) {
    try {
      if (choice) {
        localStorage.setItem(key,choice)
        // Reaffirming the same choice in another tab is a new decision too.
        localStorage.setItem(revisionKey,crypto.randomUUID())
      } else {
        localStorage.removeItem(key)
        localStorage.removeItem(revisionKey)
      }
    } catch { /* The current visit still works without storage. */ }
  }
  function show(message='') {
    button.classList.remove('highlight')
    error.textContent = message
    if (!message) remember.checked = preference()!==null
    dialog.showModal()
  }
  function dismiss() {
    dialog.close()
    button.focus({preventScroll:true})
    button.classList.add('highlight')
  }
  function decline() {
    save(remember.checked?'off':null)
    dismiss()
  }
  function label(active:boolean) {
    const text = active?'Stop camera':'Head tracking'
    button.querySelector('span')!.textContent = text
    button.setAttribute('aria-label',text)
    button.setAttribute('aria-haspopup',active?'false':'dialog')
    button.classList.toggle('recording',active)
    button.title = text
  }
  function announce(message:string) {
    if (message!==status.textContent) status.textContent = message
  }
  function stop() {
    announce('')
    if (!session) return
    session.abort()
    session = undefined
    label(false)
    change(false)
    view(neutral())
  }
  function stopByUser() {
    if (session && preference()==='on') save('off')
    stop()
  }
  async function begin(signal:AbortSignal,saveOnSuccess:boolean) {
    const previousChoice = preference()
    const revision = read(revisionKey)
    const unchanged = ()=>preference()===previousChoice && read(revisionKey)===revision
    const video = document.createElement('video')
    video.muted = video.playsInline = true
    let detector:Awaited<ReturnType<typeof loadDetector>> | undefined
    let frame = 0
    signal.addEventListener('abort',()=>{
      cancelAnimationFrame(frame)
      video.srcObject = null
      video.pause()
      detector?.close()
    },{once:true})
    function fail(message:string) {
      if (signal.aborted) return
      stop()
      if (previousChoice==='on' && unchanged()) save(null)
      if (!document.hidden) show(message)
    }
    try {
      announce('Allow camera access for head tracking')
      const stream = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:'user',width:{ideal:480},height:{ideal:360},frameRate:{ideal:20}},
        audio:false,
      })
      const release = ()=>stream.getTracks().forEach(track=>track.stop())
      if (signal.aborted) return release()
      const timeout = window.setTimeout(()=>fail('Camera startup took too long. Please try again.'),45000)
      signal.addEventListener('abort',()=>{
        clearTimeout(timeout)
        release()
      },{once:true})
      const track = stream.getVideoTracks()[0]
      track.onended = ()=>fail('The camera disconnected. Check your camera and try again.')
      announce('Loading head tracking…')
      video.srcObject = stream
      await video.play()
      if (signal.aborted) return
      detector = await loadDetector()
      clearTimeout(timeout)
      if (signal.aborted) return detector.close()
      // Permission and model loading can outlast a newer choice in another tab.
      if (saveOnSuccess && unchanged()) save('on')

      let center:Pose | undefined
      let target = neutral()
      const pose = neutral()
      let previous = performance.now(), seen = previous, sample = -Infinity, mediaTime = -1
      let aspect = 0, count = 0
      function reset() {
        center = undefined
        count = 0
        target = neutral()
        announce('Look at the screen to center')
      }
      reset()
      function follow(now:number) {
        if (signal.aborted) return
        // Only infer on fresh camera frames. Ease at display refresh rate.
        if (now-sample>=60 && video.readyState>=2 && video.currentTime!==mediaTime) {
          sample = now
          mediaTime = video.currentTime
          const ratio = video.videoWidth/video.videoHeight
          if (aspect!==ratio) { aspect = ratio; reset() }
          try {
            const faces = detector!.detectForVideo(video,now).detections
            const eyes = faces.sort((a,b)=>(b.boundingBox?.width||0)-(a.boundingBox?.width||0))[0]?.keypoints
            if (eyes?.length>=2) {
              const [a,b] = eyes
              // Normalize all distances by the neutral eye span. A selfie camera
              // sees the viewer's right on the left of the unmirrored frame.
              const point = {x:-(a.x+b.x)*ratio/2,y:-(a.y+b.y)/2,z:Math.hypot((a.x-b.x)*ratio,a.y-b.y)}
              if (point.z>.025) {
                seen = now
                if (count<5) {
                  center ??= point
                  count++
                  for (const k of axes) center[k] += (point[k]-center[k])/count
                  if (count===5) announce('')
                } else if (center) {
                  target = {
                    x:limit((point.x-center.x)/center.z*.86),
                    y:limit((point.y-center.y)/center.z*1.08),
                    z:limit((point.z/center.z-1)*3.1),
                  }
                  announce('')
                }
              }
            }
          } catch {
            return fail('Tracking was interrupted. Try restarting the camera.')
          }
        }
        if (now-seen>300) target = neutral()
        if (now-seen>1200) announce('Move into view to resume')
        if (now-seen>30000) return stop()
        const blend = 1-Math.exp(-Math.max(0,now-previous)/105)
        previous = now
        let moved = false
        for (const k of axes) {
          const delta = target[k]-pose[k]
          if (Math.abs(delta)>.004 || (!target[k] && pose[k])) {
            pose[k] += Math.abs(delta)<.004 ? delta : delta*blend
            moved = true
          }
        }
        if (moved) view(pose)
        frame = requestAnimationFrame(follow)
      }
      frame = requestAnimationFrame(follow)
    } catch (e) {
      fail((e as Error).name==='NotAllowedError'
        ? 'Camera access is off. Allow it in your browser’s site settings to try again.'
        : 'Couldn’t start head tracking. Check your camera and connection, then try again.')
    }
  }
  function activate(saveOnSuccess:boolean) {
    if (session) return
    session = new AbortController()
    label(true)
    change(true)
    void begin(session.signal,saveOnSuccess)
  }
  button.onclick = ()=>session ? stopByUser() : show()
  button.onanimationend = ()=>button.classList.remove('highlight')
  close.onclick = decline
  dialog.oncancel = event=>{
    event.preventDefault()
    decline()
  }
  start.onclick = ()=>{
    if (!remember.checked) save(null)
    dismiss()
    activate(remember.checked)
  }
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stop()})
  window.addEventListener('pagehide',stop)
  window.addEventListener('keydown',event=>{if (event.key==='Escape' && session) stopByUser()})
  label(false)
  button.hidden = false
  function welcome() {
    if (document.hidden) return
    document.removeEventListener('visibilitychange',welcome)
    const saved = preference()
    if (saved==='on') {
      remember.checked = true
      activate(false)
    } else if (!saved) show()
  }
  if (document.hidden) document.addEventListener('visibilitychange',welcome)
  else welcome()
  return {stop}
}

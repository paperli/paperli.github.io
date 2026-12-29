import {
  CanvasTexture, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, LinearFilter, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, Quaternion,
  Scene, Shape, ShapeGeometry, SRGBColorSpace, TextureLoader, Vector3, VideoTexture, WebGLRenderer,
} from 'three'
import {viewpoint} from './perspective'

// The phone is one unit wide. Its display has the exact aspect of the reels.
const height = 1 / .49
const screenWidth = .93
const screenHeight = screenWidth * 1120 / 540

function rounded(width: number, height: number, radius: number) {
  const x = width / 2, y = height / 2, r = radius
  return new Shape()
    .moveTo(-x + r, -y)
    .lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
    .lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
    .lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r)
    .lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
}

function shell(width: number, height: number, radius: number, depth: number, bevel: number) {
  const shape = rounded(width - 2 * bevel, height - 2 * bevel, radius - bevel)
  const geometry = new ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 4, curveSegments: 10,
  })
  geometry.center()
  return geometry
}

function displayGeometry() {
  const geometry = new ShapeGeometry(rounded(screenWidth, screenHeight, .137))
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, .5 + position.getX(i) / screenWidth, .5 + position.getY(i) / screenHeight)
  }
  return geometry
}

// Bake soft studio reflections into the machined rim and soft shadows into
// a single textured plane per device, avoiding an environment or shadow pass.
function studio() {
  const strip = document.createElement('canvas')
  strip.width = 4
  strip.height = 256
  const paint = strip.getContext('2d')!
  const bands = paint.createLinearGradient(0, 0, 0, 256)
  bands.addColorStop(0, '#fff7ee')
  bands.addColorStop(.09, '#998e8a')
  bands.addColorStop(.24, '#ffffff')
  bands.addColorStop(.56, '#a09a96')
  bands.addColorStop(.77, '#e6dfd9')
  bands.addColorStop(.93, '#96877c')
  bands.addColorStop(1, '#fff3dd')
  paint.fillStyle = bands
  paint.fillRect(0, 0, strip.width, strip.height)
  const reflection = new CanvasTexture(strip)
  reflection.colorSpace = SRGBColorSpace
  const frame = shell(1, height, .171, .125, .016)
  const positions = frame.getAttribute('position')
  const uv = frame.getAttribute('uv')
  for (let i = 0; i < positions.count; i++) {
    uv.setXY(i, .5, .5 + positions.getY(i) / height)
  }
  return {
    frame, reflection, bezel: shell(.976, height - .024, .16, .015, .005),
    glass: displayGeometry(), button: shell(.044, .17, .021, .018, .005),
    speaker: new ShapeGeometry(rounded(.185, .011, .005)),
  }
}

// One set of geometry per renderer. The same bezel, controls and glass are
// used by the scrolling rail and by the full-scale gallery installations.
export function phoneFactory() {
  const model = studio()
  const bezel = new MeshStandardMaterial({color: 0x0d0d11, roughness: .36})
  const grille = new MeshBasicMaterial({color: 0x07070a})
  return (display:MeshBasicMaterial,i:number)=>{
    const metal = new MeshStandardMaterial({
      map: model.reflection, color: [0xffdeab, 0xc9d5df, 0xffc6b7][i],
      metalness: .42, roughness: .29,
    })
    const body = new Group()
    // Rotate around the glass so the native play target stays centered.
    const frame = new Mesh(model.frame, metal)
    frame.position.z = -.077
    const surround = new Mesh(model.bezel, bezel)
    surround.position.z = -.008
    const speaker = new Mesh(model.speaker, grille)
    speaker.position.y = (height + screenHeight) / 4 - .008
    const screen = new Mesh(model.glass, display)
    body.add(frame, surround, speaker, screen)
    for (const [side, y, length] of [[1, .24, 1.45], [-1, .49, .88], [-1, .30, .88]]) {
      const button = new Mesh(model.button, metal)
      button.rotation.y = side * Math.PI / 2
      button.position.set(side * .504, y, -.077)
      button.scale.y = length
      body.add(button)
    }
    return {body,screen,frame}
  }
}

function studioShadow() {
  const shadow = document.createElement('canvas')
  shadow.width = 320
  shadow.height = 512
  const ctx = shadow.getContext('2d')!
  ctx.fillStyle = '#5c3525'
  // Draw the shape outside the texture and offset just its shadow into view.
  ctx.shadowOffsetX = shadow.width
  ctx.beginPath()
  ctx.roundRect(68 - shadow.width, 68, 184, 376, 32)
  ctx.shadowColor = '#5c352539'
  ctx.shadowBlur = 42
  ctx.shadowOffsetY = 16
  ctx.fill()
  ctx.shadowColor = '#40170931'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 6
  ctx.fill()
  const map = new CanvasTexture(shadow)
  map.colorSpace = SRGBColorSpace
  return {
    shade: new PlaneGeometry(shadow.width / 184, shadow.height / 184),
    shadeMaterial: new MeshBasicMaterial({map, transparent: true, depthWrite: false}),
  }
}

export async function phones(canvas: HTMLCanvasElement, devices: HTMLElement[], videos: HTMLVideoElement[]) {
  const loader = new TextureLoader()
  const posters = await Promise.all(videos.map(video => loader.loadAsync(video.poster)))
  const renderer = new WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'low-power'})
  const camera = new OrthographicCamera(0, 1, 0, -1, .1, 4000)
  const scene = new Scene()
  const key = new DirectionalLight(0xfff5e8, 2.7)
  key.position.set(-3, 5, 4)
  const rim = new DirectionalLight(0xe3efff, 3.5)
  rim.position.set(5, 3, -1)
  scene.add(new HemisphereLight(0xfffbf8, 0xbba795, 2.4), key, rim)
  const createPhone = phoneFactory()
  const model = studioShadow()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let remaining = devices.map(() => 0)
  const {eye,view} = viewpoint(schedule)
  const facing = new Quaternion()
  const center = new Vector3()
  const anchor = new Vector3()
  let pending = 0
  function schedule() {
    if (!pending) pending = requestAnimationFrame(draw)
  }

  const units = devices.map((device, i) => {
    const video = videos[i]
    const poster = posters[i]
    const reel = new VideoTexture(video)
    poster.colorSpace = reel.colorSpace = SRGBColorSpace
    poster.minFilter = LinearFilter
    poster.generateMipmaps = false
    const display = new MeshBasicMaterial({map: poster, toneMapped: false})
    const {body} = createPhone(display,i)
    const shadow = new Mesh(model.shade, model.shadeMaterial)
    scene.add(body, shadow)
    let hover = false
    device.addEventListener('pointerenter', event => { hover = event.pointerType === 'mouse'; schedule() })
    device.addEventListener('pointerleave', () => { hover = false; schedule() })
    new MutationObserver(schedule).observe(video, {attributes: true, attributeFilter: ['controls']})
    for (const event of ['loadeddata', 'playing', 'pause', 'seeked', 'ended', 'emptied']) {
      video.addEventListener(event, schedule)
    }
    // Keep frame uploads synchronized with the source, including when a reel
    // was already playing before the lazily loaded renderer became available.
    if ('requestVideoFrameCallback' in video) {
      const frame = () => { schedule(); video.requestVideoFrameCallback(frame) }
      video.requestVideoFrameCallback(frame)
    }
    let lift = 0
    return (viewport: DOMRect) => {
      body.visible = shadow.visible = !video.controls
      if (!body.visible) return
      const rect = device.getBoundingClientRect()
      const x = rect.left - viewport.left + rect.width / 2
      const y = viewport.top - rect.top - rect.height / 2
      const target = !motion.matches && (hover || !video.paused) ? 1 : 0
      lift += (target - lift) * .2
      if (motion.matches || Math.abs(target - lift) < .005) lift = target
      else schedule()
      const turn = motion.matches ? 0 : remaining[i]
      // Compose each display around its real play target. The center phone
      // floats slightly forward, with the two outer phones closer to the
      // backdrop. Settle the glass face-on when someone watches a reel.
      const depth = (i === 1 ? .26 : .12) * (1 - lift)
      body.scale.setScalar(rect.width * (1 + lift * .014 + eye.z * depth * .12))
      anchor.set(x,y,0).sub(center).applyQuaternion(camera.quaternion).add(center)
      body.position.copy(anchor)
      body.position.z += depth * rect.width
      body.rotation.set(
        -.075 * (1 - lift) + turn * .19,
        (.25 - i * .22) * (1 - lift) - turn * 1.15,
        (1 - i) * .032 * (1 - lift) - turn * (.18 + i * .07),
      )
      const roll = body.rotation.z
      const width = Math.cos(body.rotation.y)
      body.quaternion.premultiply(facing.identity().slerp(camera.quaternion, lift))
      shadow.position.copy(anchor)
      shadow.position.x += rect.width * .035
      shadow.position.y -= rect.width * (.025 + lift * .035)
      shadow.position.z -= rect.width * (.35 + .5 * turn)
      shadow.scale.set(rect.width * width, rect.width, 1)
      shadow.rotation.z = roll
      const map = video.readyState >= video.HAVE_CURRENT_DATA ? reel : poster
      if (map !== display.map) {
        if (map === reel) reel.needsUpdate = true
        display.map = map
        display.needsUpdate = true
      }
      if (!video.paused && !('requestVideoFrameCallback' in video)) schedule()
    }
  })

  function draw() {
    pending = 0
    const viewport = canvas.getBoundingClientRect()
    const {width, height} = viewport
    if (!width || !height || renderer.getContext().isContextLost()) return
    if (camera.right !== width / 2 || camera.bottom !== -height / 2) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(1800000 / (width * height))))
      renderer.setSize(width, height, false)
      camera.right = width / 2
      camera.left = -camera.right
      camera.bottom = -height / 2
      camera.top = -camera.bottom
      camera.updateProjectionMatrix()
    }
    camera.rotation.set(-eye.y * .10,eye.x * .16,0,'YXZ')
    center.set(width / 2,-height / 2,0)
    camera.position.copy(center)
    camera.translateZ(2000)
    units.forEach(update => update(viewport))
    renderer.render(scene, camera)
    if (!canvas.classList.contains('ready')) canvas.classList.add('ready')
  }

  const resize = new ResizeObserver(schedule)
  resize.observe(canvas)
  devices.forEach(device => resize.observe(device))
  devices[0].closest('.rail')!.addEventListener('scroll', schedule, {passive: true})
  canvas.addEventListener('webglcontextlost', () => canvas.classList.remove('ready'))
  canvas.addEventListener('webglcontextrestored', draw)
  motion.addEventListener('change', schedule)
  draw()
  return {
    view,
    layout(next: number[]) {
      if (next.some((value, i) => remaining[i] !== value)) {
        remaining = next
        // Called inside the page's animation frame, alongside the rail transform.
        cancelAnimationFrame(pending)
        draw()
      }
    },
  }
}

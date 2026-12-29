import {
  AdditiveBlending, Color, DirectionalLight, Group, HemisphereLight, ImageLoader, MathUtils, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, PointLight, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type content from '../content.json'
import {player} from './controllers'
import {block, furniture} from './furniture'
import {viewpoint, windowView} from './perspective'

const tvWidth = 3.6
const tvHeight = tvWidth * 9 / 16
const tvCenter = 2.06

// A thin white scan line with a cool halo. The two fainter highlights ride
// the leading edges as the image opens vertically inside the bezel.
function powerLight(glass: PlaneGeometry) {
  const material = new ShaderMaterial({
    uniforms: {flash: {value: 0}, opening: {value: 0}},
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      varying vec2 vPosition;
      void main() {
        vPosition = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vPosition;
      uniform float flash, opening;
      void main() {
        vec2 p = abs(vPosition);
        float core = exp2(-p.y * 105.0);
        float glow = exp2(-p.y * 12.0 - p.x * p.x * 2.3);
        float edge = exp2(-abs(p.y - opening) * 55.0);
        float spill = exp2(-p.y * 4.5 - p.x * p.x);
        vec3 light = vec3(1.0) * core + vec3(.62, .91, 1.35) * glow
                   + vec3(.22, .37, .63) * edge + vec3(.18, .12, .49) * spill;
        gl_FragColor = vec4(light, flash);
      }`,
  })
  const beam = new Mesh(glass, material)
  beam.position.z = .002
  return beam
}

// Use the display as the reference plane. All furnishings are in the same
// world space, with the two controllers closest to the seated viewer.
export async function createLounge(prefix: string, gaming: typeof content.gaming) {
  const [model,hub,logo] = await Promise.all([
    new GLTFLoader().loadAsync(prefix + gaming.controller),
    new TextureLoader().loadAsync(prefix + gaming.screen),
    new ImageLoader().loadAsync(prefix + 'weekend.svg'),
  ])
  hub.colorSpace = SRGBColorSpace
  const group = new Group()
  const set = furniture(group)
  const tv = new Group()
  group.add(tv)
  block(tv,[tvWidth+.105,tvHeight+.105,.135],[0,0,-.074],0x191528,.044)
  const picture = new Mesh(new PlaneGeometry(tvWidth,tvHeight),new MeshBasicMaterial({map:hub}))
  const beam = powerLight(picture.geometry)
  tv.add(picture,beam)
  const light = new PointLight(0xff982d,2,3.35)
  light.position.set(0,.45,.02)
  set.lamp.add(light)
  const players = [-1,1].map(side=>player(model.scene,logo,side))
  group.add(...players)

  function assemble(room: number, screen: number, portraitWidth = 0, flash = 0) {
    const entry = 1 - room
    const compact = portraitWidth > 0
    set.unit.position.y = -.91 * entry
    set.art.position.x = -2.89 - 1.84 * entry
    // On a phone the shelf rests over the TV, beside the section heading.
    const shelfScale = compact ? Math.min(.83, 390 / portraitWidth) : 1
    set.shelf.scale.setScalar(shelfScale)
    set.shelf.position.x = (compact ? 1.63 + .39 * shelfScale : 3.02) + 2 * entry
    set.shelf.position.y = compact ? 3.28 + 46 / portraitWidth : 2.04
    set.shelf.visible = !compact || portraitWidth >= 320
    set.plant.position.set((compact ? -2.34 : -3.1) - entry * 2.24, 0, compact ? .42 : .58)
    set.plant.scale.setScalar(compact ? 1.06 : 1.21)
    set.table.position.z = 2.36 + entry * 2.4
    set.seating.position.z = entry * 1.15
    set.seating.scale.set(compact ? .66 : 1,compact ? .86 : 1,1)
    set.lampLight.visible = set.shelf.visible
    set.lampLight.scale.setScalar(shelfScale)
    set.lampLight.position.x = set.shelf.position.x + set.lamp.position.x * shelfScale
    set.lampLight.position.y = set.shelf.position.y + .45 * shelfScale
    set.lampLight.material.opacity = room * .93
    set.halo.material.opacity = .09 + .78 * screen + .48 * flash * (1 - screen)
    tv.position.set(0,tvCenter + .44 * entry,-.32 * entry)
    tv.rotation.x = -.21 * entry
    picture.scale.y = .004 + screen * .996
    picture.material.color.setScalar(screen)
    beam.visible = flash > 0
    beam.material.uniforms.flash.value = flash
    beam.material.uniforms.opening.value = picture.scale.y
  }
  assemble(1,1)
  return {group,players,table:set.table,backdrop:set.backdrop,floor:set.floor,assemble}
}

export async function lounge(canvas: HTMLCanvasElement, prefix: string, gaming: typeof content.gaming) {
  const {group,players,assemble} = await createLounge(prefix,gaming)
  const renderer = new WebGLRenderer({canvas, antialias: true, powerPreference:'low-power'})
  const camera = new PerspectiveCamera(34, 1, .035, 32)
  const scene = new Scene()
  const landscape = matchMedia('(orientation:landscape) and (max-height:580px)')
  scene.background = new Color(0x211530)
  const key = new DirectionalLight(0xffecdc,2.13)
  key.position.set(-3,6,4)
  const rim = new DirectionalLight(0xbabaff,2.14)
  rim.position.set(4,3,-2)
  scene.add(group,key,rim,new HemisphereLight(0xfff8f5,0xc28a93,1.62))

  let room = 1, screen = 1, left = 0, right = 0, flash = 0
  const {eye,view} = viewpoint(draw)
  function draw() {
    const {clientWidth: w, clientHeight: h} = canvas
    if (!w || !h || renderer.getContext().isContextLost()) return
    const short = landscape.matches
    const aspect = w / h
    const compact = (w < 760 || aspect <= .85) && !short
    // Reframe in portrait: title above the TV and the controllers below.
    const width = compact ? Math.min(w * .843,h * .635) : Math.min(w * .511, h * .78)
    const bar = Math.min(116, Math.max(80, w * .07))
    const top = compact ? 201 + Math.max(0,w-450)*.11 : short ? Math.max(h * .18,72) : Math.max(h * .157,bar + 20)
    const center = (top + width * 9 / 32) / h
    const distance = 8 - (1 - room) * .64
    const viewWidth = tvWidth * w / width * distance / 8
    const viewHeight = viewWidth / aspect
    camera.position.set(0,tvCenter,distance)
    camera.fov = MathUtils.radToDeg(2 * Math.atan(viewHeight / (2 * distance)))
    camera.setViewOffset(w,h,0,h * (.5 - center),w,h)
    // Limit the baseline by the nearest sleeve, particularly on tall screens.
    const floorDepth = tvCenter * distance / (viewHeight * (1 - center))
    const nearDepth = Math.min(2.88, floorDepth * .81)
    const travel = nearDepth / (distance - nearDepth)
    // Focus between the hands and TV so the screen also moves against the hands.
    windowView(camera,distance * .74,eye.x * viewWidth * travel * (compact ? .105 : .12),
      eye.y * viewHeight * travel * .081,eye.z * nearDepth * .10)
    assemble(room,screen,compact ? w : 0,flash)

    players.forEach((body,i)=>{
      const side = i * 2 - 1
      const entry = i ? right : left
      const span = compact ? .247 : Math.min(.328, .584/aspect)
      const belowTV = h - top - width*9/16
      const size = compact ? Math.min(w*.55,belowTV*.72) : Math.min(w*.305,h*.474)
      const y = compact ? 1 - belowTV * .54 / h : .643
      // Keep the sleeves in front of the nearest visible point on the floor,
      // including tall phones where the lower edge sees well below the table.
      const depth = nearDepth * (1 - entry * .23)
      const scale = depth / distance
      body.visible = entry < 1
      body.position.set(
        side * (span + entry * .53) * viewWidth * scale,
        tvCenter + (center - y - entry * .43) * viewHeight * scale,
        distance - depth,
      )
      body.rotation.set(-.045 + entry * .37, -side * (.22 + .65*entry), -side * (.172 + entry * .4))
      body.scale.setScalar(size / h * viewHeight * scale)
    })
    renderer.render(scene,camera)
    canvas.classList.add('ready')
  }

  function resize() {
    const {clientWidth: w, clientHeight: h} = canvas
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(1650000 / (w*h))))
    renderer.setSize(w,h,false)
    draw()
  }
  new ResizeObserver(resize).observe(canvas)
  canvas.addEventListener('webglcontextrestored',resize)
  return {
    view,
    pose(nextRoom: number, nextScreen: number, nextLeft: number, nextRight: number, nextFlash: number) {
      if (room===nextRoom && screen===nextScreen && left===nextLeft && right===nextRight && flash===nextFlash) return
      room = nextRoom
      screen = nextScreen
      left = nextLeft
      right = nextRight
      flash = nextFlash
      draw()
    },
  }
}

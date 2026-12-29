import {
  DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, Shape,
  ShapeGeometry, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
} from 'three'
import type content from '../content.json'
import {createLab} from './lab'
import {viewpoint, windowView} from './perspective'

// Trace the same outline for each layer, including the opening for the nose.
function visorOutline(halfWidth: number, halfHeight: number, corner: number, notch: number, rise: number) {
  const shape = new Shape()
  const x = halfWidth
  const y = halfHeight
  shape.moveTo(-x + corner, y)
  shape.lineTo(x - corner, y)
  shape.quadraticCurveTo(x, y, x, y - corner)
  shape.lineTo(x, -y + corner)
  shape.quadraticCurveTo(x, -y, x - corner, -y)
  shape.lineTo(notch, -y)
  shape.bezierCurveTo(notch * .58, -y, notch * .48, -y + rise, 0, -y + rise)
  shape.bezierCurveTo(-notch * .48, -y + rise, -notch * .58, -y, -notch, -y)
  shape.lineTo(-x + corner, -y)
  shape.quadraticCurveTo(-x, -y, -x, -y + corner)
  shape.lineTo(-x, y - corner)
  shape.quadraticCurveTo(-x, y, -x + corner, y)
  return shape
}

function housingLayer(shape: Shape, depth: number, bevel: number, z: number, color: number) {
  const geometry = new ExtrudeGeometry(shape, {
    depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20,
  })
  const mesh = new Mesh(geometry, new MeshStandardMaterial({color, roughness: .36}))
  mesh.position.z = z
  return mesh
}

export function createVisor() {
  const object = new Group()
  object.add(
    housingLayer(visorOutline(1.69, .79, .38, .51, .41), .48, .065, .44, 0xe2e0db),
    housingLayer(visorOutline(1.63, .73, .32, .52, .44), .038, .034, .983, 0x201f22),
  )
  const width = 1.59
  const height = .69
  const geometry = new ShapeGeometry(visorOutline(width, height, .29, .53, .45), 24)
  const positions = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, .5 + positions.getX(i) / (2 * width), .5 - positions.getY(i) / (2 * height))
  }
  const display = new Mesh(geometry, new MeshBasicMaterial({toneMapped: false}))
  display.position.z = 1.062
  object.add(display)
  return {object, display}
}

export async function headset(canvas: HTMLCanvasElement, prefix: string, xr: typeof content.xr) {
  const loader = new TextureLoader()
  const maps = await Promise.all(xr.experiences.map(async experience => {
    const map = await loader.loadAsync(prefix + experience.image)
    map.colorSpace = SRGBColorSpace
    map.flipY = false
    return map
  }))
  const renderer = new WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'low-power'})
  const lab = createLab()
  renderer.autoClear = false
  const camera = new PerspectiveCamera(32, 1, .03, 100)
  const scene = new Scene()
  const key = new DirectionalLight(0xfff7ef, 2.3)
  key.position.set(-4, 7, 3)
  const rim = new DirectionalLight(0xddeeff, 3.5)
  rim.position.set(4, 2, -2)
  const {object, display} = createVisor()
  scene.add(object, new HemisphereLight(0xf0f4ff, 0x706271, 2), key, rim)
  const screen = display.material
  screen.map = maps[0]
  const viewport = {value: new Vector2(1, 1)}
  const imageAspect = {value: 4 / 3}
  const visorBlend = {value: 0}
  const visorOffset = {value: .31}

  // Start with the image projected into the camera frame. During the pullback
  // the same image settles into the curved display's own texture coordinates.
  screen.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {viewport, imageAspect, visorBlend, visorOffset})
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', `
        #include <map_pars_fragment>
        uniform vec2 viewport;
        uniform float imageAspect, visorBlend, visorOffset;
      `)
      .replace('#include <map_fragment>', `
        vec2 frame = gl_FragCoord.xy / viewport;
        frame.y = 1.0 - frame.y;
        float aspect = viewport.x / viewport.y;
        vec2 cover = min(vec2(aspect / imageAspect, imageAspect / aspect), 1.0);
        vec2 projectedUV = (frame - .5) * cover + .5;
        vec2 visorUV = vec2(vMapUv.x, vMapUv.y * .581 + visorOffset);
        diffuseColor *= texture2D(map, mix(projectedUV, visorUV, visorBlend));
      `)
  }
  let reveal = 0
  const {eye,view} = viewpoint(draw)

  function draw() {
    const {lerp, smoothstep, degToRad} = MathUtils
    const halfFov = Math.tan(degToRad(camera.fov / 2))
    const aspect = camera.aspect
    // Fill the frame at entry, then size the visor against both viewport axes.
    const closeHeight = Math.min(.35, 2.68 / aspect)
    const short = aspect > 1 && canvas.clientHeight <= 580
    // Keep both the project link and tabs clear of the shell in landscape.
    const heightBudget = short ? Math.max(.24, 1 - 213 / canvas.clientHeight) : .46
    const wideHeight = Math.max(3.68 / Math.min(.84 * aspect, .96), 1.74 / heightBudget)
    const visibleHeight = lerp(closeHeight, wideHeight, reveal)
    const tilt = Math.sin(Math.PI * reveal) * smoothstep(reveal, .16, .48)
    camera.position.set(0, 0, 1.07 + visibleHeight / (2 * halfFov))
    camera.updateProjectionMatrix()
    // Ease out of the full-screen projection before exposing the shell's
    // sides. The convergence plane sits just behind the floating headset.
    const strength = smoothstep(reveal,.20,.83)
    const x = eye.x * strength, y = eye.y * strength, z = eye.z * strength
    const depth = camera.position.z - 1.07
    windowView(camera,depth + .87,x * Math.min(1.38,depth * .18),
      y * Math.min(.74,depth * .10),z * depth * .042)
    object.position.y = -reveal * visibleHeight * (short ? .052 : .022)
    object.rotation.set(.115 * tilt, -.29 * tilt, -.10 * tilt)
    visorBlend.value = smoothstep(reveal, .035, .76)
    // Each camera has its own projection. Pulling the visor back can never
    // clip its geometry into the walls or benches of the room behind it.
    renderer.clear()
    if (reveal > 0) {
      lab.pose(aspect, reveal)
      windowView(lab.camera,4.6,x * Math.min(.56,aspect * .4),y * .30,z * .19)
      renderer.render(lab.scene, lab.camera)
      renderer.clearDepth()
    }
    renderer.render(scene, camera)
  }

  function resize() {
    const {clientWidth: width, clientHeight: height} = canvas
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(1400000 / (width * height))))
    renderer.setSize(width, height, false)
    renderer.getDrawingBufferSize(viewport.value)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
    if (!renderer.getContext().isContextLost()) canvas.classList.add('ready')
  }
  new ResizeObserver(resize).observe(canvas)
  canvas.addEventListener('webglcontextrestored',resize)

  return {
    view,
    select(index: number) {
      const map = maps[index]
      screen.map = map
      imageAspect.value = map.image.width / map.image.height
      visorOffset.value = xr.experiences[index].id === 'driving' ? .31 : .22
      draw()
    },
    pose(progress: number) {
      if (reveal === progress) return
      reveal = progress
      draw()
    },
  }
}

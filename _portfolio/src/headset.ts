import {
  DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Scene, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type content from '../content.json'

export async function headset(canvas: HTMLCanvasElement, prefix: string, xr: typeof content.xr) {
  const loader = new TextureLoader()
  const [model, maps] = await Promise.all([
    new GLTFLoader().loadAsync(prefix + xr.model),
    Promise.all(xr.experiences.map(async experience => {
      const map = await loader.loadAsync(prefix + experience.image)
      map.colorSpace = SRGBColorSpace
      map.flipY = false
      return map
    })),
  ])
  const renderer = new WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'low-power'})
  const camera = new PerspectiveCamera(32, 1, .03, 100)
  const scene = new Scene()
  const key = new DirectionalLight(0xfff7ef, 2.3)
  key.position.set(-4, 7, 3)
  const rim = new DirectionalLight(0xddeeff, 3.5)
  rim.position.set(4, 2, -2)
  const object = model.scene
  scene.add(object, new HemisphereLight(0xf0f4ff, 0x706271, 2), key, rim)

  const display = object.getObjectByName('Display') as Mesh
  const screen = new MeshBasicMaterial({map: maps[0], toneMapped: false})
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
  display.material = screen
  let reveal = 0

  function draw() {
    const {lerp, smoothstep, degToRad} = MathUtils
    const halfFov = Math.tan(degToRad(camera.fov / 2))
    const aspect = camera.aspect
    // Fill the frame at entry, then size the visor against both viewport axes.
    const closeHeight = Math.min(1.04, 2.48 / aspect)
    const wideHeight = Math.max(3.68 / Math.min(.84 * aspect, .96), 2.45)
    const visibleHeight = lerp(closeHeight, wideHeight, reveal)
    const rotation = smoothstep(reveal, .17, 1)
    camera.position.set(0, 0, 1.07 + visibleHeight / (2 * halfFov))
    camera.lookAt(0, -rotation * visibleHeight * .028, 0)
    object.rotation.set(.13 * rotation, -.27 * rotation, -.105 * rotation)
    visorBlend.value = smoothstep(reveal, .035, .76)
    renderer.render(scene, camera)
  }

  const resize = new ResizeObserver(() => {
    const {clientWidth: width, clientHeight: height} = canvas
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(1400000 / (width * height))))
    renderer.setSize(width, height, false)
    renderer.getDrawingBufferSize(viewport.value)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
    canvas.classList.add('ready')
  })
  resize.observe(canvas)

  return {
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

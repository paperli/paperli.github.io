import {
  AmbientLight, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, Line, Material, Texture,
  LineBasicMaterial, Matrix4, Mesh, Object3D, PerspectiveCamera, Raycaster, Scene,
  Vector3, WebGLRenderer,
} from 'three'
import {buildChapter, button, chapters, type Chapter, type SceneState, type Target} from './immersive-scenes'

type Factories = Parameters<typeof buildChapter>[4]
type EntryOptions = {
  state: SceneState
  factories: Factories
  content: Parameters<typeof buildChapter>[6]
  onContact: (id: string) => void
}

function releaseScene(scene: Scene) {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  scene.traverse(object => {
    if (!(object instanceof Mesh || object instanceof Line)) return
    geometries.add(object.geometry)
    const layers = Array.isArray(object.material) ? object.material : [object.material]
    layers.forEach(material => materials.add(material))
  })
  geometries.forEach(geometry => geometry.dispose())
  materials.forEach(material => {
    if ('map' in material && material.map instanceof Texture) material.map.dispose()
    material.dispose()
  })
}

export async function presentImmersive(session: XRSession, options: EntryOptions) {
  const canvas = document.createElement('canvas')
  canvas.className = 'xr-output'
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'})
  } catch (error) {
    canvas.remove()
    throw error
  }
  renderer.xr.enabled = true
  renderer.xr.setFramebufferScaleFactor(1.12)
  renderer.xr.setFoveation(.35)
  const scene = new Scene()
  scene.background = new Color(0x514b4d)
  const camera = new PerspectiveCamera(65, 1, .07, 36)
  const stage = new Group()
  scene.add(stage)
  const key = new DirectionalLight(0xffebe2, 1.87)
  key.position.set(-3, 5, 1)
  const rim = new DirectionalLight(0xadafff, .85)
  rim.position.set(4, 3, -3)
  scene.add(key, rim, new HemisphereLight(0xfff7ea, 0x7c6575, 1.6), new AmbientLight(0xffffff, .28))

  const library = new Map<Chapter, ReturnType<typeof buildChapter>>()
  const navigation: Target[] = []
  const state = options.state
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let current: ReturnType<typeof buildChapter>

  function show(chapter: Chapter) {
    if (current) {
      current.stop()
      current.group.visible = false
    }
    state.chapter = chapter
    let next = library.get(chapter)
    if (!next) {
      next = buildChapter(chapter, stage, state, options.onContact, options.factories, reduced, options.content)
      library.set(chapter, next)
    }
    current = next
    current.group.visible = true
  }

  const z = -2
  // Keep the navigation below the project labels, which sit farther away.
  const navPaint = chapters.map((chapter, i) =>
    button(stage, navigation, chapter, (i - 2) * .406, .70, z, .374,
      () => show(chapter), () => state.chapter === chapter))
  const leave = () => { void session.end().catch(() => {}) }
  navPaint.push(button(stage, navigation, 'Exit VR', 0, .485, z, .44, leave))
  const ray = new Raycaster()
  const orientation = new Matrix4()
  const hover = new Set<Mesh>()
  function targetFromRay(controller: Object3D) {
    controller.updateWorldMatrix(true, false)
    orientation.extractRotation(controller.matrixWorld)
    ray.ray.origin.setFromMatrixPosition(controller.matrixWorld)
    ray.ray.direction.set(0, 0, -1).applyMatrix4(orientation)
    const targets = [...navigation, ...current.targets]
    const [hit] = ray.intersectObjects(targets.map(target => target.surface), false)
    const target = targets.find(item => item.surface === hit?.object)
    return {target, distance: hit?.distance ?? 3.1}
  }
  const controllers = [0, 1].map(index => {
    const controller = renderer.xr.getController(index)
    const line = new Line(new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, -1)]),
      new LineBasicMaterial({color: 0xffded2, transparent: true, opacity: .8}))
    line.visible = false
    controller.add(line)
    scene.add(controller)
    let connected = false
    controller.addEventListener('connected', () => { connected = true })
    controller.addEventListener('disconnected', () => { connected = false; line.visible = false })
    controller.addEventListener('select', () => {
      if (connected && current) targetFromRay(controller).target?.action()
    })
    return () => {
      line.visible = connected && controller.visible
      if (!line.visible) return
      const {target, distance} = targetFromRay(controller)
      line.scale.z = distance
      if (target) hover.add(target.surface)
    }
  })

  function visibilityChanged() {
    if (session.visibilityState !== 'visible') current?.stop()
  }

  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    session.removeEventListener('visibilitychange', visibilityChanged)
    renderer.setAnimationLoop(null)
    library.forEach(chapter => chapter.stop())
    releaseScene(scene)
    library.forEach(chapter => chapter.release())
    renderer.dispose()
    canvas.remove()
  }

  try {
    const hasFloor = await session.requestReferenceSpace('local-floor').then(() => true, () => false)
    renderer.xr.setReferenceSpaceType(hasFloor ? 'local-floor' : 'local')
    if (!hasFloor) stage.position.y = -1.57
    show(state.chapter)
    await renderer.xr.setSession(session)
    session.addEventListener('end', dispose, {once: true})
    session.addEventListener('visibilitychange', visibilityChanged)
    renderer.setAnimationLoop(time => {
      stage.updateMatrixWorld(true)
      hover.clear()
      controllers.forEach(update => update())
      current.update(time)
      current.controls.forEach(paint => paint(hover))
      navPaint.forEach(paint => paint(hover))
      renderer.render(scene, camera)
    })
  } catch (error) {
    dispose()
    throw error
  }
}

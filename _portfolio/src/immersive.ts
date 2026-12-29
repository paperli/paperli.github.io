import {
  AmbientLight, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, Line, Material, Texture,
  Mesh, PerspectiveCamera, Raycaster, Scene, Vector3,
  WebGLRenderer,
} from 'three'
import {createHands} from './lamp'
import {createLocomotion} from './locomotion'
import {galleryMaterials, type Destination} from './gallery'
import {arrival, bounds, roomAt, rooms, sweep, tour, visibleRooms} from './floor-plan'
import {buildChapter, type Target} from './immersive-scenes'

type Factories = Parameters<typeof buildChapter>[3]
type EntryOptions = {
  factories: Factories
  content: Parameters<typeof buildChapter>[5]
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

  const materials = galleryMaterials()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const movement = createLocomotion(renderer.xr, reduced, sweep)
  movement.rig.add(camera)
  scene.add(movement.rig)
  let previousTime = 0
  let current = rooms.Gallery
  let ending = false
  function exit() {
    ending = true
    void session.end().catch(()=>{ ending = false })
  }
  function navigate(destination: Destination) {
    const room = rooms[destination]
    movement.reset(bounds,room.yaw,arrival(room))
  }

  const library = new Map(tour.map(id => [id,buildChapter(id,stage,options.onContact,
    options.factories,reduced,options.content,navigate,materials)]))
  const targets = new Map<Mesh, Target>()
  const surfaces: Mesh[] = []
  for (const room of library.values()) {
    surfaces.push(...room.blockers)
    for (const target of room.targets) {
      surfaces.push(target.surface)
      targets.set(target.surface,target)
    }
  }
  const ray = new Raycaster()
  ray.far = 7
  const hover = new Set<Mesh>()
  const hands = await createHands(renderer.xr,movement.rig,camera)
  function select(event:XRInputSourceEvent) {
    if (event.inputSource.handedness==='right' && !ending && !movement.pulling &&
        session.visibilityState==='visible') point(event.frame,true)
  }
  function point(frame:XRFrame,select:boolean,dt=0) {
    if (!hands.aim(ray,frame,dt)) return
    const panel = hands.pointWrist(ray)
    if (panel) {
      hands.update(panel.distance,panel.exit,true)
      if (select && panel.exit) exit()
      return
    }
    const [hit] = ray.intersectObjects(surfaces,false)
    const target = hit && targets.get(hit.object as Mesh)
    hands.update(hit?.distance ?? ray.far,!!target)
    if (target) {
      if (target.aim && hit.uv) target.aim.copy(hit.uv)
      hover.add(target.surface)
      if (select) target.action()
    }
    return hit?.distance ?? ray.far
  }

  function visibilityChanged() {
    movement.suspend()
    if (session.visibilityState !== 'visible') library.forEach(room=>room.stop())
  }

  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    session.removeEventListener('visibilitychange', visibilityChanged)
    session.removeEventListener('select',select)
    renderer.setAnimationLoop(null)
    library.forEach(chapter => chapter.stop())
    movement.dispose()
    releaseScene(scene)
    materials.release()
    library.forEach(chapter => chapter.release())
    renderer.dispose()
    canvas.remove()
  }

  try {
    const hasFloor = await session.requestReferenceSpace('local-floor').then(() => true, () => false)
    renderer.xr.setReferenceSpaceType(hasFloor ? 'local-floor' : 'local')
    if (!hasFloor) stage.position.y = -1.57
    movement.bindWorld(stage)
    navigate('Gallery')
    await renderer.xr.setSession(session)
    session.addEventListener('end', dispose, {once: true})
    session.addEventListener('visibilitychange', visibilityChanged)
    session.addEventListener('select',select)
    const forward = new Vector3()
    renderer.setAnimationLoop((time, frame) => {
      if (!frame || disposed) return
      const dt = Math.max(0,Math.min(.1,(time-previousTime)/1000))
      previousTime = time
      movement.update(time,frame)
      stage.updateMatrixWorld(true)
      hover.clear()
      const distance = point(frame,false,dt) ?? 0
      materials.gold.update(ray,distance,reduced ? 0 : time*.001)
      const room = roomAt(movement.head)
      if (room !== current) {
        library.get(current.id)!.stop()
        current = room
      }
      camera.getWorldDirection(forward)
      const visible = visibleRooms(room,movement.head,forward,movement.pulling)
      for (const [id,exhibit] of library) {
        exhibit.group.visible = visible.has(id)
        if (!exhibit.group.visible) continue
        exhibit.update(time)
        exhibit.locate(movement.head,forward)
        for (const paint of exhibit.controls) paint(hover,time,dt)
      }
      renderer.render(scene, camera)
    })
  } catch (error) {
    dispose()
    throw error
  }
}

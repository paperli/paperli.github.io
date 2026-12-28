import {
  CanvasTexture, CylinderGeometry, DirectionalLight, Group, HemisphereLight, LatheGeometry,
  MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  Scene, SRGBColorSpace, TorusGeometry, Vector2,
} from 'three'
import type {BufferGeometry, Material, Object3D} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// Paint the light falloff on the curved shell once. Only the furniture and
// architectural edges need per-pixel lighting during the camera move.
function finish(stops: [number, string][], paint?: (g: CanvasRenderingContext2D) => void, width = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = paint ? width : 8
  canvas.height = Math.min(width, 256)
  const g = canvas.getContext('2d')!
  g.scale(canvas.width, canvas.height)
  const gradient = g.createLinearGradient(0, 0, 0, 1)
  for (const [offset, color] of stops) gradient.addColorStop(offset, color)
  g.fillStyle = gradient
  g.fillRect(0, 0, 1, 1)
  paint?.(g)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new MeshBasicMaterial({map})
}

function place(parent: Object3D, geometry: BufferGeometry, material: Material, x: number, y: number, z: number) {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

export function createLab() {
  const scene = new Scene()
  const camera = new PerspectiveCamera(40, 1, .05, 25)
  const key = new DirectionalLight(0xfffaf1, 1.62)
  const fill = new DirectionalLight(0xe4efff, 1.18)
  key.position.set(-3, 7, 2)
  fill.position.set(4, 3, -1)
  scene.add(new HemisphereLight(0xfffdfa, 0x9f948a, 1.55), key, fill)

  const porcelain = new MeshStandardMaterial({color: 0xd2d0cc, roughness: .56})
  const nickel = new MeshStandardMaterial({color: 0xaaa9a7, metalness: .23, roughness: .42})
  const stone = new MeshStandardMaterial({color: 0x97938d, roughness: .82})
  const graphite = new MeshStandardMaterial({color: 0x59585b, roughness: .53})
  const glow = new MeshBasicMaterial({color: 0xfffcf2})
  const plane = new PlaneGeometry()
  const shadow = finish([[0, 'transparent']], g => {
    const shade = g.createRadialGradient(.5, .5, 0, .5, .5, .5)
    shade.addColorStop(0, '#201e21')
    shade.addColorStop(.46, '#201e217d')
    shade.addColorStop(1, '#201e2100')
    g.fillStyle = shade
    g.fillRect(0, 0, 1, 1)
  }, 128)
  shadow.transparent = true
  shadow.depthWrite = false
  function shade(parent: Object3D, x: number, y: number, z: number, width: number, depth: number, opacity: number) {
    const spot = place(parent, plane, shadow.clone(), x, y + .002, z)
    spot.material.opacity = opacity
    spot.rotation.x = -Math.PI / 2
    spot.scale.set(width, depth, 1)
    return spot
  }

  const shell = new Group()
  scene.add(shell)
  // Sweep vertical profiles around the room for a continuous rounded worktop,
  // recessed cabinetry and a cove light following the same ellipse.
  function arc(material: Material, points: [number, number][]) {
    const profile = points.map(([radius, height]) => new Vector2(radius, height))
    const geometry = new LatheGeometry(profile, 80, Math.PI / 2, Math.PI)
    place(shell, geometry, material, 0, 0, 3.5)
  }
  const panels = finish([
    [0, '#686564'], [.237, '#827c78'], [.30, '#a19b97'], [.48, '#b1aea9'],
    [.84, '#c1c0be'], [.98, '#cccac5'], [1, '#a7a6a4'],
  ], g => {
    for (const center of [.275, .41, .59, .725]) {
      g.save()
      g.translate(center, .93)
      g.scale(.103, .60)
      const pool = g.createRadialGradient(0, 0, .015, 0, 0, 1)
      pool.addColorStop(0, '#fffef49d')
      pool.addColorStop(1, '#fffef400')
      g.fillStyle = pool
      g.fillRect(-1, -1, 2, 2)
      g.restore()
    }
    for (const x of [.20, .32, .44, .56, .68, .8]) {
      g.fillStyle = '#403e3b1c'
      g.fillRect(x, 0, .0012, 1)
      g.fillStyle = '#fff2'
      g.fillRect(x + .0012, 0, .001, 1)
    }
  }, 1024)
  arc(panels, [[3.5, 3.31], [3.5, 0]])
  arc(porcelain, [[3.55, .86], [2.8, .86], [2.78, .855], [2.77, .84], [2.77, .8], [2.78, .79], [2.8, .785], [3.5, .785]])
  arc(graphite, [[2.92, .79], [2.92, .74]])
  arc(finish([[0, '#393639'], [.12, '#555250'], [.65, '#4c4947'], [1, '#262526']]), [[3.27, .78], [3.27, 0]])
  arc(porcelain, [[3.32, 3.3], [3.32, 3.26], [3.34, 3.24], [3.53, 3.24]])
  arc(glow, [[3.37, 3.24], [3.37, 3.224], [3.48, 3.224]])

  const ceiling = place(shell, plane, finish([[0, '#d2d1ce'], [1, '#a29f9d']]), 0, 3.3, 3.5)
  ceiling.rotation.x = Math.PI / 2
  ceiling.scale.set(8, 7, 1)
  const floor = place(shell, plane, finish([
    [0, '#393534'], [.13, '#6f6965'], [.28, '#b5aea9'], [.52, '#c1bdb9'], [1, '#aca8a3'],
  ]), 0, 0, 3.5)
  floor.rotation.x = -Math.PI / 2
  floor.scale.set(8, 7, 1)
  const visorShadow = shade(shell, 0, 0, 2.47, 3.86, 1.55, .48)

  // One set of shared meshes keeps the pair of workstations lightweight.
  function box(parent: Object3D, material: Material, w: number, h: number, d: number, x: number, y: number, z: number) {
    return place(parent, new RoundedBoxGeometry(w, h, d, 2, .026), material, x, y, z)
  }
  function disc(parent: Object3D, material: Material, radius: number, height: number, y: number) {
    return place(parent, new CylinderGeometry(radius, radius, height, 32), material, 0, y, 0)
  }
  const station = new Group()
  const glass = finish([[0, '#4f5055'], [.55, '#666466'], [1, '#7c7978']], g => {
    g.fillStyle = '#ffffff0b'
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(.39, 0)
    g.lineTo(.81, 1)
    g.lineTo(0, 1)
    g.fill()
  })
  box(station, nickel, .38, .024, .26, 0, .012, 0)
  box(station, nickel, .104, .34, .043, 0, .17, -.032)
  box(station, porcelain, .96, .563, .064, 0, .47, 0)
  box(station, glass, .926, .513, .012, 0, .485, .029)
  box(station, porcelain, .506, .024, .166, -.035, .012, .295)
  box(station, stone, .082, .038, .13, .312, .019, .275)
  shade(station, 0, 0, 0, 1.21, .78, .49)
  shade(station, 0, 0, .308, .76, .29, .36)

  const stool = new Group()
  disc(stool, nickel, .035, .47, .235)
  disc(stool, graphite, .058, .22, .12)
  const base = new LatheGeometry([
    new Vector2(.247, .001), new Vector2(.251, .008), new Vector2(.242, .021),
    new Vector2(.156, .026), new Vector2(.065, .04), new Vector2(.05, .054),
  ], 40)
  place(stool, base, nickel, 0, 0, 0)
  disc(stool, graphite, .181, .045, .452)
  const cushion = new LatheGeometry([
    new Vector2(0, .468), new Vector2(.207, .468), new Vector2(.242, .48),
    new Vector2(.258, .511), new Vector2(.258, .54), new Vector2(.239, .564),
    new Vector2(.188, .575), new Vector2(0, .58),
  ], 40)
  place(stool, cushion, porcelain, 0, 0, 0)
  place(stool, new TorusGeometry(.19, .013, 8, 40), nickel, 0, .17, 0).rotation.x = Math.PI / 2
  box(stool, nickel, .38, .018, .018, 0, .17, 0)
  shade(stool, 0, 0, 0, 1.38, 1.3, .43)
  shade(stool, 0, 0, 0, .80, .80, .88)

  const drawers = new Group()
  box(drawers, graphite, .458, .785, .59, 0, .39, 0)
  for (const y of [.19, .43, .67]) {
    box(drawers, stone, .465, .229, .632, 0, y, 0)
    box(drawers, nickel, .136, .012, .026, 0, y + .042, .318)
  }
  shade(drawers, 0, 0, .16, 1.25, 1.18, .61)
  shade(drawers, 0, 0, .07, .84, .93, .72)
  // A jointed task light breaks the symmetry of the lab benches.
  const lamp = new Group()
  disc(lamp, porcelain, .132, .025, .014)
  disc(lamp, graphite, .034, .086, .05)
  box(lamp, nickel, .025, .43, .025, .046, .28, 0).rotation.z = -.24
  box(lamp, nickel, .022, .366, .022, -.029, .616, 0).rotation.z = .84
  const hinge = disc(lamp, stone, .039, .047, .49)
  hinge.position.x = .095
  hinge.rotation.x = Math.PI / 2
  const hood = new Group()
  hood.position.set(-.168, .715, 0)
  hood.rotation.z = -.5
  place(hood, new CylinderGeometry(.073, .124, .13, 32), porcelain, 0, 0, 0)
  disc(hood, glow, .119, .017, -.068)
  disc(hood, nickel, .031, .035, .076)
  lamp.add(hood)
  shade(lamp, 0, 0, 0, .57, .48, .46)
  const cabinets = [drawers, drawers.clone()]
  const stations = [station, station.clone()]
  const stools = [stool, stool.clone()]
  scene.add(...stations, ...stools, ...cabinets, lamp)
  function pose(aspect: number, reveal: number) {
    // Recompose in portrait instead of cropping both workstations out.
    const width = 7.5 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * aspect
    const narrow = 1 - MathUtils.smoothstep(aspect, .58, 1.42)
    shell.scale.x = width * 1.05 / 3.5
    lamp.visible = aspect > 1.53
    lamp.position.set(-width * .55, .86, .963)
    lamp.scale.setScalar(Math.min(1, aspect * .65))
    visorShadow.position.z = 2.62 - narrow * 1.19
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1
      stations[i].position.set(side * width * (i === 0 ? .726 : .681), .86, i === 0 ? 1.45 : 1.31)
      stations[i].rotation.y = -side * (.78 + narrow * .18)
      stations[i].scale.setScalar(1 - narrow * .36)
      stools[i].position.set(side * width * (i === 0 ? .515 : .554), 0, i === 0 ? 2.42 : 2.57)
      stools[i].scale.setScalar(1 - narrow * .29)
      cabinets[i].position.set(side * width * (.581 + narrow * .112), 0, 1 + narrow * .4)
      cabinets[i].rotation.y = -side * (.52 + narrow * .27)
      cabinets[i].scale.x = 1 - narrow * .45
      cabinets[i].scale.z = 1 - narrow * .33
    }
    const travel = 1 - reveal
    camera.aspect = aspect
    camera.position.set(width * travel * .05, 1.16 + .08 * travel, 7.5 - .68 * travel)
    camera.lookAt(0, 1.16, 0)
    camera.updateProjectionMatrix()
  }
  return {scene, camera, pose}
}

import {
  BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Group, LatheGeometry, Mesh,
  MeshStandardMaterial, QuadraticBezierCurve3, SphereGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import {mergeGeometries, mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export function createPlant(): Group {
  const plant = new Group()
  const parts: BufferGeometry[] = []
  function add(geometry: BufferGeometry, color: number | Color) {
    const rgb = new Color(color)
    const colors = new Float32Array(3 * geometry.attributes.position.count)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    geometry.deleteAttribute('uv')
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    parts.push(geometry)
  }

  const profile = [
    [0, 0], [.18, 0], [.203, .006], [.217, .022], [.224, .046],
    [.26, .385], [.263, .394], [.275, .403], [.278, .413],
    [.278, .446], [.273, .458], [.263, .464], [.244, .464],
    [.235, .455], [.23, .387], [0, .387],
  ]
  add(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 28), 0xe58d63)
  add(new SphereGeometry(1, 24, 6).scale(.237, .025, .237).translate(0, .407, 0), 0x674333)

  // Bend a closed, plump blade around its midrib. Vary the roll of each leaf
  // so the silhouettes and the green highlights stay distinct from the sofa.
  function leaf(base: Point, curve: Point, end: Point, width: number, roll: number, color: number) {
    const start = new Vector3(...base)
    const control = new Vector3(...curve)
    const spine = new QuadraticBezierCurve3(start, control, new Vector3(...end))
    const root = new Vector3(start.x * .4, .4, start.z * .4)
    const elbow = start.clone().lerp(control, -.32)
    add(new TubeGeometry(new QuadraticBezierCurve3(root, elbow, spine.getPoint(.03)), 7, .012, 6), 0x507959)

    const rib: Vector3[] = []
    const blade = new SphereGeometry(1, 12, 14)
    const pos = blade.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), t = .5 + .5 * pos.getY(i)
      const tangent = spine.getTangent(t)
      const side = tangent.clone().cross(new Vector3(0, 0, 1)).normalize()
        .applyAxisAngle(tangent, roll * (.5 + t))
      const normal = side.clone().cross(tangent)
      const p = spine.getPoint(t)
        .addScaledVector(side, width * x * (.8 + .4 * t))
        .addScaledVector(normal, width * (.24 * z - .28 * x * x))
      if (Math.abs(x) < .001 && z > .1 && t < .71) rib.push(p)
      pos.setXYZ(i, p.x, p.y, p.z)
    }
    blade.deleteAttribute('normal')
    blade.deleteAttribute('uv')
    const smooth = mergeVertices(blade)
    smooth.computeVertexNormals()
    add(smooth, color)
    add(new TubeGeometry(new CatmullRomCurve3(rib), 8, .003, 4), new Color(color).lerp(new Color(0xc4dc89), .29))
  }

  leaf([.04, 1.38, -.08], [.02, 1.89, -.14], [.17, 2.1, -.18], .15, .42, 0x659a6a)
  leaf([-.07, 1.26, -.02], [-.15, 1.78, -.12], [-.46, 1.86, -.1], .16, -.32, 0x377b62)
  leaf([.13, 1.12, .02], [.27, 1.62, .02], [.54, 1.61, -.07], .16, .33, 0x33765f)
  leaf([-.18, 1.03, .01], [-.33, 1.42, .09], [-.56, 1.36, .05], .14, .12, 0x5c966c)
  leaf([-.01, 1, .11], [-.07, 1.45, .21], [.04, 1.71, .27], .14, -.48, 0x7ea871)
  leaf([.11, .84, .13], [.28, 1.28, .16], [.51, 1.11, .28], .13, .5, 0x639965)
  leaf([-.09, .74, .14], [-.2, 1.12, .29], [-.48, .91, .25], .13, -.48, 0x32745d)
  leaf([.02, .68, .18], [.12, .96, .38], [.28, .76, .46], .12, .58, 0x477e57)

  const material = new MeshStandardMaterial({vertexColors: true, roughness: .74})
  plant.add(new Mesh(mergeGeometries(parts), material))
  return plant
}

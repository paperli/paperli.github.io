import {
  BoxGeometry, Material, Mesh, Object3D, PlaneGeometry, ShaderChunk,
  Vector2, Vector3, Vector4,
} from 'three'

// Tempest's primary drag is already in the camera rig. Add only its peripheral
// residual, in shared world coordinates, before projecting into either eye.
const field = `
uniform vec2 travelOrigin;
uniform vec4 travelAxis; // normalized XZ, resolved distance, residual in metres
#ifdef RIGID_TRAVEL
uniform vec2 travelAnchor;
#endif
vec4 travelView(vec4 point) {
  if (travelAxis.w <= 0.) return point;
  #ifdef RIGID_TRAVEL
  vec2 relative = travelAnchor - travelOrigin;
  #else
  vec2 relative = (cameraPosition + point.xyz * mat3(viewMatrix)).xz - travelOrigin;
  #endif
  float along = dot(relative, travelAxis.xy);
  float lateral = abs(dot(relative, vec2(-travelAxis.y, travelAxis.x)));
  float focus = smoothstep(-2. * travelAxis.z - 2., 0., along)
              * (1. - smoothstep(travelAxis.z + 12., travelAxis.z + 24., along))
              * (1. - smoothstep(2.5, 6., lateral));
  vec2 offset = travelAxis.xy * (travelAxis.w * (1. - focus));
  point.xyz += mat3(viewMatrix) * vec3(offset.x, 0., offset.y);
  return point;
}
`

// A four-corner wall cannot follow the same field as its inset prints. Add
// vertices to large flat spans only, preserving custom and imported geometry.
function subdivide(mesh: Mesh) {
  const shape = mesh.geometry
  const spans = (size: number) => size < .5 ? 1 : Math.ceil(size * 5)
  if (shape instanceof PlaneGeometry && shape.type === 'PlaneGeometry') {
    const {width, height, widthSegments, heightSegments} = shape.parameters
    if (widthSegments === 1 && heightSegments === 1 && Math.max(width, height) >= .5) {
      shape.copy(new PlaneGeometry(width, height, spans(width), spans(height)))
    }
  } else if (shape instanceof BoxGeometry && shape.type === 'BoxGeometry') {
    const {width, height, depth, widthSegments, heightSegments, depthSegments} = shape.parameters
    if (widthSegments === 1 && heightSegments === 1 && depthSegments === 1 && Math.max(width, depth) >= .5) {
      shape.copy(new BoxGeometry(width, height, depth, spans(width), 1, spans(depth)))
    }
  }
}

export function createTravelEffect(reduced: boolean) {
  const origin = new Vector2()
  const axis = new Vector4(0, 0, 0, 0)
  const uniforms = {travelOrigin: {value: origin}, travelAxis: {value: axis}}
  const materials = new Set<Material>()
  const nodes = new Set<Object3D>()
  const culled = new Set<Mesh>()
  const restore: Array<() => void> = []
  let expanded = false

  function prepare(material: Material, anchor?: Vector2) {
    if (materials.has(material)) return
    materials.add(material)
    const compile = material.onBeforeCompile
    const key = material.customProgramCacheKey
    const originalKey = key.call(material)
    material.customProgramCacheKey = () => originalKey + (anchor ? ':rigid-travel' : ':gallery-travel')
    material.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      if (anchor) shader.uniforms.travelAnchor = {value:anchor}
      // Expand Three's projection chunk after skinning/instancing. The print
      // shaders already project a view-space expression directly.
      shader.vertexShader = (anchor ? '#define RIGID_TRAVEL\n' : '') + field + shader.vertexShader
        .replace('#include <project_vertex>', ShaderChunk.project_vertex)
        .replace(/gl_Position\s*=\s*projectionMatrix\s*\*\s*([^;]+);/g,
          'gl_Position = projectionMatrix * travelView($1);')
    }
    material.needsUpdate = true
    restore.push(() => {
      material.customProgramCacheKey = key
      material.onBeforeCompile = compile
      material.needsUpdate = true
    })
  }

  function onChildAdded({child}: {child: Object3D}) {
    bindWorld(child)
  }

  function bindWorld(node: Object3D, anchor?: Vector2) {
    if (nodes.has(node)) return
    nodes.add(node)
    node.addEventListener('childadded', onChildAdded)
    // Sample the field once per static assembly. Its layered panels must
    // travel together even where the field bends sharply across a decal.
    if (node.userData.rigidTravel) {
      const {x,z} = node.getWorldPosition(new Vector3())
      anchor = new Vector2(x,z)
    }
    if (node instanceof Mesh) {
      if (!anchor) subdivide(node)
      if (node.frustumCulled) {
        culled.add(node)
        node.frustumCulled = !expanded
      }
      // Phone reels and headset previews swap materials while the scene runs.
      const before = node.onBeforeRender
      node.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
        before.call(this, renderer, scene, camera, geometry, material, group)
        prepare(material,anchor)
      }
      restore.push(() => { node.onBeforeRender = before })
    }
    for (const child of node.children) bindWorld(child,anchor)
  }

  function expandCulling(active: boolean) {
    if (expanded === active) return
    expanded = active
    for (const mesh of culled) mesh.frustumCulled = !active
  }

  const lag = new Vector3()
  const attenuation = reduced ? .18 : 1
  let duration = 0
  let elapsed = 0
  let strength = 0

  function clear() {
    axis.set(0, 0, 0, 0)
    lag.set(0, 0, 0)
    duration = 0
    expandCulling(false)
  }

  function pull(head: Vector3, delta: Vector3, pulled: number, held: boolean) {
    const distance = delta.length()
    if (distance < .0001) return clear()
    lag.set(0, 0, 0)
    origin.set(head.x, head.z)
    strength = distance * Math.min(1, pulled / .45) * attenuation
    axis.set(delta.x / distance, delta.z / distance, distance, strength)
    expandCulling(strength > .1)
    elapsed = 0
    duration = held ? 0 : reduced ? Math.min(1.1, .42 + .08 * distance) : Math.min(.6, .26 + .035 * distance)
  }

  function walk(head: Vector3, delta: Vector3, seconds: number) {
    if (duration > 0) {
      // Freeze the pull corridor on release. Only the residual eases away.
      elapsed += seconds
      if (elapsed >= duration) return clear()
      const t = elapsed / duration
      axis.w = strength * (1 - t * t * (3 - 2 * t))
      expandCulling(axis.w > .1)
      return
    }
    // Walking uses the same peripheral field, with a short velocity-dependent
    // lag based on actual displacement, so pushing against a wall cannot bend it.
    lag.multiplyScalar(Math.exp(-seconds / .12)).addScaledVector(delta, .75)
    const distance = lag.length()
    if (distance < .001) return clear()
    origin.set(head.x, head.z)
    axis.set(lag.x / distance, lag.z / distance, distance, distance * attenuation)
  }

  function dispose() {
    clear()
    for (const node of nodes) node.removeEventListener('childadded', onChildAdded)
    for (const reset of restore) reset()
    nodes.clear()
    materials.clear()
    culled.clear()
    restore.length = 0
  }

  return {bindWorld, clear, pull, walk, dispose}
}

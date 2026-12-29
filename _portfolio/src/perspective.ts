import {Vector3, type PerspectiveCamera} from 'three'

// Keep the eye independent of each scene's scroll pose. A scene may be
// paused or idle, so a change to the eye can also invalidate a single frame.
export function viewpoint(redraw: () => void) {
  const eye = new Vector3()
  function view(x: number, y: number, z: number) {
    if (eye.x === x && eye.y === y && eye.z === z) return
    eye.set(x, y, z)
    redraw()
  }
  return {eye, view}
}

// Start with the freshly composed camera, including any existing crop.
// Move the eye parallel to the display and shift the frustum to keep the
// point at the chosen depth fixed. Near and far details then slide apart.
export function windowView(camera: PerspectiveCamera, depth: number, x: number, y: number, z: number) {
  camera.translateX(x)
  camera.translateY(y)
  camera.translateZ(-z)
  const projection = camera.projectionMatrix
  const m = projection.elements
  m[8] -= m[0] * x / (depth - z)
  m[9] -= m[5] * y / (depth - z)
  camera.projectionMatrixInverse.copy(projection).invert()
}

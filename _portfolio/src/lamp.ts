import {
  AdditiveBlending, CylinderGeometry, Group, Mesh, MeshStandardMaterial, ShaderMaterial, SpotLight,
  Quaternion, Vector3, type Camera, type Raycaster, type WebXRManager,
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {wristGuide} from './palm'

// Both Tempest hand poses are baked in WebXR grip space. The handle is at
// the grip origin, with the front of the lens 158 mm along local -Z.
export const lens = .158
export const halfAngle = Math.PI / 18
const reach = 7

function lightShaft() {
  // The spotlight lights the room. This open shell shows the light in air
  // with soft edges from each eye, without a full-screen volumetric pass.
  const geometry = new CylinderGeometry(1, 1, 1, 32, 8, true)
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      span: {value: reach},
      slope: {value: Math.tan(halfAngle)},
      intensity: {value: 0},
    },
    vertexShader: `
      uniform float span;
      uniform float slope;
      varying float facing;
      varying float travel;
      void main() {
        travel = position.y + 0.5;
        float distanceAlongBeam = travel * span;
        float radius = 0.026 + slope * distanceAlongBeam;
        vec3 local = vec3(position.xz * radius, -distanceAlongBeam);
        vec4 view = modelViewMatrix * vec4(local, 1.0);
        vec3 outward = normalize(normalMatrix * vec3(position.xz, slope));
        facing = max(0.0, dot(outward, normalize(-view.xyz)));
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float intensity;
      varying float facing;
      varying float travel;
      void main() {
        float haze = smoothstep(0.0, 0.85, facing) / (1.0 + 5.0 * travel);
        gl_FragColor = vec4(1.0, 0.82, 0.51, intensity * haze);
      }
    `,
  })
  const beam = new Mesh(geometry, material)
  beam.position.z = -lens
  // Geometry is stretched by the shader, outside its original bounds.
  beam.frustumCulled = false
  return beam
}

// Controller slots can change on reconnection. Own a single lamp and wrist
// guide and bind them by handedness on each input sample.
export function createHands(xr:WebXRManager, rig:Group, camera:Camera, select:()=>void) {
  const wrist = wristGuide()
  const lamp = new Group()
  lamp.visible = false
  rig.add(wrist.left,lamp)

  const slots = [0,1].map(index=>{
    const pointer = xr.getController(index)
    const grip = xr.getControllerGrip(index)
    rig.add(pointer,grip)
    const slot = {pointer,grip,side:'none' as XRHandedness}
    pointer.addEventListener('connected', ({data})=>{ slot.side = data.handedness })
    pointer.addEventListener('disconnected', ()=>{ slot.side = 'none' })
    pointer.addEventListener('select', ()=>{
      if (slot.side==='right' && pointer.visible) select()
    })
    return slot
  })

  const handle = new Mesh(
    new CylinderGeometry(.035, .022, .244, 8),
    new MeshStandardMaterial({color: 0x35444b, flatShading: true}),
  )
  handle.rotation.x = -Math.PI / 2
  handle.position.z = .122 - lens
  lamp.add(handle)
  new GLTFLoader().load('/assets/portfolio/flashlight.glb?v=grip2', ({scene}) => {
    const torch = scene.getObjectByName('torch')
    const palm = scene.getObjectByName('palm')
    if (torch) {
      handle.visible = false
      lamp.add(torch)
    }
    if (palm) {
      palm.scale.x = -1
      wrist.left.add(palm)
    }
  }, undefined, () => {
    // The fallback handle and the wrist controls work without the GLB.
  })

  const light = new SpotLight(0xffefbe, 6, reach, halfAngle, .68, 1.6)
  // A Three.js spotlight starts a metre above the origin. Set all three
  // coordinates so that the source sits precisely on the torch axis.
  light.position.set(0, 0, -lens)
  light.target.position.set(0, 0, -1)
  const beam = lightShaft()
  lamp.add(beam,light,light.target)

  const axis = new Vector3()
  const held = new Vector3()
  const swing = new Quaternion()
  function aim(ray:Raycaster) {
    const left = slots.find(slot=>slot.side==='left')
    const right = slots.find(slot=>slot.side==='right' && slot.pointer.visible)
    wrist.pose(left?.grip.visible ? left.grip : left?.pointer.visible ? left.pointer : undefined,camera)
    lamp.visible = !!right
    if (!right) return false
    const {pointer,grip} = right
    // WebXR's grip -Z follows a rod held in the fist. It can point ~45°
    // above the intended ray on Quest. Swing the whole torch to the runtime's
    // pointing axis while retaining the grip center and wrist twist.
    if (grip.visible) {
      lamp.position.copy(grip.position)
      axis.set(0,0,-1).applyQuaternion(pointer.quaternion)
      held.set(0,0,-1).applyQuaternion(grip.quaternion)
      swing.setFromUnitVectors(held,axis)
      lamp.quaternion.copy(swing).multiply(grip.quaternion)
    } else {
      lamp.position.copy(pointer.position)
      lamp.quaternion.copy(pointer.quaternion)
    }
    lamp.updateWorldMatrix(true,true)
    // Start at the grip so the arm panel remains reachable inside the lens
    // offset. The beam itself starts at the lens on this same line.
    ray.ray.origin.setFromMatrixPosition(lamp.matrixWorld)
    ray.ray.direction.set(0,0,-1).transformDirection(lamp.matrixWorld)
    return true
  }

  function update(distance:number, targeted:boolean, onWrist=false) {
    const span = Math.min(reach,Math.max(0,distance-lens))
    beam.visible = span > 0
    beam.material.uniforms.span.value = span
    beam.material.uniforms.intensity.value = targeted ? .16 : .1
    light.intensity = onWrist ? 0 : targeted ? 10 : 6
  }
  return {aim,update,pointWrist:wrist.point}
}

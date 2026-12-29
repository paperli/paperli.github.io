import {
  AdditiveBlending, CylinderGeometry, Group, Mesh, ShaderMaterial, SpotLight,
  Quaternion, Vector3, type Camera, type Raycaster, type WebXRManager,
} from 'three'
import {wristGuide} from './palm'
import {controllerModels} from './glove'

// The hands use WebXR grip space. The lens sits on the independent pointing
// axis, 158 mm from the center of the grip.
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

// Read the current frame directly. A controller can already be present
// before Three's inputsourceschange listeners have been installed.
type ControllerPose = {
  grip:Group, pointer:Group, source?:XRInputSource, offset:Quaternion, calibrated:boolean
}
function controller(side:'left'|'right') {
  const pointer = new Group(), grip = new Group()
  const state:ControllerPose = {pointer,grip,offset:new Quaternion(),calibrated:false}
  function sample(group:Group,pose?:XRPose|null) {
    group.visible = !!pose
    if (!pose) return
    const {position,orientation:q} = pose.transform
    group.position.set(position.x,position.y,position.z)
    group.quaternion.set(q.x,q.y,q.z,q.w)
  }
  return {read(frame:XRFrame,space:XRReferenceSpace) {
    let current:XRInputSource|undefined
    for (const source of frame.session.inputSources) {
      if (source.handedness!==side) continue
      const aim = frame.getPose(source.targetRaySpace,space)
      const held = source.gripSpace && frame.getPose(source.gripSpace,space)
      if (!aim && !held) continue
      current = source
      sample(pointer,aim)
      sample(grip,held)
      if (source.gamepad && !source.hand) break
    }
    if (current!==state.source) {
      state.source = current
      state.calibrated = false
      state.offset.identity()
    }
    return current ? state : undefined
  }}
}

export async function createHands(xr:WebXRManager, rig:Group, camera:Camera) {
  const wrist = wristGuide()
  const leftSlot = controller('left'), rightSlot = controller('right')
  const {left:leftHand,right:rightHand,torch} = await controllerModels()
  wrist.left.add(leftHand.mesh)
  const lamp = new Group()
  lamp.name = 'lamp'
  lamp.add(torch)
  rightHand.mesh.visible = lamp.visible = false
  rig.add(wrist.left,rightHand.mesh,lamp)

  const light = new SpotLight(0xffefbe, 6, reach, halfAngle, .68, 1.6)
  // A Three.js spotlight starts a metre above the origin. Set all three
  // coordinates so that the source sits precisely on the torch axis.
  light.position.set(0, 0, -lens)
  light.target.position.set(0, 0, -1)
  const beam = lightShaft()
  lamp.add(beam,light,light.target)

  const forward = new Vector3(0,0,-1)
  const axis = new Vector3()
  const held = new Vector3()
  const swing = new Quaternion()
  function alignLamp(slot:ControllerPose) {
    const {pointer,grip} = slot
    axis.copy(forward).applyQuaternion(pointer.quaternion)
    held.copy(forward).applyQuaternion(grip.quaternion)
    swing.setFromUnitVectors(held,axis)
    lamp.quaternion.copy(swing).multiply(grip.quaternion)
    // Capture the fixed grip-to-barrel angle from the actual controller.
    // After this, any runtime smoothing of the pointer affects only the lamp.
    if (!slot.calibrated) {
      slot.offset.copy(grip.quaternion).invert().multiply(lamp.quaternion)
      slot.calibrated = true
    }
  }
  function aim(ray:Raycaster,frame:XRFrame,dt=0) {
    const space = xr.getReferenceSpace()
    if (!space) return false
    const left = leftSlot.read(frame,space)
    const right = rightSlot.read(frame,space)
    // The free hand and its guide share the unmodified grip pose.
    wrist.pose(left?.grip.visible ? left.grip : left?.pointer.visible ? left.pointer : undefined,camera)
    leftHand.update(left?.source,dt)
    rightHand.update(right?.source,dt)
    rightHand.mesh.visible = lamp.visible = !!right
    if (!right) return false
    const {pointer,grip} = right
    // Retain the controller's grip origin and roll. The whole barrel,
    // beam and picking ray share the same pointing axis.
    const pose = grip.visible ? grip : pointer
    lamp.position.copy(pose.position)
    if (grip.visible) {
      if (pointer.visible) alignLamp(right)
      else lamp.quaternion.copy(grip.quaternion).multiply(right.offset)
      rightHand.mesh.quaternion.copy(grip.quaternion).multiply(right.offset)
    } else {
      lamp.quaternion.copy(pointer.quaternion)
      rightHand.mesh.quaternion.copy(pointer.quaternion)
    }
    rightHand.mesh.position.copy(pose.position)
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

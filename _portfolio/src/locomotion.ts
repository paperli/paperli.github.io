import {Group, Quaternion, Vector3, type WebXRManager} from 'three'
import {createTravelEffect} from './travel-effect'

type Bounds = {minX: number, maxX: number, minZ: number, maxZ: number}
type Pull = {source: XRInputSource, space: XRSpace, start: Vector3, direction: Vector3}
type Sweep = (head: Readonly<Vector3>, delta: Vector3, mode: 'walk' | 'pull') => void

const up = new Vector3(0, 1, 0)
const deadzone = .18

function pulse(source: XRInputSource, strength = .25, duration = 35) {
  const motor = source.gamepad?.hapticActuators?.[0]
  if (motor?.pulse) void motor.pulse(strength, duration).catch(() => false)
}

function stickAxis(value: number) {
  return Number.isFinite(value) ? value : 0
}

// Tempest's travel controls in a right-handed space. The headset, grips and rays
// share one rigid transform. Tracked eye height stays under the runtime's control.
export function createLocomotion(xr: WebXRManager, reduced: boolean, sweep?: Sweep) {
  const rig = new Group()
  const effect = createTravelEffect(reduced)
  const spawn = new Vector3()
  const committed = new Vector3()
  const localHead = new Vector3()
  const head = new Vector3()
  const forward = new Vector3(0, 0, -1)
  const direction = new Vector3()
  const orientation = new Quaternion()
  const delta = new Vector3()
  let bounds: Bounds
  let spawnYaw: number | undefined
  let previousTime = 0
  let pull: Pull | undefined
  const ready = new Set<XRInputSource>()
  let turnArmed = true

  function suspend() {
    previousTime = 0
    if (pull) head.copy(localHead).applyQuaternion(rig.quaternion).add(committed)
    pull = undefined
    effect.clear()
    rig.position.copy(committed)
    ready.clear()
    turnArmed = true
  }

  function reset(room: Bounds, yaw = 0, origin = {x: 0, z: 0}) {
    suspend()
    bounds = room
    spawn.set(origin.x, 0, origin.z)
    head.copy(spawn)
    spawnYaw = yaw
  }

  function planarDirection(transform: XRRigidTransform) {
    const {x, y, z, w} = transform.orientation
    orientation.set(x, y, z, w)
    direction.set(0, 0, -1).applyQuaternion(orientation)
    direction.y = 0
    return direction.lengthSq() > .0001
  }

  // Keep room-scale movement intact. If the user leans beyond a boundary,
  // allow only virtual movement back into the room on that axis.
  function clip(step: number, position: number, min: number, max: number) {
    const lower = Math.min(0, min - position)
    const upper = Math.max(0, max - position)
    return Math.max(lower, Math.min(upper, step))
  }

  function walk(x: number, y: number, seconds: number) {
    const magnitude = Math.hypot(x, y)
    if (seconds <= 0 || seconds > .12 || magnitude <= deadzone) {
      effect.walk(head, delta.set(0, 0, 0), Math.max(0, seconds))
      return
    }
    const speed = (reduced ? 1.2 : 1.5) * (Math.min(1, magnitude) - deadzone) / (1 - deadzone)
    const heading = direction.copy(forward).applyQuaternion(rig.quaternion)
    delta.crossVectors(heading, up).multiplyScalar(x).addScaledVector(heading, -y)
    delta.multiplyScalar(seconds * speed / magnitude)
    delta.x = clip(delta.x, head.x, bounds.minX, bounds.maxX)
    delta.z = clip(delta.z, head.z, bounds.minZ, bounds.maxZ)
    sweep?.(head, delta, 'walk')
    delta.y = 0
    committed.add(delta)
    head.add(delta)
    effect.walk(head, delta, seconds)
    rig.position.copy(committed)
  }

  function travel(frame: XRFrame, space: XRReferenceSpace, source: XRInputSource, held: boolean) {
    // Measure hand displacement in one tracking space for the entire pull.
    let hand = pull?.space ?? source.gripSpace ?? source.targetRaySpace
    let pose = frame.getPose(hand, space)
    if (!pose && !pull && hand !== source.targetRaySpace) {
      hand = source.targetRaySpace
      pose = frame.getPose(hand, space)
    }
    if (!pose) {
      suspend()
      return
    }
    const {x, z} = pose.transform.position
    if (!pull) {
      // A pull follows the same heading as the visible beam, even when the
      // controller's grip is pitched away from its pointing direction.
      const aim = frame.getPose(source.targetRaySpace,space) ?? pose
      if (!planarDirection(aim.transform)) return
      pull = {source, space: hand, start: new Vector3(x, 0, z), direction: direction.clone().normalize()}
      pulse(source)
    }

    // Project the backward grip displacement onto the initial aim in tracking
    // space, so the live preview cannot feed its own movement into the pull.
    const pulled = Math.max(0, -delta.set(x, 0, z).sub(pull.start).dot(pull.direction))
    const distance = Math.min(8.5, pulled * (reduced ? 8 : 11))
    delta.copy(pull.direction).applyQuaternion(rig.quaternion).multiplyScalar(distance)
    // Shorten the whole vector at the first wall to preserve the aim angle.
    const fractionX = delta.x ? clip(delta.x, head.x, bounds.minX, bounds.maxX) / delta.x : 1
    const fractionZ = delta.z ? clip(delta.z, head.z, bounds.minZ, bounds.maxZ) / delta.z : 1
    delta.multiplyScalar(Math.min(fractionX, fractionZ))
    sweep?.(head, delta, 'pull')
    delta.y = 0
    effect.pull(head, delta, pulled, held)
    rig.position.copy(committed).add(delta)
    head.add(delta)
    if (!held) {
      if (committed.distanceToSquared(rig.position) > 1e-8) pulse(source, .55, 65)
      committed.copy(rig.position)
      pull = undefined
    }
  }

  function update(time: number, frame: XRFrame) {
    const space = xr.getReferenceSpace()
    const viewer = space && frame.getViewerPose(space)
    if (!space || !viewer || !bounds || frame.session.visibilityState !== 'visible') {
      suspend()
      return
    }
    const seconds = (time - previousTime) / 1000
    previousTime = time
    const {x, y, z} = viewer.transform.position
    localHead.set(x, y, z)
    if (planarDirection(viewer.transform)) forward.copy(direction).normalize()
    if (spawnYaw !== undefined) {
      // Recenter once, even when the player entered from a side poster.
      rig.rotation.y = spawnYaw + Math.atan2(forward.x, -forward.z)
      committed.copy(spawn).sub(delta.copy(localHead).applyQuaternion(rig.quaternion))
      committed.y = 0
      rig.position.copy(committed)
      spawnYaw = undefined
    }
    head.copy(localHead).applyQuaternion(rig.quaternion).add(committed)
    let horizontal = 0
    let vertical = 0
    let travelSource: XRInputSource | undefined
    let held = false
    const sources = frame.session.inputSources
    for (const source of ready) {
      if (!Array.prototype.includes.call(sources, source)) ready.delete(source)
    }
    for (const source of sources) {
      const pad = source.gamepad
      if (!pad || source.handedness === 'none') continue
      const offset = pad.axes.length >= 4 ? 2 : 0
      const stickX = stickAxis(pad.axes[offset])
      const stickY = stickAxis(pad.axes[offset + 1])
      const neutral = Math.abs(stickX) < .25 && Math.abs(stickY) < .25
      const pressed = !!pad.buttons[4]?.pressed
      if (pull?.source === source) {
        travelSource = source
        held = pressed
      } else if (!ready.has(source)) {
        if (neutral && !pressed) {
          ready.add(source)
          if (source.handedness === 'right') turnArmed = true
        }
        continue
      } else if (pressed) {
        ready.delete(source)
        if (!pull && !travelSource) {
          travelSource = source
          held = true
        }
      }
      if (source.handedness === 'left') {
        horizontal = stickX
        vertical = stickY
      } else if (neutral) {
        turnArmed = true
      } else if (turnArmed && Math.abs(stickX) > .65 && Math.abs(stickY) < .5) {
        // Rotate around the tracked head, not the center of the physical play area.
        rig.rotation.y -= Math.sign(stickX) * Math.PI / 6
        committed.copy(head).sub(delta.copy(localHead).applyQuaternion(rig.quaternion))
        committed.y = 0
        pull = undefined
        effect.clear()
        rig.position.copy(committed)
        turnArmed = false
        pulse(source)
        return
      } else if (Math.hypot(stickX, stickY) >= .65) {
        turnArmed = false
      }
    }
    if (travelSource) travel(frame, space, travelSource, held)
    else if (pull) suspend()
    else walk(horizontal, vertical, seconds)
  }

  return {
    rig, head, reset, suspend, update,
    bindWorld: effect.bindWorld,
    dispose: effect.dispose,
    get pulling() { return !!pull },
  }
}

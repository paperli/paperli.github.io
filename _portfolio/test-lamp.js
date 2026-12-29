import {Group, PerspectiveCamera, Raycaster, Vector3} from 'three'
import {createHands, lens} from './src/lamp'

function controller(handedness) {
  const buttons = Array.from({length:7},()=>({value:0,touched:false,pressed:false}))
  const gamepad = {mapping:'xr-standard', buttons, axes:[0,0,0,0]}
  return {handedness,profiles:['meta-quest-touch-plus'],gamepad,
    targetRayMode:'tracked-pointer',targetRaySpace:new Group(),gripSpace:new Group()}
}

export async function check() {
  const rig = new Group()
  const ray = new Raycaster()
  const find = name=>rig.getObjectByName(name)
  const reference = {}
  const frame = {
    session:{inputSources:[],visibilityState:'visible'},
    getPose(space,ref) {
      if (ref!==reference) throw new Error('Wrong XR reference space')
      if (!space.visible) return null
      return {transform:{position:space.position,orientation:space.quaternion}}
    },
  }
  const hands = await createHands({getReferenceSpace:()=>reference},rig,new PerspectiveCamera())
  const aim = ()=>hands.aim(ray,frame,1)
  function visible(name,expected) {
    const object = find(name)
    if (!object) throw new Error('Missing '+name)
    let shown = false
    rig.traverseVisible(child=>{ if (child===object) shown=true })
    if (shown!==expected) throw new Error('Wrong visibility for '+name)
  }
  function tracking(left,right) {
    visible('leftHand',left)
    visible('rightHand',right)
    visible('torch',right)
  }
  // No connection events. A session may already have controllers when
  // Three attaches its listeners, or deliver them several frames later.
  aim()
  tracking(false,false)
  const right = controller('right'), left = controller('left')
  const {targetRaySpace:pointer,gripSpace:grip} = right
  rig.add(pointer,grip)
  pointer.position.set(.2,1.3,-.4)
  grip.position.set(.22,1.28,-.36)
  left.gripSpace.position.set(-.23,1.3,-.4)
  left.targetRaySpace.position.copy(left.gripSpace.position)
  left.gripSpace.rotation.set(Math.PI/4,.12,.2)
  rig.position.set(8.4,0,1)
  rig.rotation.y = Math.PI/6
  const near = (a,b,label)=>{
    if (!(a.distanceTo(b)<1e-6)) throw new Error(label+' position mismatch')
  }
  if (find('joint') || find('torch').geometry.index.count!==624) throw new Error('Expected the original rigid torch')
  // Start aligned so we can move the pointer and grip independently.
  frame.session.inputSources = [left,right]
  if (!aim()) throw new Error('Missed late input sources')
  tracking(true,true)
  // The free hand keeps its authored wrist axis and only follows the grip.
  // Check it while the left pointing ray is tilted away from the grip.
  const free = find('leftHand')
  const band = new Vector3()
  for (let i=0;i<768;i++) band.add(free.getVertexPosition(i,new Vector3()))
  band.divideScalar(768)
  if (band.y<.08 || Math.abs(band.z)>.001) throw new Error('Twisted left wrist geometry')
  for (const roll of [0,Math.PI/2,-Math.PI/3]) {
    left.gripSpace.rotation.z = roll
    left.targetRaySpace.rotation.x = roll-.3
    aim()
    near(free.localToWorld(band.clone()),band.clone().multiply(free.scale)
      .applyQuaternion(left.gripSpace.quaternion).add(left.gripSpace.position)
      .applyMatrix4(rig.matrixWorld),'Free wrist')
  }
  const hand = find('rightHand')
  const wrist = new Vector3()
  for (let i=0;i<768;i++) wrist.add(hand.getVertexPosition(i,new Vector3()))
  wrist.divideScalar(768).multiply(hand.scale)
  if (!(wrist.y<0 && Math.abs(wrist.z-.101)<.01)) throw new Error('Cuff must sit below and behind the grip')
  pointer.visible = left.targetRaySpace.visible = false
  aim()
  tracking(true,true)
  grip.visible = false
  aim()
  tracking(true,false)
  grip.visible = true
  pointer.visible = left.targetRaySpace.visible = true
  frame.session.inputSources = [right,left]
  aim()
  tracking(true,true)
  // Independent tilt, wrist roll, and a final frame without grip tracking.
  for (const angle of [0,Math.PI/4,-.6,null]) {
    grip.visible = angle!==null
    pointer.rotation.set(.12,-.28,.55)
    grip.quaternion.copy(pointer.quaternion)
    grip.rotateX(angle??0)
    grip.rotateZ(.85)
    if (!aim()) throw new Error('Expected a right controller')
    tracking(true,true)
    rig.updateMatrixWorld(true)
    const pose = grip.visible ? grip : pointer
    const origin = pose.getWorldPosition(new Vector3())
    const direction = new Vector3(0,0,-1).transformDirection(pointer.matrixWorld)
    near(ray.ray.origin,origin,'Ray origin')
    near(ray.ray.direction,direction,'Aim')
    near(hand.getWorldPosition(new Vector3()),origin,'Hand')
    if (hand.quaternion.angleTo(pose.quaternion)>1e-6) throw new Error('Lost grip pose')
    near(find('torch').localToWorld(new Vector3(0,0,-lens)),ray.ray.at(lens,new Vector3()),'Lens')
  }
  grip.visible = true
  // Original export order: wrist hoop, knuckles, then 114 vertices per digit.
  function sample() {
    aim()
    const parts = {}
    for(const name of ['leftHand','rightHand']) {
      const vertices = find(name).geometry.getAttribute('position').array
      if (vertices.length!==1588*3) throw new Error('Unexpected hand geometry for '+name)
      // Opposite vertices on each thumb loop should stay the same distance
      // apart through contact, button presses and stick motion.
      const widths = [30,27,25.6,23.6,15]
      widths.forEach((mm,j)=>{
        const first = (1474+24*j)*3
        const opposite = first+3*3*(j===4?3:4)
        const width = new Vector3().fromArray(vertices,first)
          .distanceTo(new Vector3().fromArray(vertices,opposite))*1000
        if (Math.abs(width-mm)>.01) throw new Error('Collapsed thumb on '+name)
      })
      let offset = 0
      for(const part of ['palm','index','middle','ring','little','thumb']) {
        const end = offset+(part==='palm'?1018:114)*3
        parts[name+part] = vertices.slice(offset,end)
        offset = end
      }
    }
    return parts
  }
  const rest = sample()
  function changes(before,after,expected) {
    for(const part in after) {
      if(!after[part].every(Number.isFinite)) throw new Error('Invalid '+part)
      const moved = after[part].some((v,i)=>Math.abs(v-before[part][i])>.0001)
      if(moved!==expected.includes(part)) throw new Error('Unexpected pose for '+part+' with '+expected.join(','))
    }
  }
  for(const source of [right,left]) {
    const {buttons,axes} = source.gamepad
    const side = source.handedness+'Hand'
    for(const i of [0,1,3,4,5,6]) {
      const fingers = i===0?['index']:i===1?['middle','ring','little']:['thumb']
      const expected = fingers.map(f=>side+f)
      buttons[i].touched = true
      if(i===1) buttons[i].value = .45
      const contact = sample()
      changes(rest,contact,expected)
      if(i!==6) {
        let before = contact
        if(i===0) {
          buttons[i].value = .5
          before = sample()
          changes(contact,before,expected)
        }
        buttons[i].value = 1
        const press = sample()
        changes(before,press,expected)
        if(i===3) {
          axes[2] = .75
          changes(press,sample(),expected)
          axes[2] = 0
        }
      }
      buttons[i].touched = false
      buttons[i].value = 0
      changes(rest,sample(),[])
    }
  }
  right.gamepad.buttons[0].pressed = true
  changes(rest,sample(),['rightHandindex'])
  frame.session.inputSources = [left]
  aim()
  tracking(true,false)
  frame.session.inputSources = [controller('right'),left]
  changes(rest,sample(),[])
  tracking(true,true)
  frame.session.inputSources = []
  aim()
  tracking(false,false)
}

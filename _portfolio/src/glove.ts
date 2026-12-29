import {BufferAttribute, DynamicDrawUsage, Mesh, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import model from '../../assets/portfolio/flashlight.glb'
import {TouchPose} from './touch'

// Both Tempest poses have the same topology. The right pose follows the
// first 360 vertices (624 indices) of the original combined torch export.
const lampVertices = 360
const lampIndices = 624
const hoop = 768
const fingers = hoop+250
const perFinger = 114
const thumbRadii = [15,13.5,12.8,11.8,7.5]
const fingerRadii = [10,9.7,9.4,8.8,6.3]
const profile = Array.from({length:6},(_,i)=>{
  const angle = (i-.5)*Math.PI/3
  return [Math.cos(angle),Math.sin(angle)]
})

export async function controllerModels() {
  // Embed the original GLB in the hashed immersive chunk. A tab can re-enter
  // VR after a preview update without mixing loaders and incompatible models.
  const {scene} = await new GLTFLoader().parseAsync(model.buffer,'')
  const torch = scene.getObjectByName('torch') as Mesh
  const palm = scene.getObjectByName('palm') as Mesh
  const closed = torch.geometry.getAttribute('position')
  const open = palm.geometry.getAttribute('position')
  if (open.count!==fingers+5*perFinger || closed.count!==open.count+lampVertices)
    throw new Error('Unexpected flashlight hand topology')
  const index = torch.geometry.getIndex()!
  torch.geometry.setIndex(new BufferAttribute(index.array.slice(0,lampIndices),1))
  const left = glove(true,palm,open,closed)
  const right = glove(false,palm,open,closed)
  return {torch,left,right}
}

type Points = ReturnType<Mesh['geometry']['getAttribute']>

// The grip in the original model has its sleeve pointing straight up.
// Repose the wrist and palm behind the knuckles, preserving the circular
// wrist band as a rigid piece. Dimensions here are in millimetres.
function fitLampPalm(i:number,p:Vector3) {
  const {x,y,z} = p
  if (i<hoop || y>75) {
    const pitch = 98*Math.PI/180
    p.set(x+13,-30+(y-82)*Math.cos(pitch)-z*Math.sin(pitch),
      102+(y-82)*Math.sin(pitch)+z*Math.cos(pitch))
  } else if (z < -25 && y>20) {
    // The six vertices at the base of the thumb form its fleshy web.
    const upper = y>40
    const middle = x>23 && x<38
    p.set(x,upper ? (middle ? 39 : 34) : (x<23 ? 16 : 10),
      upper ? (x>38 ? 1 : 6) : (x<23 ? -16 : -22))
  } else if (y>55) {
    p.set(x+10,-10-.97*z,73-.1*z)
  } else if (y>40) {
    p.set(x+5,3-.91*z,38+.75*z)
  } else if (y>20) {
    p.set(Math.max(21,x),13-.2*z,14+1.1*z)
  }
}

function glove(left:boolean,palm:Mesh,open:Points,closed:Points) {
  const pose = new TouchPose()
  const geometry = palm.geometry.clone()
  const mesh = new Mesh(geometry,palm.material)
  mesh.name = left?'leftHand':'rightHand'
  mesh.scale.x = left ? -1 : 1
  mesh.frustumCulled = false
  const vertices = geometry.getAttribute('position') as BufferAttribute
  vertices.setUsage(DynamicDrawUsage)
  const p = new Vector3()
  // The left palm and wrist band keep the open hand's authored orientation.
  if (!left) {
    for(let i=0;i<fingers;i++) {
      p.fromBufferAttribute(open,i).multiplyScalar(1000)
      fitLampPalm(i,p)
      vertices.setXYZ(i,p.x*.001,p.y*.001,p.z*.001)
    }
  }

  // Fit the original six-sided loops around the thumb's moving centerline.
  // Interpolating opposite faces directly collapses the web on contact.
  const joints = Array.from({length:6},()=>new Vector3())
  const up = new Vector3(0,1,0), shaft = new Vector3(0,0,1)
  const tangent = new Vector3(), u = new Vector3(), v = new Vector3()
  function thumb() {
    const {primary:a,secondary:b,stick:s,rest,stickX,stickY,press} = pose
    const touch = a+b+s+rest
    if (left) {
      const {loose,held} = shapes[4]
      joints[0].set(30,39,-32)
      for (let j=0;j<5;j++) {
        const t = (j+1)/5
        const joint = joints[j+1].lerpVectors(loose[j],held[j],.12+.65*touch+.15*press)
        joint.x-=t*(6*stickX+5*s+8*rest)
        joint.z+=t*(6*stickY+5*a-6*b+12*rest)
      }
      writeDigit(4,thumbRadii,1)
      return
    }
    const dx = -6*a-11*b-18*s-23*rest+stickX*6
    const dz = 4*a-7*b+4*s+16*rest+stickY*6
    const dy = -10*touch-4*press
    joints[0].set(31,24,-8)
    joints[1].set(26+dx*.13,35+dy*.13,-23+dz*.18)
    joints[2].set(18+dx*.32,42+dy*.32,-35+dz*.42)
    joints[3].set(11+dx*.52,44+dy*.54,-40+dz*.62)
    joints[4].set(-1+dx,45+dy,-45+dz)
    joints[5].set(-8+dx,44+dy,-47+dz)
    writeDigit(4,thumbRadii,1)
  }

  function writeDigit(id:number,radii:number[],scale:number) {
    let i = fingers+id*perFinger
    for(let j=1;j<joints.length;j++) {
      tangent.subVectors(joints[Math.min(5,j+1)],joints[j-1]).normalize()
      if (id===4) u.crossVectors(tangent,up).normalize()
      else u.crossVectors(shaft,tangent).normalize()
      v.crossVectors(tangent,u)
      const r=radii[j-1]*scale
      for(const [x,y] of profile) {
        p.copy(joints[j]).addScaledVector(u,x*r).addScaledVector(v,y*r)
        // Hard edges share the same corner across four faces, three on the cap.
        for(let copy=0;copy<(j===5 ? 3 : 4);copy++)
          vertices.setXYZ(i++,p.x*.001,p.y*.001,p.z*.001)
      }
    }
  }

  // Use the centerlines of the two authored Tempest poses. The loops
  // retain their thickness as they rotate around the handle.
  function centers(points:Points,start:number) {
    return Array.from({length:5},(_,j)=>{
      const center = new Vector3()
      const stride = j===4 ? 3 : 4
      for(let k=0;k<6;k++) center.add(p.fromBufferAttribute(points,start+j*24+k*stride))
      return center.multiplyScalar(1000/6)
    })
  }
  const shapes = Array.from({length:5},(_,id)=>{
    const start = fingers+id*perFinger
    return {loose:centers(open,start),held:centers(closed,start+lampVertices)}
  })
  function finger(id:number,flex:number) {
    const {loose,held} = shapes[id]
    const scale = id===3 ? .82 : 1
    joints[0].set(31,6,loose[0].z)
    for (let j=0;j<5;j++) {
      const center = joints[j+1].lerpVectors(loose[j],held[j],flex)
      // Sweep below the shaft during a curl. Keep the center of the pad
      // a finger radius away from the inside surface of the handle.
      center.y-=4*flex*(1-flex)*(8+j*1.5)
      if (!left) {
        const radius = Math.max(.001,Math.hypot(center.x,center.y))
        const clearance = 18.5 + fingerRadii[j]*scale
        const factor = Math.max(1,clearance/radius)
        center.x*=factor
        center.y*=factor
      }
    }
    writeDigit(id,fingerRadii,scale)
  }
  const last = new Float32Array(10).fill(-1)
  function update(source:XRInputSource|undefined,dt:number) {
    pose.update(source,dt)
    const {trigger,triggerTouch,grip,primary,secondary,stick,rest,press,stickX,stickY} = pose
    const values = [trigger,triggerTouch,grip,primary,secondary,stick,rest,press,stickX,stickY]
    if (values.every((n,i)=>Math.abs(n-last[i])<.001)) return
    last.set(values)
    const relaxed = left ? .1 : .58
    finger(0,relaxed+(.84-relaxed)*triggerTouch+.16*trigger)
    for(let i=1;i<=3;i++) finger(i,left ? .14+.86*grip : .75+.25*grip)
    thumb()
    vertices.needsUpdate=true
    geometry.computeVertexNormals()
  }
  update(undefined,0)
  return {mesh,update}
}

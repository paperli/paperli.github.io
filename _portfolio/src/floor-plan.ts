import type {Vector3} from 'three'

export const tour = ['Gallery','Principles','Gaming','VR','Apps'] as const
export type Chapter = typeof tour[number]
export type Side = 'front' | 'right' | 'rear' | 'left'
type Point = {x:number, z:number}
export type Room = Point & {
  id: Chapter
  title: string
  width: number
  yaw: number
  color: string
  doors: Partial<Record<Side, number>>
}

// The local -Z axis always points at the artwork. Door centers are measured
// along the wall from the perspective of a visitor facing it.
export const depth = 8.4
export const openingWidth = 2.12
export const rooms: Record<Chapter, Room> = {
  Gallery: {id:'Gallery', title:'Entry', x:0, z:0, width:8.4, yaw:0, color:'#91b7dc',
    doors:{rear:2.8, right:2.9}},
  Principles: {id:'Principles', title:'Principles', x:8.4, z:0, width:8.4, yaw:0, color:'#ff784b',
    doors:{left:-2.9, right:2.9}},
  Gaming: {id:'Gaming', title:'TV × Mobile', x:17.4, z:0, width:9.6, yaw:0, color:'#b0a3ff',
    doors:{left:-2.9, rear:-2.5}},
  VR: {id:'VR', title:'Virtual reality', x:15.6, z:8.4, width:13.2, yaw:Math.PI, color:'#64d8c9',
    doors:{rear:4.3, right:2.65}},
  Apps: {id:'Apps', title:'Mobile apps', x:2.4, z:8.4, width:13.2, yaw:Math.PI, color:'#ffcf4d',
    doors:{left:-2.65, rear:-5.2}},
}
export const sides: Side[] = ['front','right','rear','left']
export const bounds = {minX:-3.85,maxX:21.85,minZ:-3.85,maxZ:12.25}
export const wallInset = .07

// Leave enough room for the first view to include the flanking exhibits.
const arrivalZ:Record<Chapter,number> = {
  Gallery:0, Principles:2.65, Gaming:0, VR:.85, Apps:1.15,
}
export function arrival(room:Room) {
  return {x:room.x,z:room.z+Math.cos(room.yaw)*arrivalZ[room.id]}
}

// The same room-local poses place the exhibits and their collision bounds.
function stand(x:number,z:number,width:number,depth:number,focusZ=0) {
  return {x,z,width,depth,yaw:Math.atan2(-x,focusZ-z)}
}
export const phoneRadius = 3.48
export const installations = {
  Principles: [
    stand(-.16,-2.65,1.74,1.40),
    stand(-2.63,-.47,1.74,1.40,1.10),
    stand(2.72,-.81,1.74,1.40,1.10),
  ],
  VR: [-2.02,2.02].map(x=>stand(x,-2.54,2.3,.94,arrivalZ.VR)),
  Apps: [-54,0,54].map(degrees=>{
    const angle = degrees*Math.PI/180
    return stand(phoneRadius*Math.sin(angle),-phoneRadius*Math.cos(angle),1.42,.88)
  }),
}

export function segments(room: Room, side: Side) {
  const half = (side === 'front' || side === 'rear' ? room.width : depth)/2
  const door = room.doors[side]
  return door === undefined ? [[-half,half]] :
    [[-half,door-openingWidth/2],[door+openingWidth/2,half]]
}

export function roomAt({x,z}:Point) {
  if (z>depth/2) return x<9 ? rooms.Apps : rooms.VR
  if (x<4.2) return rooms.Gallery
  return x<12.6 ? rooms.Principles : rooms.Gaming
}

// Sightlines through the open passages in tour order. Intersect the angular
// spans of successive openings so we only draw rooms visible along the hall.
const passages = tour.map(id=>{
  const room = rooms[id]
  const sign = room.yaw === 0 ? 1 : -1
  const side = room.doors.right
  return side !== undefined
    ? {x:room.x+sign*room.width/2,z:room.z+sign*side,dx:0,dz:openingWidth/2+.16}
    : {x:room.x-sign*room.doors.rear!,z:room.z+sign*depth/2,dx:openingWidth/2+.16,dz:0}
})

export function visibleRooms(room:Room,eye:Point,forward:Point,pulling:boolean) {
  const visible = new Set<Chapter>([room.id])
  const start = tour.indexOf(room.id)
  const yaw = Math.atan2(forward.z,forward.x)
  const span = pulling || Math.hypot(forward.x,forward.z)<.66 ? Math.PI : 1.65
  for (const step of [-1,1]) {
    let index = start
    let low = yaw-span
    let high = yaw+span
    for (let count=1;count<tour.length;count++) {
      const next = (index+step+tour.length)%tour.length
      const door = passages[step===1 ? index : next]
      const x = door.x-eye.x
      const z = door.z-eye.z
      if (Math.hypot(x,z)>1.35) {
        const a = Math.atan2(z-door.dz,x-door.dx)
        const b = Math.atan2(z+door.dz,x+door.dx)
        const arc = Math.atan2(Math.sin(b-a),Math.cos(b-a))
        const center = a+arc/2
        const offset = Math.round(((low+high)/2-center)/(2*Math.PI))*2*Math.PI
        const half = Math.abs(arc)/2 + .08
        low = Math.max(low,center+offset-half)
        high = Math.min(high,center+offset+half)
        if (low>high) break
      }
      visible.add(tour[next])
      index = next
    }
  }
  return visible
}

type Barrier = {minX:number,maxX:number,minZ:number,maxZ:number}
const obstacles: Barrier[] = []
for (const room of Object.values(rooms)) {
  const sign = room.yaw === 0 ? 1 : -1
  function barrier(localX:number,localZ:number,w:number,d:number) {
    const x = room.x + sign*localX
    const z = room.z + sign*localZ
    const dx = w/2 + .27
    const dz = d/2 + .27
    obstacles.push({minX:x-dx,maxX:x+dx,minZ:z-dz,maxZ:z+dz})
  }
  for (const side of sides) {
    for (const [lo,hi] of segments(room,side)) {
      const center = (lo+hi)/2
      const dir = side==='right'||side==='rear' ? 1 : -1
      if (side==='front' || side==='rear') barrier(-dir*center,dir*depth/2,hi-lo,2*wallInset)
      else barrier(dir*room.width/2,dir*center,2*wallInset,hi-lo)
    }
  }
  if (room.id==='Gaming') {
    barrier(0,-2.58,5.6,2.9)
    for (const x of [-1.76,1.76]) barrier(x,-.54,1.76,1.63)
  } else if (room.id!=='Gallery') {
    for (const {x,z,width,depth,yaw} of installations[room.id]) {
      const c = Math.abs(Math.cos(yaw))
      const s = Math.abs(Math.sin(yaw))
      barrier(x,z,width*c+depth*s,width*s+depth*c)
    }
  }
}

// Sweep the whole segment against each padded rectangle. This keeps a pull
// pinned at the exact first contact as the hand continues to move.
export function sweep(head:Readonly<Vector3>, delta:Vector3, mode:'walk'|'pull') {
  const epsilon = 1e-8
  let dx = delta.x
  let dz = delta.z
  let x = head.x
  let z = head.z
  // A walk can continue tangentially after the first hit. A second hit
  // stops that last free axis. A pull always stays on the original ray.
  for (let pass=0; pass<2 && (dx || dz); pass++) {
    let fraction = 1
    let blockX = false
    for (const b of obstacles) {
      if ((x<=b.minX+epsilon && dx<=0) || (x>=b.maxX-epsilon && dx>=0) ||
          (z<=b.minZ+epsilon && dz<=0) || (z>=b.maxZ-epsilon && dz>=0)) continue
      const enterX = dx ? ((dx>0 ? b.minX : b.maxX)-x)/dx : -Infinity
      const enterZ = dz ? ((dz>0 ? b.minZ : b.maxZ)-z)/dz : -Infinity
      const enter = Math.max(enterX,enterZ)
      if (enter>=fraction) continue
      const exitX = dx ? ((dx>0 ? b.maxX : b.minX)-x)/dx : Infinity
      const exitZ = dz ? ((dz>0 ? b.maxZ : b.minZ)-z)/dz : Infinity
      if (enter>=Math.min(exitX,exitZ)) continue
      if (enter<0) {
        // A physical lean can put the head in a padded area. Permit moving
        // back out through the nearest face, never deeper into the obstacle.
        const nearest = Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z)
        const towardX = dx>0 ? x-b.minX : b.maxX-x
        const towardZ = dz>0 ? z-b.minZ : b.maxZ-z
        if (dx && nearest===towardX) blockX = true
        else if (dz && nearest===towardZ) blockX = false
        else continue
        fraction = 0
        break
      }
      fraction = enter
      blockX = enterX>enterZ
    }
    x += dx*fraction
    z += dz*fraction
    if (mode==='pull' || fraction===1) break
    dx = blockX ? 0 : dx*(1-fraction)
    dz = blockX ? dz*(1-fraction) : 0
  }
  delta.set(x-head.x,0,z-head.z)
}

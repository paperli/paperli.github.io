import {
  BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace,
} from 'three'
import type portfolio from '../content.json'
import {createPrint, print} from './poster'
import {depth, openingWidth, roomAt, rooms, segments, sides, tour, wallInset, type Chapter, type Room, type Side} from './floor-plan'
import {installArtistWalls} from './artist-walls'
import type {Target} from './immersive-scenes'

export type Destination = Chapter
export type Navigate = (destination: Destination) => void
type Point = [number, number, number]
type Paint = (hovered: Set<Mesh>, time: number, dt: number) => void

function timber(parent: Group, size: Point, position: Point, color: number) {
  const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({color}))
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

export function plane(parent: Group, width: number, height: number, position: Point, material: MeshBasicMaterial) {
  const mesh = new Mesh(new PlaneGeometry(width,height), material)
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

export function canvasMap(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Lettering is printed directly on the wall, plinth or sign face.
export function inscription(parent: Group, position: Point, width: number, height: number, text: string,
  size: number, color = 0xffefd2, font = 'Inter Tight') {
  const map = canvasMap(Math.ceil(width*900),Math.ceil(height*900), c => {
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '600 ' + size + 'px "' + font + '", Arial, sans-serif'
    c.fillText(text, c.canvas.width/2, c.canvas.height/2, c.canvas.width-8)
  })
  return plane(parent,width,height,position,new MeshBasicMaterial({
    color, map, transparent:true, depthWrite:false, toneMapped:false,
  }))
}

export function link(surface: Mesh<PlaneGeometry,MeshBasicMaterial>, targets: Target[], action: () => void,
  active?: () => boolean): Paint {
  const base = surface.material.color.clone()
  const onPaper = base.r < .2
  targets.push({surface,action})
  return hovered => {
    if (hovered.has(surface)) surface.material.color.setHex(onPaper ? 0x006467 : 0x68fff1)
    else if (active?.()) surface.material.color.setHex(onPaper ? 0xa9310a : 0xffbb62)
    else surface.material.color.copy(base)
  }
}

export const ink = 0x261b1d

export function plaque(parent: Group, size: Point, at: Point) {
  timber(parent,size,at,0xb58957)
  const face = canvasMap(16,128,c=>{
    const finish = c.createLinearGradient(0,0,0,128)
    finish.addColorStop(0,'#fffced')
    finish.addColorStop(1,'#efceab')
    c.fillStyle = finish
    c.fillRect(0,0,16,128)
  })
  const [w,h,d] = size
  plane(parent,w-.024,h-.024,[at[0],at[1],at[2]+d/2+.002],
    new MeshBasicMaterial({map:face}))
}

export function shadow(parent: Group, position: Point, w: number, depth: number) {
  const map = canvasMap(128,128,c=>{
    const shade = c.createRadialGradient(64,64,0,64,64,64)
    shade.addColorStop(0,'#150d20bd')
    shade.addColorStop(.6,'#150d205e')
    shade.addColorStop(1,'#150d2000')
    c.fillStyle = shade
    c.fillRect(0,0,128,128)
  })
  plane(parent,w,depth,position,new MeshBasicMaterial({map,transparent:true,depthWrite:false})).rotation.x = -Math.PI/2
}

export function frame(parent: Group, x: number, y: number, width: number, height: number) {
  timber(parent,[width+.115,height+.115,.082],[x,y,.049],0x241b22)
  timber(parent,[width+.095,height+.095,.035],[x,y,.091],0xc59758)
  timber(parent,[width+.062,height+.062,.016],[x,y,.107],0x35272b)
  timber(parent,[width+.023,height+.023,.008],[x,y,.114],0xf1bd74)
  const shadow = canvasMap(384,384,c=>{
    c.shadowColor = '#000'
    c.shadowBlur = 13
    c.fillRect(27,27,330,330)
  })
  plane(parent,width+.4,height+.4,[x,y-.058,.006],
    new MeshBasicMaterial({map:shadow,transparent:true,opacity:.65,depthWrite:false}))
}

// One texture set per session, shared by the five rooms and their prints.
export function galleryMaterials() {
  const wall = canvasMap(1024,512,c=>{
    const shade = c.createLinearGradient(0,0,0,512)
    shade.addColorStop(0,'#62627f')
    shade.addColorStop(.3,'#c3c3d4')
    shade.addColorStop(.86,'#a7a3ad')
    shade.addColorStop(1,'#6f6370')
    c.fillStyle = shade
    c.fillRect(0,0,1024,512)
    for (const x of [192,405,619,832]) {
      c.save()
      c.translate(x,165)
      c.scale(.52,1.7)
      const spot = c.createRadialGradient(0,0,0,0,0,246)
      spot.addColorStop(0,'#ffe7cbcc')
      spot.addColorStop(1,'#ffc08f00')
      c.fillStyle = spot
      c.fillRect(-250,-250,500,500)
      c.restore()
    }
  })
  const floor = canvasMap(1536,1536,c=>{
    c.fillStyle='#2b1920'
    c.fillRect(0,0,1536,1536)
    let seed = 31
    const random = () => (seed = seed*16807 % 2147483647)/2147483647
    for (let x=0;x<1536;x+=48) {
      for (let y=-Math.round(random()*300);y<1536;y+=376) {
        c.fillStyle = 'hsl(22,31%,'+(28+random()*6)+'%)'
        c.fillRect(x,y,47,375)
        for (let k=0;k<75;k++) {
          c.fillStyle = random()>.5 ? '#ffd8a710' : '#190c210e'
          c.fillRect(x+random()*46,y+random()*180,1,random()*194)
        }
      }
    }
  })
  const art = new Map(tour.map(id => [id,print(id)]))
  const plans = new Map<number,CanvasTexture>()
  return {wall,floor,art,plans,release:()=>art.forEach(texture=>texture.dispose())}
}
type Materials = ReturnType<typeof galleryMaterials>

const finishes = {
  Gallery: 0x49445a, Principles: 0x876553, Gaming: 0x392a47,
  VR: 0x375768, Apps: 0x835348,
}

function architecture(group: Group, room: Room, materials: Materials, blockers: Mesh[]) {
  const walls = {} as Record<Side,Group>
  const height = 3.85
  for (const [i,side] of sides.entries()) {
    const wall = new Group()
    group.add(wall)
    wall.rotation.y = -i*Math.PI/2
    wall.translateZ(-(i%2 ? room.width : depth)/2 + wallInset)
    walls[side] = wall
    const width = i%2 ? depth : room.width
    const addWall = (w:number,h:number,x:number,y:number)=>{
      const panel = timber(wall,[w,h,wallInset],[x,y,-wallInset/2],finishes[room.id])
      panel.material.map = materials.wall
      blockers.push(panel)
    }
    for (const [lo,hi] of segments(room,side)) {
      const x = (hi+lo)/2
      addWall(hi-lo,height,x,height/2)
      timber(wall,[hi-lo,.14,.025],[x,.07,.013],0x211925)
      timber(wall,[hi-lo,.015,.03],[x,.15,.017],0xc3945f)
    }
    const door = room.doors[side]
    if (door!==undefined) {
      addWall(openingWidth,.9,door,height-.45)
      const next = side==='right' || (side==='rear' && (room.id==='Gaming' || room.id==='Apps'))
      const neighbor = rooms[tour[(tour.indexOf(room.id)+(next?1:4))%tour.length]]
      const title = inscription(wall,[door,3.28,.012],1.92,.32,neighbor.title,158)
      title.material.color.set(neighbor.color)
      const inlay = timber(wall,[openingWidth-.04,.006,.13],[door,.001,.067],0x272533)
      inlay.material.emissive.set(neighbor.color).multiplyScalar(.68)
    }
    const strip = timber(wall,[width,.022,.03],[0,3.64,.03],0xffbb77)
    strip.material.emissive.setHex(0xffaa61)
  }
  const floor = timber(group,[room.width,.1,depth],[0,-.05,0],0xf6e5dc)
  floor.material.map = materials.floor
  const lid = timber(group,[room.width,.1,depth],[0,height+.05,0],0x211e2c)
  blockers.push(floor,lid)
  for (const z of [-3.25,3.25]) {
    timber(group,[room.width-.16,.075,.08],[0,3.73,z],0x18121c)
    for (const x of [-2.55,-.85,.85,2.55]) {
      const light = timber(group,[.39,.1,.18],[x,3.64,z],0x211924)
      light.rotation.x = -.36*Math.sign(z)
      const lens = timber(group,[.345,.018,.15],[x,3.588,z+.019*Math.sign(z)],0xffedba)
      lens.rotation.x = light.rotation.x
      lens.material.emissive.setHex(0xffdb98)
    }
  }
  for (const x of [-2.45,-1.85,-1.25,1.25,1.85,2.45]) {
    timber(group,[.14,.12,depth],[x,3.79,0],0x694032)
  }
  return walls
}

// A wall-facing plan. Dimensions on the paper are in metres, just like the
// wall meshes, so the marker, leader lines and interactive prints stay aligned.
const mapWidth = 1.9
const mapHeight = 1.4
const mapScale = .039
const mapY = 1.56
const mapPrint = .284
type PlanPoint = {x:number,z:number}

function floorGuide(wall:Group,room:Room,materials:Materials,targets:Target[],
  controls:Paint[],navigate:Navigate,reduced:boolean) {
  const sign = room.yaw===0 ? 1 : -1
  const projectX = (x:number) => sign*(9-x)*mapScale
  const projectY = (z:number) => sign*(z-depth/2)*mapScale
  const stops = tour.map(id=>{
    const destination = rooms[id]
    const x = projectX(destination.x)
    const y = projectY(destination.z)
    const px = Math.abs(x)<.1 ? 0 : Math.sign(x)*.744
    const py = Math.sign(y)*.495
    return {id,destination,x,y,px,py}
  })
  const ink = '#29262d'
  const red = '#de3627'
  // There are only two orientations for the five wall plans.
  const map = materials.plans.get(sign) ?? canvasMap(mapWidth*1000,mapHeight*1000,c=>{
    c.fillStyle = '#fff7e7'
    c.fillRect(0,0,c.canvas.width,c.canvas.height)
    c.translate(c.canvas.width/2,c.canvas.height/2)
    c.scale(1000,1000)
    c.lineJoin = 'round'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    function disc(x:number,y:number,r:number,color:string) {
      c.beginPath()
      c.arc(x,y,r,0,Math.PI*2)
      c.fillStyle = color
      c.fill()
    }
    // The color fields are kept clear of labels where the live pin travels.
    for (const {destination:r,x,y} of stops) {
      c.fillStyle = r.color + '8c'
      c.fillRect(x-r.width*mapScale/2,-y-depth*mapScale/2,r.width*mapScale,depth*mapScale)
    }
    for (const {destination:r,x,y} of stops) {
      c.save()
      c.translate(x,-y)
      c.rotate(room.yaw+Math.PI-r.yaw)
      c.strokeStyle = ink
      c.lineWidth = .009
      c.lineCap = 'square'
      for (const side of sides) {
        for (const [lo,hi] of segments(r,side)) {
          const offset = side==='front' || side==='rear' ? depth/2 : r.width/2
          c.beginPath()
          c.moveTo(lo*mapScale,-offset*mapScale)
          c.lineTo(hi*mapScale,-offset*mapScale)
          c.stroke()
        }
        c.rotate(Math.PI/2)
      }
      c.restore()
    }
    for (const {x,y,px,py} of stops) {
      const anchor = -Math.sign(y)*.272
      const elbow = px ? px-Math.sign(px)*.174 : x
      c.beginPath()
      c.moveTo(px,-py)
      c.lineTo(elbow,-py)
      if (px) c.lineTo(elbow-Math.sign(px)*.16,anchor)
      c.lineTo(x,anchor)
      c.strokeStyle = ink
      c.lineWidth = .005
      c.stroke()
      disc(x,anchor,.016,ink)
      c.fillStyle = ink
      c.fillRect(px-mapPrint/2-.004,-py-mapPrint/2-.004,mapPrint+.008,mapPrint+.008)
    }
    const legendY = -sign*.495+.048
    disc(-.144,legendY,.024,red)
    disc(-.144,legendY,.008,'#fff')
    c.fillStyle = ink
    c.font = '600 47px "Inter Tight", Arial'
    c.translate(.047,legendY)
    c.scale(.001,.001)
    c.fillText('You are here',0,0,360)
  })
  materials.plans.set(sign,map)
  frame(wall,0,mapY,mapWidth,mapHeight)
  plane(wall,mapWidth,mapHeight,[0,mapY,.12],new MeshBasicMaterial({map}))
  const labels = stops.map(({id,destination:r,x,y,px,py})=>{
    const mount = new Group()
    const scale = mapPrint/1.4
    mount.position.set(px,mapY+py-1.61*scale,.125-.12*scale)
    mount.scale.setScalar(scale)
    wall.add(mount)
    const poster = createPrint(mount,id,0,reduced,materials.art.get(id)!)
    targets.push({surface:poster.surface,aim:poster.aim,action:()=>navigate(id)})
    controls.push(poster.paint)
    const name = inscription(wall,[x,mapY+Math.sign(y)*.14,.126],
      r.width*mapScale-.028,.086,r.title,52,0x29262d)
    return {id,name,home:name.position.clone()}
  })

  // Only this small overlay moves. No canvas repaint or texture upload per frame.
  const marker = canvasMap(160,160,c=>{
    c.fillStyle = red
    c.strokeStyle = '#fff'
    c.lineWidth = 10
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(48,49)
    c.lineTo(80,8)
    c.lineTo(112,49)
    c.arc(80,80,45,-Math.PI/4,Math.PI*1.25)
    c.closePath()
    c.fill()
    c.stroke()
    c.fillStyle = '#fff'
    c.beginPath()
    c.arc(80,80,14,0,2*Math.PI)
    c.fill()
  })
  const pin = plane(wall,.108,.108,[0,mapY,.128],new MeshBasicMaterial({
    map:marker,transparent:true,depthWrite:false,
  }))
  let current:Chapter|undefined
  return (head:PlanPoint,forward:PlanPoint)=>{
    const here = roomAt(head).id
    if (current!==here) {
      current = here
      for (const {id,name,home} of labels) {
        // Leave the occupied room clear for the moving pin.
        name.position.copy(home)
        if (id===here) name.position.set(0,mapY+sign*.495+.034,.126)
        name.scale.setScalar(id===here ? 1.34 : 1)
      }
    }
    pin.position.set(projectX(head.x),mapY+projectY(head.z),.128)
    if (Math.hypot(forward.x,forward.z)>.01) pin.rotation.z = Math.atan2(sign*forward.x,sign*forward.z)
  }
}

export function installRoom(group: Group, room: Room, materials: Materials, targets: Target[], navigate: Navigate,
  content: typeof portfolio, onContact: (id:string)=>void, reduced: boolean) {
  group.position.set(room.x,0,room.z)
  group.rotation.y = room.yaw
  const blockers: Mesh[] = []
  const {front,right,rear,left} = architecture(group,room,materials,blockers)
  const controls: Paint[] = []
  const locate = floorGuide(rear,room,materials,targets,controls,navigate,reduced)
  const artist = room.id==='Gallery' ? installArtistWalls(left,right,targets,content,onContact,reduced) : undefined
  if (artist) {
    controls.push(...artist.controls)
    tour.filter(id=>id!==room.id).forEach((id,i)=>{
      const x = (i-1.5)*1.7
      frame(front,x,1.61,1.4,1.4)
      const poster = createPrint(front,id,x,reduced,materials.art.get(id)!)
      targets.push({surface:poster.surface,aim:poster.aim,action:()=>navigate(id)})
      controls.push(poster.paint)
    })
    inscription(front,[0,2.96,.04],2.65,.46,content.name,352,0xffefcd,'Pixelify Sans')
  }
  return {controls,blockers,locate,release:()=>artist?.release()}
}

import {
  BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, RepeatWrapping, SRGBColorSpace,
} from 'three'
import type portfolio from '../content.json'
import {createGold} from './gold'
import {createPrint, print} from './poster'
import {depth, openingWidth, rooms, segments, sides, tour, wallInset, type Chapter, type Room, type Side} from './floor-plan'
import {installArtistWall} from './artist-walls'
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

function lettering(c:CanvasRenderingContext2D, text:string, size:number, font:string, weight:number) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = weight + ' ' + size + 'px "' + font + '", Arial, sans-serif'
  c.fillText(text, c.canvas.width/2, c.canvas.height/2, c.canvas.width-8)
}

export function inscription(parent: Group, position: Point, width: number, height: number, text: string,
  size: number, color = 0xffefd2, font = 'Inter Tight') {
  const map = canvasMap(Math.ceil(width*900),Math.ceil(height*900), c => {
    c.fillStyle = '#fff'
    lettering(c,text,size,font,600)
  })
  return plane(parent,width,height,position,new MeshBasicMaterial({
    color, map, transparent:true, depthWrite:false, toneMapped:false,
  }))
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

// A thin face mounted just clear of the wall, without the art frames' trim.
export function darkPlate(wall:Group,x:number,y:number,width:number,height:number) {
  timber(wall,[width,height,.032],[x,y,.025],0x16171c)
  const shade = canvasMap(256,256,c=>{
    c.shadowColor = '#000'
    c.shadowBlur = 10
    c.fillRect(19,19,218,218)
  })
  plane(wall,width*1.17,height*1.17,[x,y-.025,.004],new MeshBasicMaterial({
    map:shade,transparent:true,opacity:.53,depthWrite:false,
  }))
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
  floor.wrapS = floor.wrapT = RepeatWrapping
  const art = new Map(tour.filter(id=>id!=='Gallery').map(id=>[id,print(id)]))
  const miniatures = new Map(tour.map(id=>[id,print(id,true)]))
  const plans = new Map<number,CanvasTexture>()
  const gold = createGold()
  // Each destination is named over two doorways. Share the print and
  // material, and let the beam's world position pick out individual letters.
  const signs = new Map(tour.map(id=>{
    const mask = canvasMap(1728,288,c=>{
      c.fillStyle = '#f00'
      c.shadowBlur = 24
      c.shadowColor = '#000c'
      lettering(c,rooms[id].title.toUpperCase(),158,'Inter Tight',760)
    })
    return [id,gold.decal(mask,0xffce72,14)]
  }))
  function release() {
    for (const textures of [art,miniatures,plans]) textures.forEach(texture=>texture.dispose())
    signs.forEach(sign=>sign.uniforms.mask.value.dispose())
  }
  return {wall,floor,art,miniatures,plans,gold,signs,release}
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
      materials.gold.trim(wall,hi-lo,x,.15)
    }
    const door = room.doors[side]
    if (door!==undefined) {
      addWall(openingWidth,.9,door,height-.45)
      const next = side==='right' || (side==='rear' && (room.id==='Gaming' || room.id==='Apps'))
      const neighbor = rooms[tour[(tour.indexOf(room.id)+(next?1:4))%tour.length]]
      const sign = new Mesh(new PlaneGeometry(1.92,.32),materials.signs.get(neighbor.id)!)
      sign.position.set(door,3.28,.012)
      wall.add(sign)
    }
    materials.gold.trim(wall,width,0,3.64)
  }
  const floor = timber(group,[room.width,.1,depth],[0,-.05,0],0xf6e5dc)
  floor.material.map = materials.floor
  // Lay the boards in gallery coordinates so they continue across openings
  // even where the adjoining rooms differ in width or face opposite ways.
  const {position,uv} = floor.geometry.attributes
  const direction = Math.cos(room.yaw)
  for (let i=0;i<position.count;i++) {
    const x = room.x + direction*position.getX(i)
    const z = room.z + direction*position.getZ(i)
    uv.setXY(i,x/depth,-z/depth)
  }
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

// Measurements are in wall-local metres. The diagram can shrink independently
// of the posters, their captions and the combined selection targets.
const mapWidth = .95
const mapHeight = 1.12
const mapScale = .015
const mapPrint = .24
const column = .325
const row = .37
type PlanPoint = {x:number,z:number}

function floorGuide(right:Group,room:Room,materials:Materials,targets:Target[],
  controls:Paint[],navigate:Navigate,reduced:boolean) {
  // Keep the guide alongside the next opening. In TV × Mobile and Mobile
  // apps that opening is just around the corner on the rear wall.
  const edge = room.doors.right === undefined
    ? depth/2-wallInset
    : room.doors.right-openingWidth/2
  const guide = new Group()
  // A small depth offset keeps the print clear of the wall in both eyes.
  guide.position.set(edge-.28-mapWidth/2,1.56,.003)
  right.add(guide)

  // Facing the right wall, local +Z is right on the plan and +X is up.
  const sign = room.yaw===0 ? 1 : -1
  const projectX = (z:number) => sign*(z-depth/2)*mapScale
  const projectY = (x:number) => sign*(x-9)*mapScale
  const stops = tour.map(id=>{
    const destination = rooms[id]
    const x = projectX(destination.z)
    const y = projectY(destination.x)
    // The two larger rooms share a column. Stagger their prints opposite
    // the three smaller rooms, drawing the outer two in toward the plan.
    const pair = destination.z>depth/2
    const middle = !pair && Math.abs(y)<.03
    const px = Math.sign(x)*(pair || middle ? column : .213)
    const py = .03 + (middle ? 0 : Math.sign(y)*(pair ? row*.55 : row))
    return {id,destination,x,y,px,py,pair,middle}
  })

  // Two wall orientations share the same gold linework across the five rooms.
  const density = 1600
  const mask = materials.plans.get(sign) ?? canvasMap(mapWidth*density,mapHeight*density,c=>{
    c.translate(c.canvas.width/2,c.canvas.height/2)
    c.scale(density,density)
    c.lineJoin = 'round'
    c.lineCap = 'square'
    // Bake a soft fringe around the metal for a single texture read in XR.
    c.strokeStyle = '#f00'
    c.shadowBlur = 16
    c.shadowColor = '#000c'
    c.lineWidth = .005
    c.beginPath()
    for (const {destination:r,x,y} of stops) {
      c.save()
      c.translate(x,-y)
      c.rotate(room.yaw+right.rotation.y-r.yaw)
      for (const side of sides) {
        const offset = side==='front' || side==='rear' ? depth/2 : r.width/2
        for (const [lo,hi] of segments(r,side)) {
          c.moveTo(lo*mapScale,-offset*mapScale)
          c.lineTo(hi*mapScale,-offset*mapScale)
        }
        c.rotate(Math.PI/2)
      }
      c.restore()
    }
    c.stroke()
    c.lineWidth = .003
    for (const {x,y,px,py,pair,middle} of stops) {
      const side = Math.sign(x)
      const anchor = side*.085
      const elbow = .145
      c.beginPath()
      c.moveTo(anchor,-y)
      c.lineTo(side*elbow,-y)
      if (middle || pair) {
        const end = px-side*mapPrint/2
        const rise = pair ? Math.sign(y)*.047 : 0
        if (pair) c.lineTo(side*(elbow+Math.abs(rise)),-y-rise)
        c.lineTo(end,-y-rise)
      } else {
        // The top print connects beneath its title, the bottom at its top edge.
        c.lineTo(px,-y-Math.sign(y)*(Math.abs(px)-elbow))
        c.lineTo(px,-py+(py>0 ? .186 : -mapPrint/2))
      }
      c.stroke()
      c.beginPath()
      c.arc(anchor,-y,.007,0,Math.PI*2)
      c.fillStyle = '#f00'
      c.fill()
    }
  })
  materials.plans.set(sign,mask)
  const face = new Mesh(new PlaneGeometry(mapWidth,mapHeight),materials.gold.decal(mask,0xe2b26c,36))
  // Paint beneath the transparent position marker from every viewing angle.
  face.renderOrder = -1
  guide.add(face)
  for (const {id,destination,px,py} of stops) {
    const mount = new Group()
    const scale = mapPrint/1.4
    mount.position.set(px,py-1.61*scale,.004-.12*scale)
    mount.scale.setScalar(scale)
    guide.add(mount)
    const poster = createPrint(mount,id,0,reduced,materials.miniatures.get(id)!,true)
    const title = inscription(guide,[px,py-.151,.004],.296,.059,destination.title,38,0xfff2d7)
    const action = ()=>navigate(id)
    targets.push({surface:poster.surface,aim:poster.aim,action},{surface:title,action})
    controls.push((hover,time,dt)=>{
      if (hover.has(title)) {
        hover.add(poster.surface)
        poster.aim.set(.5,0)
      }
      title.material.color.setHex(hover.has(poster.surface) ? 0xffcf79 : 0xfff2d7)
      poster.paint(hover,time,dt)
    })
  }

  // Only this small overlay moves. No canvas repaint or texture upload per frame.
  const marker = canvasMap(160,160,c=>{
    c.fillStyle = '#ff5941'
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
  const pin = plane(guide,.054,.054,[0,0,.008],new MeshBasicMaterial({
    map:marker,transparent:true,depthWrite:false,
  }))
  return (head:PlanPoint,forward:PlanPoint)=>{
    pin.position.set(projectX(head.z),projectY(head.x),.008)
    if (Math.hypot(forward.x,forward.z)>.01) pin.rotation.z = Math.atan2(-sign*forward.z,sign*forward.x)
  }
}

export function installRoom(group: Group, room: Room, materials: Materials, targets: Target[], navigate: Navigate,
  content: typeof portfolio, onContact: (id:string)=>void, reduced: boolean) {
  group.position.set(room.x,0,room.z)
  group.rotation.y = room.yaw
  const blockers: Mesh[] = []
  const {front,right,left} = architecture(group,room,materials,blockers)
  const controls: Paint[] = []
  const locate = floorGuide(right,room,materials,targets,controls,navigate,reduced)
  const artist = room.id==='Gallery' ? installArtistWall(left,targets,content,onContact,reduced) : undefined
  if (artist) {
    controls.push(...artist.controls)
    tour.filter(id=>id!=='Gallery').forEach((id,i)=>{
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

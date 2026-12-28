import {
  CanvasTexture, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector2,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {createPlant} from './plant'

type XYZ = [number, number, number]
export function block(group: Group, size: XYZ, xyz: XYZ, color: number, radius = .025) {
  const mesh = new Mesh(new RoundedBoxGeometry(...size, radius > .08 ? 4 : 2, radius),
    new MeshStandardMaterial({color, roughness: .64}))
  mesh.position.set(...xyz)
  group.add(mesh)
  return mesh
}

function turned(group: Group, profile: number[][], xyz: XYZ, color: number) {
  const points = profile.map(([r,y]) => new Vector2(r,y))
  const mesh = new Mesh(new LatheGeometry(points, 40), new MeshStandardMaterial({color, roughness: .49}))
  mesh.position.set(...xyz)
  group.add(mesh)
  return mesh
}

// Large area lights and contact shadows are drawn in the local plane of each
// surface. They move with the furniture, without a shadow pass on every scroll.
function softBox(ratio: number, blur: number, radius: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.ceil(512 / ratio)
  const c = canvas.getContext('2d')!
  c.shadowColor = '#fff'
  c.shadowBlur = blur
  c.shadowOffsetX = 512
  c.beginPath()
  c.roundRect(-512 + blur, blur, 512 - blur * 2, canvas.height - blur * 2, radius)
  c.fill()
  return new CanvasTexture(canvas)
}
export function wash(group: Group, xyz: XYZ, width: number, height: number, color: number, opacity: number,
  map: CanvasTexture, horizontal = false) {
  const plane = new Mesh(new PlaneGeometry(width,height), new MeshBasicMaterial({
    map, color, transparent: true, depthWrite: false, opacity,
  }))
  plane.position.set(...xyz)
  if (horizontal) plane.rotation.x = -Math.PI / 2
  group.add(plane)
  return plane
}

function wall(group: Group) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const g = canvas.getContext('2d')!
  const paint = g.createLinearGradient(0,0,0,768)
  paint.addColorStop(0,'#1d132e')
  paint.addColorStop(.42,'#282045')
  paint.addColorStop(.62,'#201426')
  paint.addColorStop(1,'#170f21')
  g.fillStyle = paint
  g.fillRect(0,0,1024,768)
  function light(x: number, y: number, r: number, color: string) {
    const glow = g.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,color)
    glow.addColorStop(1,color + '00')
    g.fillStyle = glow
    g.fillRect(0,0,1024,768)
  }
  light(255,282,180,'#74365a')
  light(750,293,159,'#be4a27')
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const plane = new Mesh(new PlaneGeometry(12,9), new MeshBasicMaterial({map}))
  plane.position.set(0,1.5,-.48)
  group.add(plane)
  const halo = wash(group,[0,2.09,-.47],6.45,4.46,0x805cff,.88,softBox(1.42,87,32))
  const lampLight = wash(group,[2.64,2.46,-.46],2.67,2.67,0xff993c,.84,softBox(1,148,104))
  return {halo,lampLight,backdrop:plane}
}

function stack(group: Group, xyz: XYZ, colors: number[]) {
  const books = new Group()
  books.position.set(...xyz)
  colors.forEach((color,i)=>{
    const book = block(books,[.57 - .05 * i,.067,.42],[0,.035+i*.067,0],color,.014)
    book.rotation.y = [0,.13,-.055][i]
  })
  group.add(books)
}

function cabinet(group: Group, shade: CanvasTexture) {
  const unit = new Group()
  group.add(unit)
  wash(unit,[0,.008,.29],8,1.66,0x200f22,.99,shade,true)
  for (const x of [-2.62,-1.42,1.42,2.62]) {
    const leg = new Mesh(new CylinderGeometry(.08,.05,.25,16),new MeshStandardMaterial({color:0x984335}))
    leg.position.set(x,.115,.47)
    leg.rotation.z = x * .05
    unit.add(leg)
  }
  block(unit,[6.0,.59,.87],[0,.493,.135],0x7e3a36,.077)
  block(unit,[6.02,.098,.9],[0,.765,.15],0xd27652,.042)
  // Staggered drawer fronts with recessed central audio equipment.
  for (const side of [-1,1]) {
    for (const x of [1.32,2.415]) {
      block(unit,[1.065,.455,.075],[side*x,.475,.576],0xc26039,.034)
      block(unit,[.27,.033,.046],[side*x,.555,.63],0xfcad69,.016)
    }
  }
  block(unit,[1.51,.45,.03],[0,.474,.575],0x381d2c,.015)
  block(unit,[1.33,.15,.21],[0,.334,.594],0x272339,.024)
  block(unit,[.43,.015,.02],[-.296,.35,.70],0x110e2a,.006)
  const led = block(unit,[.042,.016,.02],[.54,.35,.70],0xff6432,.008)
  led.material.emissive.setHex(0xff5f14)
  wash(unit,[0,.818,.22],2.85,.72,0x481c21,.83,shade,true)
  block(unit,[1.98,.132,.275],[0,.884,.19],0x272338,.06)
  stack(unit,[-1.66,.82,.19],[0x964539,0xf6d1a1,0x4d317c])
  stack(unit,[1.61,.82,.24],[0x563247,0xff965c])
  turned(unit,[[0,0],[.115,0],[.158,.04],[.191,.12],[.2,.182],[.18,.25],[.109,.313],[.084,.363],[.08,.44],[0,.44]],[2.48,.814,.135],0x82c3b9)
  return {unit}
}

function readingLight(shelf: Group, shade: CanvasTexture) {
  const lamp = new Group()
  lamp.position.set(-.39,.05,.26)
  lamp.scale.setScalar(.88)
  shelf.add(lamp)
  wash(lamp,[0,.005,0],.85,.75,0x50272a,.7,shade,true)
  turned(lamp,[[0,0],[.209,0],[.23,.015],[.23,.044],[.22,.057],[.12,.072],[.092,.097],[.084,.18],[.073,.58],[0,.58]],[0,0,0],0xff7731)
  const bulb = new Mesh(new SphereGeometry(.155,24,16),new MeshBasicMaterial({color:0xffebae}))
  bulb.position.y = .525
  lamp.add(bulb)
  const dome = turned(lamp,[[0,.51],[.43,.51],[.467,.522],[.487,.545],[.489,.572],[.475,.656],[.45,.73],[.404,.799],[.344,.852],[.27,.895],[.192,.922],[.105,.938],[0,.945]],[0,0,0],0xff7923)
  dome.material.emissive.setHex(0xff590e)
  dome.material.emissiveIntensity = .85
  wash(lamp,[0,.012,.075],1.5,.85,0xffb354,.7,shade,true)
  return lamp
}

function gallery(group: Group, shade: CanvasTexture) {
  const art = new Group()
  group.add(art)
  art.position.set(-2.89,2.34,-.42)
  wash(art,[.08,-.08,-.05],2.15,2.65,0x1a1424,.85,shade)
  block(art,[1.26,1.66,.073],[0,0,0],0x673034)
  block(art,[1.17,1.57,.028],[0,0,.038],0xffdaa7,.01)
  const circle = new Mesh(new CylinderGeometry(.308,.308,.018,64),new MeshBasicMaterial({color:0xff6844}))
  circle.rotation.x = Math.PI / 2
  circle.position.set(.14,.24,.06)
  art.add(circle)
  block(art,[.26,.67,.155],[-.206,-.22,.054],0x66398f,.077).rotation.z=-.74
  block(art,[.26,.50,.155],[.18,-.36,.054],0xe74c36,.077).rotation.z=-.74
  const shelf = new Group()
  group.add(shelf)
  shelf.position.set(3.02,2.04,-.37)
  wash(shelf,[0,-.06,-.098],2.35,.51,0x23102d,.78,shade)
  block(shelf,[1.82,.095,.58],[0,0,.19],0xb55a42,.043)
  const lamp = readingLight(shelf,shade)
  for (const [i,color] of [0xce613f,0xffc65d,0x805fc2,0xf5d7aa,0xd6493b,0x725995].entries()) {
    const height = [.46,.52,.41,.48,.38,.45][i]
    const book = block(shelf,[.097,height,.266],[.13 + i*.105,.046+height/2,.18],color,.016)
    if (i===5) {book.rotation.z=.32;book.position.x+=.079}
  }
  const plant = createPlant()
  group.add(plant)
  wash(plant,[0,.006,0],1.17,.94,0x1a1428,.95,shade,true)
  return {art,shelf,lamp,plant}
}

function loungeSeating(group: Group, shade: CanvasTexture) {
  const floor = block(group,[12,.18,8],[0,-.09,3.44],0x854749)
  const rug = new Mesh(new CylinderGeometry(2.44,2.44,.027,64),new MeshStandardMaterial({color:0x915a62}))
  rug.position.set(0,.016,2.64)
  rug.scale.z = .63
  group.add(rug)
  const table = new Group()
  group.add(table)
  table.position.set(0,.03,2.36)
  wash(table,[0,.008,0],2.36,1.65,0x462333,.72,shade,true)
  turned(table,[[0,0],[.5,0],[.52,.037],[.465,.093],[.28,.291],[.28,.36],[.53,.435],[0,.447]],[0,0,0],0x9c4834)
  const top = turned(table,[[0,0],[.94,0],[.989,.026],[1,.063],[.986,.102],[.94,.118],[0,.118]],[0,.39,0],0x924130)
  top.scale.x=1.25
  // The two upholstered corners sit nearest the viewer, beyond the coffee table.
  const seating = new Group()
  group.add(seating)
  for (const side of [-1,1]) {
    const arm = block(seating,[1.79,1.01,1.75],[side*2.16,.505,3.95],0xbc4929,.27)
    arm.rotation.y = -side * .25
    const pillow = block(seating,[.87,.87,.41],[side*1.635,1.038,4.04],side<0?0x8a5cbe:0xffad48,.19)
    pillow.rotation.set(-.18,side * -.4,side * -.32)
  }
  return {table,seating,floor}
}

export function furniture(group: Group) {
  const shade = softBox(1.2,88,112)
  return {...wall(group), ...cabinet(group,shade), ...gallery(group,shade), ...loungeSeating(group,shade)}
}

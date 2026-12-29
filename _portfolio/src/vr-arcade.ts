import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Shape, SRGBColorSpace, type Material, type Texture,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import type portfolio from '../content.json'
import {arcade} from './floor-plan'
import {canvasMap, plane} from './gallery'
import {createSeat, doorTop, mergeParts, sedanCowl} from './vr-seats'

type Experience = typeof portfolio.xr.experiences[number]
type XYZ = [number, number, number]

// Distances along the film, in metres. The central normal faces +Z and
// the two ends wrap forward around the chair by about half a metre.
const radius = 1.5
const halfWidth = 1.39
const halfHeight = .61
const cornerRadius = .07
const deckHeight = .242
const displayZ = -.991
const displayY = 1.935

function visorSurface(padding: number, thickness = 0) {
  const w = halfWidth + padding
  const h = halfHeight + padding
  const corner = cornerRadius + padding
  const segments = 112
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  // Sweep pairs of points up the face. Using the same arc for the case,
  // seal and screen keeps their separation constant even at the temples.
  for (let i = 0; i <= segments; i++) {
    // Concentrate samples near the rounded corners at either end.
    const u = .5 * (1 - Math.cos(Math.PI * i / segments))
    const s = (2 * u - 1) * w
    const edge = Math.max(0, Math.abs(s) - w + corner)
    const y = h - corner + Math.sqrt(Math.max(0,corner*corner-edge*edge))
    const x = radius * Math.sin(s/radius)
    const z = radius * (1 - Math.cos(s/radius))
    for (const level of [-y, y]) {
      positions.push(x,level,z)
      uvs.push(u,.5 + level / (2*h))
    }
    const a = 2*i
    if (i) indices.push(a-2,a,a-1, a-1,a,a+1)
  }
  if (thickness) {
    // Close the rear and all four edges. Keep the front normals independent
    // of the reveal at the rim.
    const count = positions.length/3
    const rear = indices.map(i=>i+count).reverse()
    indices.push(...rear)
    for (let i=0;i<count;i++) {
      positions.push(positions[3*i],positions[3*i+1],positions[3*i+2]-thickness)
      uvs.push(uvs[2*i],uvs[2*i+1])
    }
    function rim(a:number,b:number) {
      const j = positions.length/3
      for (const k of [a,b,a+count,b+count]) {
        positions.push(positions[k*3],positions[k*3+1],positions[k*3+2])
        uvs.push(uvs[k*2],uvs[k*2+1])
      }
      indices.push(j,j+2,j+1,j+1,j+2,j+3)
    }
    for (let i=2;i<count;i+=2) {
      rim(i-2,i)
      rim(i+1,i-1)
    }
    rim(1,0)
    rim(count-2,count-1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Arcade marquees use the case study's title and credit, with matching
// motifs on the outside of each cabinet.
function artwork(experience: Experience, side: boolean) {
  const driving = experience.id === 'driving'
  const accent = driving ? '#59cdff' : '#ffbd66'
  const ink = driving ? '#112449' : '#432134'
  return canvasMap(side ? 512 : 1536, side ? 512 : 256, c => {
    const {width:w,height:h} = c.canvas
    const g = c.createLinearGradient(0,0,w,h)
    g.addColorStop(0,driving?'#194fb2':'#bb4f23')
    g.addColorStop(.36,ink)
    g.addColorStop(1,driving?'#091629':'#261929')
    c.fillStyle = g
    c.fillRect(0,0,w,h)
    c.save()
    c.translate(205,side ? 245 : 128)
    c.scale(side ? 1.56 : .85,side ? 1.56 : .85)
    c.lineWidth = 16
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = '#fff'
    if (driving) {
      c.stroke(new Path2D('M-92 40V-4L-72-21L-56-60Q-51-68-40-68H40Q51-68 56-60L72-21L92-4V40ZM-72-21H72M-78 43V63M78 43V63M-61 9H-41M61 9H41'))
    } else {
      c.stroke(new Path2D('M0-68C-70-103-104-48-66 10C-53 31-59 83-38 83C-17 83-23 23 0 23C23 23 17 83 38 83C59 83 53 31 66 10C104-48 70-103 0-68ZM-39-39Q-32-50-14-45'))
    }
    c.restore()
    for (let i=0;i<3;i++) {
      c.fillStyle = [accent,driving?'#2681fc':'#ff7a32','#fff'][i]
      c.save()
      c.translate((side ? w-16 : w-180) + i*86,0)
      c.transform(1,0,-.43,1,0,0)
      c.fillRect(0,0,side?55:58,h)
      c.restore()
    }
    if (side) return
    c.fillStyle = '#fff'
    c.textBaseline = 'middle'
    c.font = '850 144px "Inter Tight", Arial, sans-serif'
    c.fillText(experience.title,370,100,890)
    c.fillStyle = accent
    c.font = '700 53px "Inter Tight", Arial, sans-serif'
    c.letterSpacing = '9px'
    c.fillText(experience.credit.toUpperCase(),380,202,880)
  })
}

// Share the normals along the curved, bevelled edges of solid colour panels.
function smoothTrim(geometry:BufferGeometry) {
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('normal')
  const joined = mergeVertices(geometry)
  joined.computeVertexNormals()
  return joined
}

// Trace the quadratic window line between two positions along the cabin.
function windowLine(path:Shape, start:number, end:number, drop:number) {
  const y = (z:number)=>deckHeight + doorTop(z) - drop
  const mid = (start+end)/2
  path.quadraticCurveTo(mid,2*y(mid)-(y(start)+y(end))/2,end,y(end))
}

// Continue the window line from the pillar into a rounded return at the
// back of the seats. The shell, illuminated inlay and liner share this path.
function doorEdge(path:Shape, drop:number, inset:number) {
  const start = -.03, end = .806, rear = .99-inset
  windowLine(path,start,end,drop)
  const y = deckHeight+doorTop(end)-drop
  const radius = rear-end
  path.bezierCurveTo(end+.61*radius,y+.15*radius,
    rear,y-.18*radius,rear,y-.85*radius)
}

// The sedan's outer door is part of the same continuous panel as the
// canopy and windshield pillar. The dental side stays open to the chair.
function flank(inset: number, thickness: number, driving: boolean) {
  const path = new Shape()
  const back = -1.23 + inset*.14
  const top = 3.16 - inset*.14
  path.moveTo(back,.203)
  path.lineTo(back,3.07)
  path.quadraticCurveTo(back,top,-1.10,top)
  path.lineTo(-.03-inset,top)
  path.quadraticCurveTo(.12-inset,top,.12-inset,3.01)
  path.lineTo(.12-inset,2.78)
  if (driving) {
    const drop = .042+inset
    const sill = deckHeight+doorTop(-.03)-drop
    path.bezierCurveTo(.12-inset,2.54,-.25-inset,1.92,-.25-inset,1.42)
    path.bezierCurveTo(-.25-inset,sill+.10,-.205-inset,sill-.008,-.03,sill)
    doorEdge(path,drop,inset)
    path.lineTo(.99-inset,.55)
    path.bezierCurveTo(.99-inset,.398,1.16-inset,.406,1.16-inset,.263)
  } else {
    path.bezierCurveTo(.12-inset,2.54,-.22-inset,2.52,-.22-inset,2.15)
    path.lineTo(-.22-inset,1.27)
    path.bezierCurveTo(-.22-inset,.68,1.16-inset,.78,1.16-inset,.42)
  }
  path.lineTo(1.16-inset,.203)
  path.closePath()
  const geometry = new ExtrudeGeometry(path,{depth:thickness,bevelEnabled:true,
    bevelSize:.018,bevelThickness:.014,bevelSegments:2,curveSegments:driving ? 24 : 12})
  geometry.translate(0,0,-thickness/2).rotateY(-Math.PI/2)
  return driving ? smoothTrim(geometry) : geometry
}

// Line the cabinet wall from the upholstered inner panel to the side inlay.
// The cap turns down with the liner so there is no freestanding door end.
function doorLiner(cap:boolean) {
  const path = new Shape()
  const bevel = cap ? .013 : .024
  const width = cap ? .155 : .16
  const drop = cap ? .019 : .052
  const front = -.81
  const y = (z:number)=>deckHeight+doorTop(z)-drop
  path.moveTo(front,y(front))
  windowLine(path,front,-.03,drop)
  doorEdge(path,drop,cap ? .023 : .029)
  if (cap) {
    path.quadraticCurveTo(.967,y(.806)-.16,.927,y(.806)-.16)
    path.quadraticCurveTo(.926,y(.806)-.028,.806,y(.806)-.05)
    windowLine(path,.806,front,drop+.05)
  } else {
    // Mould the foot light directly into the end of the liner.
    path.lineTo(.961,.55)
    path.bezierCurveTo(.961,.382,1.172,.451,1.172,.335)
    path.lineTo(1.172,deckHeight+.016)
    path.lineTo(front,deckHeight+.016)
  }
  path.closePath()
  const depth = width-2*bevel
  const geometry = new ExtrudeGeometry(path,{depth,bevelSize:bevel,bevelThickness:bevel,
    bevelSegments:3,curveSegments:12})
  return smoothTrim(geometry.translate(0,0,-depth/2).rotateY(-Math.PI/2))
}

// Sweep the base of the windshield from the dashboard into the door
// shoulders. The upper edge tucks behind the curved display.
function windshieldBase() {
  const positions:number[] = []
  const indices:number[] = []
  const rows = 6
  const glassY = displayY - halfHeight
  for (let i=-63;i<=63;i++) {
    const x = i*.02
    const shoulder = MathUtils.smoothstep(Math.abs(x),.94,1.26)
    const {back,top} = sedanCowl(MathUtils.clamp(x,-1.06,1.06))
    const baseY = deckHeight + top - .073
    const baseZ = back + .031 + .443*shoulder
    const glassZ = displayZ + radius - Math.sqrt(radius*radius-x*x) - .053
    for (let j=0;j<=rows;j++) {
      const t = j/rows
      const k = positions.length/3
      // Ease out of the pad, then turn upright against the glass.
      positions.push(x,MathUtils.lerp(baseY,glassY,t),MathUtils.lerp(baseZ,glassZ,1-(1-t)**3))
      const prev = k-rows-1
      if (i>-63 && j>0) indices.push(prev-1,k-1,prev,prev,k-1,k)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function createArcade(experience: Experience, image: Texture) {
  const driving = experience.id === 'driving'
  const object = new Group()
  object.name = experience.title
  const cabinet = new Group()
  object.add(cabinet)
  const shell = new MeshStandardMaterial({color:driving ? 0x364462 : 0xfff2dc,roughness:.32,metalness:.17})
  const trim = new MeshStandardMaterial({color:0x171b2a,roughness:.39,metalness:.18})
  const rubber = new MeshStandardMaterial({color:0x0b0d19,roughness:.86})
  const deck = new MeshStandardMaterial({color:driving ? 0x455064 : 0xc7b9aa,roughness:.55})
  const light = new MeshBasicMaterial({color:driving ? 0x53cfff : 0xffb55e})
  const enamel = new MeshStandardMaterial({color:driving ? 0x354159 : 0xf3f2ed,roughness:.26})
  function box(size:XYZ,position:XYZ,material:Material,bevel=.02) {
    const panel = new Mesh(new RoundedBoxGeometry(...size,bevel > .03 ? 2 : 1,bevel),material)
    panel.position.set(...position)
    cabinet.add(panel)
    return panel
  }
  const {width:w,depth:d} = arcade
  const shade = canvasMap(512,512,c=>{
    c.shadowColor = '#080815'
    c.fillStyle = '#080815'
    for (const blur of [46,16]) {
      c.shadowBlur = blur
      c.fillRect(82,82,348,348)
    }
  })
  plane(object,w*1.42,d*1.42,[0,.006,0],
    new MeshBasicMaterial({map:shade,transparent:true,depthWrite:false,opacity:.93})).rotation.x = -Math.PI/2
  box([w-.14,.09,d-.15],[0,.046,0],rubber,.043)
  box([w-.04,.036,d-.04],[0,.103,0],light)
  box([w,.112,d],[0,.168,0],trim,.052)
  box([w-.27,.04,d-.18],[0,.222,0],deck)
  box([driving ? 2.53 : w-.23,2.87,.142],[0,1.643,-1.20],trim,.055)
  box([.64,.65,.18],[0,displayY,-1.09],trim,.034)
  if (driving) {
    cabinet.add(new Mesh(windshieldBase(),deck))
  } else {
    for (let i=-7;i<=7;i++) box([.09,1.39,.07],[.16*i,.953,-1.11],rubber)
  }
  const decal = new MeshBasicMaterial({map:artwork(experience,true)})
  // The sedan uses a thinner shell. Keep the inlay around the door and
  // the artwork, vents and handles flush with its outer face.
  const wall = driving ? 1.2795 : 1.334
  const skins = driving ? [.023,.037,.054] : [.087,.11,.145]
  const outside = wall + skins[2]/2 + .014
  for (const side of [-1,1]) {
    for (const [inset,thickness,material] of [
      [0,skins[0],trim],[.065,skins[1],light],[.103,skins[2],shell],
    ] as const) {
      const panel = new Mesh(flank(inset,thickness,driving),material)
      panel.position.x = side*wall
      cabinet.add(panel)
    }
    plane(object,.78,.78,[side*(outside+.0025),1.9,-.76],decal).rotation.y = side*Math.PI/2
    for (let i=0;i<5;i++) {
      box([.023,.047,.53],[side*(outside-.0065),1.30-i*.079,-.78],trim)
    }
    if (driving) {
      for (const cap of [false,true]) {
        const liner = new Mesh(doorLiner(cap),cap ? rubber : trim)
        liner.position.x = side*(cap ? 1.1805 : 1.19)
        cabinet.add(liner)
      }
      // A flush exterior pull follows the rise of the window on each side.
      const pull = deckHeight+doorTop(.59)-.224
      box([.018,.064,.253],[side*(outside-.0065),pull,.59],rubber,.009).rotation.x = -.185
      box([.022,.038,.213],[side*(outside-.0025),pull+.006,.59],deck,.011).rotation.x = -.185
      box([.112,.076,.022],[side*1.19,.302,1.193],rubber,.011)
      box([.086,.043,.016],[side*1.19,.302,1.201],light,.008)
    } else {
      box([.046,.022,2.16],[side*1.12,.243,0],trim)
      box([.017,.014,2.13],[side*1.12,.252,0],light)
      box([.205,.19,.414],[side*1.203,.301,.989],shell,.046)
      box([.136,.052,.022],[side*1.203,.307,1.197],light)
    }
  }

  // The canopy and independent screen share the finish of the side panels.
  box([driving ? 2.54 : 2.63,.49,1.49],[0,2.94,-.49],shell,.07)
  box([driving ? 2.51 : 2.57,.46,.16],[0,2.939,.222],trim,.043)
  box([2.27,.035,.104],[0,2.686,.114],light)
  plane(object,2.40,.40,[0,2.94,.305],new MeshBasicMaterial({map:artwork(experience,false)}))

  const visor = new Group()
  visor.name = 'Curved headset'
  visor.position.set(0,displayY,displayZ)
  object.add(visor)
  for (const [pad,depth,z,material] of [
    [.043,.078,-.015,enamel],[.012,.024,-.004,rubber],
  ] as const) {
    const layer = new Mesh(visorSurface(pad,depth),material)
    layer.position.z = z
    visor.add(layer)
  }
  image.colorSpace = SRGBColorSpace
  image.anisotropy = 4
  // Use just the windshield from the 1024 × 768 driving still. The cabin
  // supplies the dash and wheel. Frame the lead car in the driver's lane.
  const left = driving ? 228/1024 : 0
  const height = (1-left) * (4/3) * halfHeight/halfWidth
  image.repeat.set(1-left,height)
  image.offset.set(left,driving ? 1 - 486/768 : 1 - height - .22)
  const display = new Mesh(visorSurface(0),new MeshBasicMaterial({map:image,toneMapped:false}))
  display.name = experience.label + ' screen'
  visor.add(display)
  mergeParts(cabinet)
  const seat = createSeat(driving ? 'driving' : 'dental')
  seat.position.y = deckHeight
  object.add(seat)
  return {object,display,seat,visor}
}

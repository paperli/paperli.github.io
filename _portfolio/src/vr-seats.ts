import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, Shape, TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {canvasMap, plane, shadow} from './gallery'

type Point = [number, number, number]

// Bake the rigid, single-material parts in a group into one draw per finish.
// Keep the group's own transform so the model can still be posed as a unit.
export function mergeParts(group:Group) {
  const batches = new Map<Material,BufferGeometry[]>()
  group.updateWorldMatrix(true,true)
  const inverse = group.matrixWorld.clone().invert()
  group.traverse(node=>{
    if (!(node instanceof Mesh)) return
    const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
    geometry.applyMatrix4(inverse.clone().multiply(node.matrixWorld))
    if (!batches.has(node.material)) batches.set(node.material,[])
    batches.get(node.material)!.push(geometry)
  })
  group.clear()
  for (const [material,geometries] of batches) {
    if (geometries.some(geometry=>!geometry.hasAttribute('uv'))) {
      for (const geometry of geometries) geometry.deleteAttribute('uv')
    }
    group.add(new Mesh(mergeGeometries(geometries),material))
  }
}

function finish(color:number, roughness = .46, metalness = .06) {
  return new MeshStandardMaterial({color,roughness,metalness})
}

function assembly(parent:Group, at:Point, pitch = 0) {
  const group = new Group()
  group.position.set(...at)
  group.rotation.x = pitch
  parent.add(group)
  return group
}

function part(parent:Group, geometry:BufferGeometry, at:Point, material:Material) {
  const mesh = new Mesh(geometry,material)
  mesh.position.set(...at)
  parent.add(mesh)
  return mesh
}

function block(parent:Group, at:Point, size:Point, material:Material, radius = .01) {
  return part(parent,radius ? new RoundedBoxGeometry(...size,radius > .028 ? 2 : 1,radius) :
    new BoxGeometry(...size),at,material)
}

function pin(parent:Group, start:Point, end:Point, radius:number, material:Material, top = radius) {
  const a = new Vector3(...start)
  const b = new Vector3(...end)
  const cylinder = new CylinderGeometry(top,radius,a.distanceTo(b),radius < .02 ? 10 : 24)
  const mesh = part(parent,cylinder,a.clone().lerp(b,.5).toArray(),material)
  mesh.quaternion.setFromUnitVectors(new Vector3(0,1,0),b.sub(a).normalize())
}

function tube(parent:Group, points:Point[], radius:number, material:Material) {
  const curve = new CatmullRomCurve3(points.map(p=>new Vector3(...p)))
  part(parent,new TubeGeometry(curve,points.length*4,radius,6),[0,0,0],material)
}

// Loft rounded cross sections to vary the upholstery's width, slope and padding.
type Section = [y:number, width:number, depth:number, z:number, x?:number]
function cushion(parent:Group, material:Material, sections:Section[], sides = 24) {
  const positions:number[] = []
  const indices:number[] = []
  const round = (n:number)=>Math.sign(n)*Math.sqrt(Math.abs(n))
  for (const [y,w,d,z,x=0] of sections) {
    for (let i=0;i<sides;i++) {
      const angle = 2*Math.PI*i/sides
      positions.push(x+w*.5*round(Math.cos(angle)),y,z+d*.5*round(Math.sin(angle)))
    }
  }
  const last = sides*(sections.length-1)
  for (let i=0;i<sides;i++) {
    const j = (i+1)%sides
    for (let k=0;k<last;k+=sides) {
      indices.push(k+i,k+i+sides,k+j,k+j,k+i+sides,k+j+sides)
    }
    if (i>0 && j>0) indices.push(0,i,j,last,last+j,last+i)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  part(parent,geometry,[0,0,0],material)
}

// Match the single violet dial, speed readout and assistance icons in the
// test-drive still. One small textured face keeps the markings legible up close.
function instruments() {
  const map = canvasMap(576,192,c=>{
    c.fillStyle = '#101119'
    c.fillRect(0,0,576,192)
    c.translate(288,107)
    c.lineCap = 'round'
    c.lineWidth = 11
    const rim = c.createLinearGradient(0,-90,0,66)
    rim.addColorStop(0,'#aa27bc')
    rim.addColorStop(1,'#3228ad')
    c.strokeStyle = rim
    c.beginPath()
    c.arc(0,0,88,.73*Math.PI,2.27*Math.PI)
    c.stroke()
    c.strokeStyle = c.fillStyle = '#f9fafc'
    for (let i=-12;i<=12;i++) {
      const a = .2*i
      const r = i%2 ? 72 : 66
      c.lineWidth = i%2 ? 2 : 4
      c.beginPath()
      c.moveTo(Math.sin(a)*r,-Math.cos(a)*r)
      c.lineTo(Math.sin(a)*78,-Math.cos(a)*78)
      c.stroke()
    }
    c.textAlign = 'center'
    c.font = 'bold 64px Arial'
    c.fillText('100',0,23)
    c.font = '20px Arial'
    c.fillText('km/h',0,51)
    c.fillText('Level 2',-180,46)
    c.stroke(new Path2D('M-214 4A34 34 0 0 1-146 4M-180 4L-164-16M144 37L157-46M216 37L203-46'))
    c.beginPath()
    c.roundRect(166,-30,28,52,9)
    c.stroke()
  })
  return new MeshBasicMaterial({map,toneMapped:false})
}

function carMaterials() {
  return {
    trim: finish(0x363d4a,.47),
    leather: finish(0x566071,.61),
    cloth: finish(0x747e8b,.88),
    rubber: finish(0x1d2029,.86),
    alloy: finish(0xdce3ec,.26,.36),
    stitching: finish(0x98a2ad,.78),
    glass: finish(0x0e121d,.24),
    red: finish(0xcd3935),
  }
}

type Finishes = ReturnType<typeof carMaterials>
const seatX = .475

function frontSeat(cabin:Group, side:number, materials:Finishes) {
  const root = assembly(cabin,[side*seatX,0,.176])
  const {trim,leather,cloth,rubber,alloy,stitching,red} = materials
  // The controls face the door and the buckle faces the centre console.
  for (const x of [-.192,.192]) {
    block(root,[x,.099,.268],[.062,.043,.612],trim)
    block(root,[x,.127,.262],[.045,.028,.53],rubber)
  }
  block(root,[0,.201,.257],[.55,.156,.557],trim,.056)
  block(root,[side*.274,.21,.223],[.018,.089,.294],rubber,.009)
  block(root,[side*.285,.205,.167],[.018,.028,.115],alloy,.009)
  block(root,[side*.285,.219,.266],[.018,.055,.024],alloy,.009).rotation.x = .29
  pin(root,[side*.279,.21,.329],[side*.293,.21,.329],.021,leather)
  const buckle = assembly(root,[-side*.294,.332,.335],-.26)
  block(buckle,[0,0,0],[.045,.172,.067],rubber,.015)
  block(buckle,[0,.086,.015],[.034,.012,.026],red,.005)

  // Wide seat pad with a gently raised front edge and fabric centre panels.
  const pad = assembly(root,[0,.306,.223],.087)
  block(pad,[0,0,0],[.57,.151,.578],leather,.074)
  block(pad,[0,.061,-.04],[.394,.06,.405],cloth,.03)
  for (const s of [-1,1]) {
    block(pad,[s*.227,.05,0],[.122,.126,.491],leather,.061)
    tube(pad,[[s*.262,.074,-.224],[s*.276,.086,-.186],
      [s*.276,.086,.106],[s*.263,.078,.207]],.0026,stitching)
  }
  const seat = assembly(root,[0,.331,.438],.204)
  const back:Section[] = [
    [-.075,.464,.114,.02],[.006,.561,.18,.018],[.179,.554,.168,.016],
    [.391,.532,.15,.02],[.536,.508,.153,.023],[.584,.467,.138,.023],
    [.61,.376,.081,.023],
  ]
  cushion(seat,leather,back)
  block(seat,[0,.193,-.078],[.36,.254,.068],cloth,.034)
  block(seat,[0,.435,-.065],[.36,.232,.068],cloth,.034)
  for (const s of [-1,1]) {
    cushion(seat,leather,[
      [.045,.09,.056,-.063,s*.213],[.126,.132,.146,-.076,s*.214],
      [.331,.119,.137,-.07,s*.203],[.492,.109,.107,-.047,s*.193],
      [.561,.079,.055,-.033,s*.178],
    ])
    // The piping follows a fixed longitude of each rounded cross section.
    tube(seat,back.map(([y,w,d,z])=>[s*.465*w,y,z+.354*d]),.003,stitching)
  }
  // Rear map pocket, twin height adjusters and a separate padded head restraint.
  cushion(seat,trim,[[.061,.328,.025,.098],[.082,.392,.042,.097],
    [.28,.395,.046,.097],[.306,.388,.04,.097]])
  block(seat,[0,.305,.099],[.368,.008,.031],rubber,.004)
  block(seat,[0,.3,.119],[.384,.02,.011],leather,.005)
  for (const x of [-.081,.081]) {
    pin(seat,[x,.596,.02],[x,.626,.02],.024,trim)
    pin(seat,[x,.626,.02],[x,.739,-.004],.012,alloy)
  }
  const head = assembly(seat,[0,.709,-.004],-.25)
  cushion(head,leather,[[0,.239,.09,0],[.023,.301,.149,0],
    [.085,.306,.168,-.004],[.173,.276,.148,-.007],[.206,.222,.094,-.008]])
  block(head,[0,.097,-.067],[.26,.153,.076],leather,.038)
}

function driverControls(root:Group, materials:Finishes) {
  const {trim,leather,cloth,rubber,alloy} = materials
  const binnacle = assembly(root,[-seatX,.805,-.547],-.14)
  block(binnacle,[0,0,0],[.435,.209,.141],trim,.045)
  block(binnacle,[0,0,.069],[.388,.15,.02],rubber)
  plane(binnacle,.36,.12,[0,0,.08],instruments())

  const wheel = assembly(root,[-seatX,.791,-.256],-.33)
  pin(wheel,[0,0,-.303],[0,0,0],.072,rubber,.042)
  for (const s of [-1,1]) {
    pin(wheel,[0,0,-.114],[s*.155,.023,-.1],.009,trim)
    pin(wheel,[s*.107,.015,-.104],[s*.172,.025,-.098],.016,rubber)
  }
  part(wheel,new TorusGeometry(.167,.019,10,48),[0,0,0],trim)
  block(wheel,[0,-.098,-.006],[.05,.119,.028],alloy)
  for (const s of [-1,1]) {
    block(wheel,[s*.112,.004,0],[.132,.067,.039],alloy,.017).rotation.z = s*.117
    block(wheel,[s*.106,.004,.016],[.093,.051,.025],trim)
    for (const x of [.108,.128]) pin(wheel,[s*x,.005,.026],[s*x,.005,.031],.006,cloth)
  }
  block(wheel,[0,0,.016],[.169,.14,.072],leather,.036)
  block(wheel,[0,0,.052],[.049,.018,.004],alloy,.002)

  // Automatic transmission. Each suspended pedal has its own hinge,
  // travel arm and raised tread, with the accelerator lower and farther away.
  for (const brake of [true,false]) {
    const x = -seatX + (brake ? -.052 : .128)
    const y = brake ? .245 : .206
    const z = brake ? -.586 : -.626
    const hinge = brake ? .504 : .476
    const pivotZ = brake ? -.684 : -.714
    block(root,[x,.514,-.693],[.082,.112,.109],rubber)
    pin(root,[x-.048,hinge,pivotZ],[x+.048,hinge,pivotZ],.019,cloth)
    pin(root,[x,hinge,pivotZ],[x,y,z-.021],.015,trim)
    const pedal = assembly(root,[x,y,z],brake ? -.47 : -.32)
    const w = brake ? .153 : .065
    const h = brake ? .083 : .166
    block(pedal,[0,0,0],[w,h,.034],rubber,.014)
    for (let i=-1;i<=1;i++) {
      block(pedal,brake ? [0,.019*i,.018] : [.014*i,0,.018],
        brake ? [w-.015,.009,.006] : [.007,h-.018,.006],trim,.003)
    }
  }
}

// Blue route guidance in the centre stack, laid out like the in-game HMI.
function navigation() {
  const map = canvasMap(512,256,c=>{
    c.fillStyle = '#152b40'
    c.fillRect(0,0,512,256)
    c.lineCap = c.lineJoin = 'round'
    c.strokeStyle = '#355069'
    c.lineWidth = 5
    for (let x=-60;x<580;x+=61) {
      c.beginPath()
      c.moveTo(x,0)
      c.lineTo(x+88,256)
      c.stroke()
    }
    for (let y=18;y<360;y+=57) {
      c.beginPath()
      c.moveTo(0,y)
      c.lineTo(512,y-129)
      c.stroke()
    }
    c.strokeStyle = '#788c9f'
    c.lineWidth = 8
    c.stroke(new Path2D('M-10 84Q70 64 135 112T240 158L355 158Q442 158 465 264'))
    c.strokeStyle = '#38d5ff'
    c.lineWidth = 13
    c.stroke(new Path2D('M245 267L245 113Q245 90 268 84L371 58Q399 51 394 24L386 -8'))
    c.fillStyle = '#fff'
    c.fill(new Path2D('M245 124L270 178L245 167L220 178Z'))
    c.fillStyle = '#081727'
    c.fillRect(0,0,66,256)
    c.fillStyle = '#fff'
    c.fill(new Path2D('M14 55V37L33 21L52 37V55H38V43H28V55Z'))
    c.strokeStyle = '#f7fbff'
    c.lineWidth = 5
    c.stroke(new Path2D('M33 152Q0 110 33 108Q66 110 33 152ZM14 205H52M14 217H52M14 229H52'))
  })
  return new MeshBasicMaterial({map,toneMapped:false})
}

function vent(parent:Group, at:Point, width:number, materials:Finishes) {
  const {rubber,alloy,leather} = materials
  const grille = assembly(parent,at)
  block(grille,[0,0,0],[width,.073,.035],alloy,.014)
  block(grille,[0,0,.017],[width-.013,.061,.014],rubber,.007)
  for (const y of [-.01,.01]) block(grille,[0,y,.024],[width-.016,.006,.008],leather,.003)
  block(grille,[0,0,.029],[.023,.015,.011],alloy,.005)
}

// The window sill starts on the far side of this dashboard profile.
export function sedanCowl(x:number) {
  const corner = x**4
  const cluster = Math.exp(-(((x+seatX)/.237)**4))
  const back = -.944+.23*x*x+.025*corner
  const front = -.552+.081*corner+.04*cluster
  const top = .904+.042*corner+.052*cluster
  return {back,front,top}
}

function dashboard(root:Group, materials:Finishes) {
  const {trim,leather,rubber,alloy,glass,red} = materials
  block(root,[0,.348,-.857],[1.97,.581,.145],trim,.039).rotation.x = .049
  block(root,[0,.606,-.713],[1.916,.237,.32],trim,.064)
  // Sweep the fascia between the doors. The front of the crash pad curls
  // around the vents, while its far edge follows the foot of the windscreen.
  const fascia = assembly(root,[0,0,0])
  fascia.rotation.z = -Math.PI/2
  const span = Array.from({length:49},(_,i)=>(i-24)*.04)
  cushion(fascia,leather,span.map(x=>{
    const {back,front,top} = sedanCowl(x)
    return [x,top-.79,front-back,(front+back)/2,-(top+.79)/2]
  }))
  // The curved hood shades the gauge without covering the driver readout.
  cushion(fascia,leather,Array.from({length:25},(_,i)=>{
    const t = (i-12)/12
    const crown = 1-t**2
    return [-seatX+t*.251,.025+.046*crown,.10+.128*crown,
      -.594+.039*crown,-.855-.08*crown]
  }))
  // Follow the pad curvature at a constant depth for the defroster slots.
  for (const side of [-1,1]) {
    const slot:Section[] = []
    for (let i=0;i<=18;i++) {
      const x = side*.424+(i-9)*.037
      const {back,front,top} = sedanCowl(x)
      const taper = i===0 || i===18 ? .5 : 1
      slot.push([x,.009,.024*taper,back+.207*(front-back),-top+.004])
    }
    cushion(fascia,rubber,slot,12)
  }
  function wrap(y:number,h:number,d:number,z:number,mat:Material) {
    cushion(fascia,mat,span.filter((_,i)=>i%2===0).map(x=>{
      const edge = x*x
      return [x, h, d*(1-edge*.24), z+edge*.073, -y]
    }),16)
  }
  wrap(.748,.167,.326,-.716,trim)
  wrap(.764,.104,.058,-.545,rubber)
  wrap(.709,.012,.024,-.527,alloy)
  for (const s of [-1,1]) {
    const corner = assembly(root,[s*.808,.766,-.47])
    corner.rotation.y = -s*.16
    vent(corner,[0,0,0],.184,materials)
    vent(root,[s*.105,.773,-.494],.187,materials)
  }
  // Recessed glovebox and latch on the passenger side.
  block(root,[.545,.598,-.55],[.596,.193,.037],rubber,.017)
  block(root,[.545,.598,-.54],[.58,.18,.036],trim,.018)
  block(root,[.545,.647,-.519],[.148,.043,.02],rubber)
  block(root,[.545,.658,-.509],[.115,.014,.011],alloy,.005)

  const stack = assembly(root,[0,.592,-.511],-.214)
  block(stack,[0,-.069,-.06],[.423,.475,.214],trim,.046)
  block(stack,[0,.013,.041],[.381,.222,.022],alloy)
  block(stack,[0,.013,.053],[.367,.206,.016],glass,.008)
  plane(stack,.332,.166,[0,.013,.062],navigation())
  for (const x of [-.128,.128]) {
    pin(stack,[x,-.133,.043],[x,-.133,.081],.036,alloy)
    pin(stack,[x,-.133,.08],[x,-.133,.087],.031,rubber)
    block(stack,[x,-.114,.088],[.005,.015,.004],alloy,0)
  }
  block(stack,[0,-.133,.047],[.123,.038,.023],glass)
  for (let i=0;i<3;i++) {
    const edge = assembly(stack,[0,-.133,.06])
    edge.rotation.z = i*2*Math.PI/3
    block(edge,[0,-.006,0],[.022,.004,.004],red,0)
  }
}

function consoleUnit(root:Group, materials:Finishes) {
  const {trim,leather,rubber,glass,alloy} = materials
  block(root,[0,.175,.038],[.291,.23,1.372],trim,.038)
  for (const x of [-.123,.123]) {
    block(root,[x,.307,-.061],[.022,.074,.912],alloy)
  }
  // The polished tunnel has two open, recessed cup wells.
  const deck = new Shape()
  deck.moveTo(-.122,-.32)
  deck.lineTo(.122,-.32)
  deck.lineTo(.122,.491)
  deck.lineTo(-.122,.491)
  deck.closePath()
  for (const z of [.001,.132]) {
    const hole = new Path()
    hole.absarc(0,-z,.046,0,Math.PI*2,true)
    deck.holes.push(hole)
    const rim = new TorusGeometry(.051,.007,6,28)
    part(root,rim,[0,.35,z],leather).rotation.x = Math.PI/2
    pin(root,[0,.289,z],[0,.293,z],.047,rubber)
  }
  const cover = new ExtrudeGeometry(deck,{depth:.06,bevelEnabled:false})
  part(root,cover,[0,.287,0],glass).rotation.x = -Math.PI/2

  // PRND gate and forward-leaning automatic selector.
  block(root,[0,.349,-.192],[.147,.015,.255],trim,.007)
  block(root,[0,.357,-.192],[.039,.009,.21],rubber,.004)
  const labels = canvasMap(64,256,c=>{
    c.fillStyle = '#161c28'
    c.fillRect(0,0,64,256)
    c.textAlign = 'center'
    c.font = 'bold 40px Arial'
    Array.from('PRND').forEach((letter,i)=>{
      c.fillStyle = i===3 ? '#55e4ff' : '#f8fafc'
      c.fillText(letter,32,i*64+47)
    })
  })
  plane(root,.047,.188,[.048,.358,-.192],new MeshBasicMaterial({map:labels})).rotation.x = -Math.PI/2
  pin(root,[0,.353,-.125],[0,.467,-.164],.019,alloy)
  block(root,[0,.476,-.167],[.067,.072,.096],leather,.033).rotation.x = -.19
  block(root,[0,.484,-.201],[.055,.052,.024],alloy,.012)
  // Armrest lid and rear air outlet between the front seats.
  block(root,[0,.372,.473],[.282,.192,.501],trim,.039)
  block(root,[0,.466,.459],[.281,.02,.509],rubber)
  block(root,[0,.503,.459],[.284,.084,.522],leather,.041)
  vent(root,[0,.386,.718],.194,materials)
}

// The inner roll and the arcade's outer door skin share this beltline.
// Heights are measured from the deck, with +Z towards the seats.
export function doorTop(z:number) {
  return .899 + .16 * ((z+.21)/1.15)**2
}

function door(root:Group, side:number, materials:Finishes) {
  const {trim,leather,cloth,alloy,rubber,glass} = materials
  const x = (distance:number)=>side*distance
  // Sweep sections along the door. The padded shoulder flares inward as
  // it climbs behind the seat, with the weatherstrip and inlay following it.
  const panel = assembly(root,[0,0,0],Math.PI/2)
  const shell:Section[] = [], shoulder:Section[] = [], seal:Section[] = []
  const insert:Section[] = [], rail:Point[] = []
  const steps = 28
  for (let i=0;i<=steps;i++) {
    const t = i/steps
    const z = .058-.902*Math.cos(t*Math.PI)
    const top = doorTop(z)
    const flare = ((z+.21)/1.15)**2
    const edge = Math.max(0,(Math.abs(z-.058)-.82)/.082)
    const rounding = 1-Math.sqrt(Math.max(0,1-edge*edge))
    const low = .026+.042*rounding
    const high = top-.028-.067*rounding
    shell.push([z,.12-.044*rounding,high-low,-(high+low)/2,x(1.02)])
    const height = .145+.05*flare
    const width = .175+.029*flare
    const centre = 1.077-width/2
    // Let the soft end caps cover the hard panel without coplanar faces.
    const end = z+.004*rounding*Math.sign(z)
    shoulder.push([end,width-.106*rounding,height-.105*rounding,
      -top+height/2+.017*rounding,x(centre+.026*rounding)])
    if (edge===0) seal.push([z,.024,.011,-top+.002,x(centre+.031)])
    if (z>-.66 && z<.92) {
      const y = top-.76*height
      const taper = Math.max(0,(Math.abs(z-.13)-.65)/.13)**2
      insert.push([z,.128-.071*taper,y-.455-.082*taper,
        -(y+.528)/2-.025*taper,x(.961+.027*taper)])
      if (z>-.53 && z<.88) {
        // Turn the tips back into the padded roll.
        const tuck = z<-.5 || z>.85 ? .014 : 0
        rail.push([x(centre-.49*width+tuck),y,z])
      }
    }
  }
  cushion(panel,trim,shell,16)
  cushion(panel,leather,shoulder)
  cushion(panel,leather,insert,16)
  cushion(panel,rubber,seal,12)
  tube(root,rail,.007,alloy)
  block(root,[x(.912),.502,.191],[.159,.119,.944],trim,.047)
  block(root,[x(.912),.556,.385],[.155,.078,.556],leather,.038)
  tube(root,[[x(.91),.719,-.291],[x(.87),.688,-.238],[x(.853),.577,-.15],
    [x(.885),.531,-.126]],.026,trim)
  block(root,[x(.898),.704,-.148],[.037,.104,.249],rubber,.018)
  block(root,[x(.872),.71,-.159],[.024,.029,.143],alloy,.012).rotation.x = -.138
  block(root,[x(.884),.717,-.096],[.044,.048,.04],alloy,.018)
  block(root,[x(.893),.559,-.005],[.097,.016,.169],glass,.008)
  if (side<0) {
    for (const dx of [-.018,.018]) for (const z of [-.013,.038]) {
      block(root,[x(.893+dx),.569,z],[.026,.012,.036],cloth,.005).rotation.x = .15
    }
    pin(root,[x(.893),.565,-.063],[x(.893),.574,-.063],.016,alloy)
  } else {
    block(root,[x(.893),.569,0],[.042,.015,.061],cloth,.005).rotation.x = .15
  }

  // Deep lower bin, speaker grille and door-end latch.
  block(root,[x(.934),.239,.315],[.142,.186,.851],trim,.046)
  block(root,[x(.925),.332,.315],[.089,.013,.749],rubber,.006)
  pin(root,[x(.975),.279,-.279],[x(.911),.279,-.279],.132,leather)
  pin(root,[x(.912),.279,-.279],[x(.901),.279,-.279],.118,rubber)
  for (let i=-4;i<=4;i++) {
    const h = i*.022
    block(root,[x(.9),.279+h,-.279],[.006,.008,2*Math.sqrt(.011-h*h)],trim,.002)
  }
  block(root,[x(1.02),.551,.958],[.061,.093,.015],rubber,.007)
  block(root,[x(1.02),.55,.966],[.037,.023,.009],alloy,.004)
}

function cockpit(root:Group) {
  const materials = carMaterials()
  block(root,[0,.034,.0075],[2.125,.068,1.905],materials.trim,.034)
  block(root,[0,.067,0],[1.994,.027,1.854],materials.rubber,.013)
  for (const side of [-1,1]) {
    block(root,[side*seatX,.083,-.304],[.592,.011,.782],materials.trim,.005)
    block(root,[side*seatX,.087,-.304],[.577,.006,.766],materials.rubber,.003)
    frontSeat(root,side,materials)
    door(root,side,materials)
  }
  dashboard(root,materials)
  driverControls(root,materials)
  consoleUnit(root,materials)
}

function clinic(root:Group) {
  const ivory = finish(0xfff9ec,.32)
  const shell = finish(0xd2cec6)
  const saddle = finish(0xa05e42,.53)
  const walnut = finish(0x683b30,.65)
  const trim = finish(0xffb760,.33,.17)
  const steel = finish(0xb2c4d3,.28,.48)
  const slate = finish(0x364459,.55)
  const lamp = new MeshBasicMaterial({color:0xfffce0})
  const light = new MeshBasicMaterial({color:0xa7faff})

  // Twin pivot links lift the saddle above a flared, weighted base.
  block(root,[0,.029,0],[.554,.058,.74],slate,.028)
  block(root,[0,.071,0],[.586,.084,.767],ivory,.042)
  block(root,[0,.132,-.124],[.382,.114,.401],shell,.044)
  for (const y of [.207,.30]) {
    block(root,[0,y,0],[.278,.081,.428],ivory,.033).rotation.x = -.55
    for (const z of [-.165,.165]) {
      pin(root,[-.144,y+z*.61,z],[.144,y+z*.61,z],.028,steel)
    }
  }
  block(root,[0,.391,.047],[.384,.086,.468],shell,.033)
  block(root,[0,.439,.026],[.469,.075,.473],ivory,.037)
  block(root,[0,.507,.017],[.462,.122,.484],saddle,.061)
  const leg = assembly(root,[0,.496,-.202],-.431)
  block(leg,[0,-.06,-.302],[.39,.08,.65],ivory,.038)
  block(leg,[0,.003,-.196],[.423,.119,.401],saddle,.056)
  block(leg,[0,-.003,-.512],[.379,.096,.224],walnut,.042)
  for (let i=0;i<3;i++) block(leg,[0,.043,-.456-.049*i],[.31,.009,.015],saddle,.004)

  const back = assembly(root,[0,.48,.20],.93)
  cushion(back,ivory,[
    [-.034,.313,.048,.019],[.037,.394,.089,.023],[.22,.348,.077,.025],
    [.436,.423,.079,.026],[.513,.376,.068,.022],[.54,.235,.04,.02],
  ])
  cushion(back,saddle,[
    [.009,.31,.061,-.05],[.066,.406,.117,-.052],[.231,.359,.11,-.061],
    [.397,.442,.131,-.054],[.488,.413,.122,-.054],[.524,.361,.088,-.055],
    [.54,.275,.047,-.05],
  ])
  block(back,[0,.35,.069],[.131,.38,.075],shell,.034)
  block(back,[0,.557,.041],[.068,.184,.028],steel)
  const head = assembly(back,[0,.656,.008],-.283)
  block(head,[0,0,0],[.233,.162,.064],ivory,.032)
  block(head,[0,0,-.056],[.275,.18,.104],saddle,.051)
  pin(head,[-.06,-.03,.033],[.06,-.03,.033],.028,steel)
  for (const s of [-1,1]) {
    const x = s*.255
    pin(root,[s*.187,.51,.183],[x,.51,.183],.042,steel)
    pin(root,[x,.51,.183],[x,.68,.105],.023,shell)
    block(root,[x,.688,.034],[.058,.042,.275],ivory,.021)
    block(root,[x,.708,.034],[.069,.042,.292],walnut,.021)
  }

  // Rinse bowl and faucet on the stationary side of the chair.
  block(root,[-.269,.098,-.127],[.42,.079,.231],shell,.03)
  pin(root,[-.402,.102,-.127],[-.402,1.333,-.127],.031,steel)
  pin(root,[-.402,.117,-.127],[-.402,.587,-.127],.081,ivory,.056)
  block(root,[-.401,.572,.006],[.168,.075,.377],ivory,.036)
  pin(root,[-.401,.586,.117],[-.401,.68,.117],.085,shell,.126)
  pin(root,[-.401,.679,.117],[-.401,.682,.117],.115,steel)
  part(root,new TorusGeometry(.115,.012,8,32),[-.401,.681,.117],ivory).rotation.x = Math.PI/2
  tube(root,[[-.401,.60,-.035],[-.401,.74,-.035],[-.401,.77,-.024],
    [-.401,.77,.072],[-.401,.74,.075]],.011,steel)

  // Articulated exam light. The individual reflectors face the headrest.
  const joint = (x:number,y:number,z:number)=>{
    pin(root,[x,y-.041,z],[x,y+.041,z],.043,ivory)
    pin(root,[x,y-.006,z],[x,y+.006,z],.045,trim)
  }
  joint(-.402,1.317,-.127)
  pin(root,[-.402,1.317,-.127],[-.206,1.317,-.325],.025,ivory)
  joint(-.206,1.317,-.325)
  block(root,[-.206,1.317,0],[.049,.059,.659],ivory)
  block(root,[-.18,1.316,0],[.006,.019,.574],shell,.003)
  joint(-.206,1.317,.328)
  pin(root,[-.206,1.317,.328],[-.108,1.228,.413],.021,steel)
  const lens = assembly(root,[-.081,1.187,.433],.78)
  lens.rotation.order = 'YXZ'
  lens.rotation.y = .44
  block(lens,[0,0,-.047],[.16,.098,.075],shell,.037)
  block(lens,[0,0,0],[.283,.149,.08],ivory,.039)
  block(lens,[0,0,.037],[.252,.12,.033],slate,.016)
  for (const s of [-1,1]) {
    tube(lens,[[s*.125,.043,0],[s*.165,.046,.024],[s*.169,0,.032],
      [s*.165,-.046,.024],[s*.125,-.043,0]],.01,steel)
    for (const x of [.028,.082]) {
      pin(lens,[x*s,0,.05],[x*s,0,.061],.027,steel)
      pin(lens,[x*s,0,.06],[x*s,0,.063],.022,lamp)
    }
  }

  // Swing-out instrument tray with hose loops and a touch panel.
  pin(root,[-.402,.406,-.127],[.426,.406,-.127],.027,steel)
  pin(root,[.426,.406,-.127],[.426,.797,-.127],.025,ivory)
  joint(.426,.406,-.127)
  joint(.426,.74,-.127)
  const tray = assembly(root,[.414,.819,-.151])
  block(tray,[0,0,0],[.263,.086,.359],shell,.034)
  block(tray,[0,.04,0],[.277,.045,.37],ivory,.021)
  block(tray,[0,.063,-.047],[.21,.012,.224],steel,.006)
  const panel = assembly(tray,[0,.043,.149],-.25)
  block(panel,[0,0,0],[.197,.064,.084],slate,.019)
  block(panel,[-.042,.034,0],[.081,.007,.044],light,.003)
  for (const x of [.025,.05,.075]) pin(panel,[x,.031,0],[x,.036,0],.008,ivory)
  for (let i=0;i<3;i++) {
    const x = -.061+.061*i
    const z = .205
    tube(tray,[[x,-.034,z],[x,-.261,.209],[x,-.409,.152],
      [x,-.409,.081],[x,-.028,.081]],.006,steel)
    block(tray,[x,-.018,.182],[.05,.051,.087],slate,.013)
    pin(tray,[x,-.043,z],[x,.101,z+.028],.013,steel,.008)
    pin(tray,[x,.01,z+.011],[x,.051,z+.019],.014,i===1 ? trim : ivory)
    pin(tray,[x,.099,z+.028],[x,.117,z+.016],.006,steel)
  }
}

export function createSeat(kind:'driving'|'dental'):Group {
  const root = new Group()
  const driving = kind === 'driving'
  root.name = driving ? 'Sedan interior' : 'Dental chair'
  // Both sedan seats face -Z. Turn the dental chair out to reveal its tools.
  root.rotation.y = driving ? 0 : -.70
  if (driving) cockpit(root)
  else clinic(root)
  mergeParts(root)
  if (driving) {
    for (const x of [-seatX,seatX]) shadow(root,[x,.082,.405],.897,1.079)
  } else {
    shadow(root,[0,.003,0],1,1.29)
  }
  return root
}

import {Box3, Raycaster, Texture, Vector3} from 'three'
import {arrival, installations, rooms, sweep} from './src/floor-plan'
import {createArcade} from './src/vr-arcade'
import {xr} from './content.json'

function checkSedan(object,cabin,expect) {
  // Probe in deck coordinates so turning either seat away from the screen fails.
  const hit = (from,direction,far)=>new Raycaster(
    new Vector3(...from).add(cabin.position),new Vector3(...direction),0,far
  ).intersectObject(cabin)[0]
  for (const height of [.75,1.14]) {
    const back = x=>hit([x,height,0],[0,0,1],.95)?.distance
    const left=back(-.475), right=back(.475)
    expect(left>.45 && Math.abs(left-right)<.04,'misaligned seat backs or headrests')
  }
  for (const side of [-1,1]) {
    const pad = hit([side*.475,1,.36],[0,-1,0],.75)
    expect(pad?.distance>.43,'seat cushion must face the display')
    for (const z of [-.45,.55]) {
      expect(hit([side*1.3,.68,z],[-side,0,0],.4),'missing side door')
    }
    // Measure from the outer wall to the upholstery above the armrests.
    for (const z of [-.33,.03,.47,.79]) {
      const ray = new Raycaster(new Vector3(side*1.44,cabin.position.y+.68,z),new Vector3(-side,0,0))
      const [wall] = ray.intersectObject(object)
      expect(wall && Math.abs(wall.point.x-side*1.32)<.012,'outer door alignment at z='+z)
      const lining = hit([side*.82,.68,z],[side,0,0],.4)
      expect(lining && Math.abs(wall.point.distanceTo(lining.point)-.32)<.035,'door thickness at z='+z)
    }
    // The window line dips below the chord between the two ends. The
    // far edge of the dashboard sweeps back towards both door shoulders.
    const door = z=>hit([side*1.065,1.25,z],[0,-1,0],.5)?.distance
    expect(door(0)>(door(-.6)+door(.6))/2+.025,'door top lost its curve')
    const cowl = x=>hit([x,.855,-1.05],[0,0,1],.45)?.distance
    expect(cowl(side*.84)>cowl(0)+.1,'windshield base must wrap around the cabin')
  }
  for (const [name,x,y,reach] of [['wheel',.475,.79,.38],['brake',.53,.245,.69],['throttle',.35,.21,.69]]) {
    const control = side=>hit([side*x,y,0],[0,0,-1],reach)
    expect(control(-1) && !control(1),name+' belongs only on the driver side')
  }
  // Trace the hood in both directions. The old overlapping cap caused a
  // visible jump in the shading even where the surface heights nearly met.
  function checkHood(x,z,dx,dz,count) {
    let last
    for (let i=0;i<=count;i++) {
      const hood=hit([x+i*dx,1.25,z+i*dz],[0,-1,0],.39)
      expect(hood?.normal && hood.normal.y>.7,'missing dashboard surface')
      if (last) {
        expect(Math.abs(hood.distance-last.distance)<.007 &&
          hood.normal.angleTo(last.normal)<Math.PI/18,'crease in instrument hood')
      }
      last=hood
    }
  }
  checkHood(-.79,-.606,.01,0,63)
  checkHood(-.475,-.7,0,.005,36)
}

export function check() {
  const room = rooms.VR
  const spawn = arrival(room)
  for (const [i,id] of ['driving','dental'].entries()) {
    function expect(ok,message) {
      if (!ok) throw new Error(id+' '+message)
    }
    const {width,depth,x,z,yaw} = installations.VR[i]
    const image = new Texture()
    const {object,display,seat,visor} = createArcade(xr.experiences.find(e=>e.id===id),image)
    object.updateMatrixWorld(true)
    const bounds = new Box3()
    object.traverse(mesh=>{
      // Omit the translucent shadows that extend past the solid base.
      if (mesh.isMesh && mesh.material.depthWrite) bounds.expandByObject(mesh,true)
    })
    const {min,max} = bounds
    expect(Math.abs(min.x+width/2)<.001 && Math.abs(max.x-width/2)<.001 &&
      Math.abs(min.z+depth/2)<.001 && Math.abs(max.z-depth/2)<.001,'footprint differs from floor plan')
    expect(new Box3().setFromObject(seat,true).getSize(new Vector3()).y>1,'missing seat')
    if (id==='driving') checkSedan(object,seat,expect)

    // Sample the actual front-facing triangles, including their interpolated UVs.
    const forward = new Vector3(0,0,-1).transformDirection(visor.matrixWorld)
    const sample = (x,y=0,target=display)=>{
      const origin = visor.localToWorld(new Vector3(x,y,2))
      return new Raycaster(origin,forward).intersectObject(target)[0]
    }
    const left=sample(-1), center=sample(0), right=sample(1)
    expect(left?.uv && center?.uv && right?.uv,'screen missing or facing backwards')
    expect(sample(1.18,.585) && !sample(1.194,.603),'screen corners must be tight but rounded')
    // Sample the seal and outer casing just above the 61 cm screen half-height.
    const seal = sample(0,.618,visor)?.object
    const rim = sample(0,.628,visor)?.object
    expect(seal && rim && seal!==rim && sample(0,.645,visor)?.object===rim && !sample(0,.661,visor),
      'expected a narrow seal and a slim headset rim')
    const lightness = rim.material.color.getHSL({}).l
    expect(id==='driving' ? lightness<.15 : lightness>.7,'incorrect headset finish')
    // Each lower edge should stay level across the visor until the rounded corners.
    for (const [layer,edge] of [[display,-.61],[seal,-.622],[rim,-.653]]) {
      for (const x of [-1,-.15,0,.15,1]) {
        expect(sample(x,edge+.001,layer) && !sample(x,edge-.001,layer),
          'interrupted lower edge at x='+x+' and y='+edge)
      }
    }
    expect(left.distance<center.distance-.2 && right.distance<center.distance-.2,'screen must wrap forward')
    expect(image===display.material.map && image.flipY && image.repeat.y>0 &&
      left.uv.x<center.uv.x && center.uv.x<right.uv.x &&
      sample(0,-.15).uv.y<center.uv.y && center.uv.y<sample(0,.15).uv.y,'inverted or missing image')

    // Walk across the arrival aisle, then approach the rotated footprint.
    object.position.set(room.x-x,0,room.z-z)
    object.rotation.y = room.yaw+yaw
    object.updateMatrix()
    bounds.applyMatrix4(object.matrix)
    const head = new Vector3(spawn.x,1.62,spawn.z)
    const across = new Vector3(-x,0,0)
    sweep(head,across,'walk')
    head.add(across)
    expect(Math.abs(head.x-object.position.x)<.001,'blocked arrival aisle')
    for (const mode of ['walk','pull']) {
      const step = new Vector3(0,0,object.position.z-head.z)
      sweep(head,step,mode)
      expect(step.z>0 && Math.abs(head.z+step.z-(bounds.min.z-.27))<.001,mode+' missed cabinet boundary')
    }
  }
}

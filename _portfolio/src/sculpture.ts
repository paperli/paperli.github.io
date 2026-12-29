import {
  Color, DynamicDrawUsage, ExtrudeGeometry, InstancedMesh, Matrix4, Object3D,
  MeshStandardMaterial, OrthographicCamera, Quaternion, Scene, ShaderMaterial, Shape, Vector3, WebGLRenderer,
} from 'three'
import {viewpoint} from './perspective'

// One bevelled screen, repeated along a moving 3D spine. The fragment shader
// shades the acrylic edges directly so we can draw every fin in a single pass.
function screen() {
  const path = new Shape()
  const w = .64, h = .85, r = .19
  path.moveTo(-w + r,-h)
  path.lineTo(w-r,-h)
  path.quadraticCurveTo(w,-h,w,-h+r)
  path.lineTo(w,h-r)
  path.quadraticCurveTo(w,h,w-r,h)
  path.lineTo(-w+r,h)
  path.quadraticCurveTo(-w,h,-w,h-r)
  path.lineTo(-w,-h+r)
  path.quadraticCurveTo(-w,-h,-w+r,-h)
  const geometry = new ExtrudeGeometry(path,{
    depth: .033, bevelSize: .021, bevelThickness: .018,
    bevelSegments: 3, curveSegments: 7, steps: 1
  })
  geometry.center()
  return geometry
}

const leaf = new Color('#77bb41')
const shade = new Color('#206327')
const light = new Color('#c6ed69')

function acrylic() {
  return new ShaderMaterial({
    uniforms: {
      leaf:{value:leaf}, shade:{value:shade}, light:{value:light}
    },
    vertexShader: `
      varying vec3 vN, vP, vLocal, vEdge;
      void main() {
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.);
        vN = normalMatrix * mat3(instanceMatrix) * normal;
        vP = p.xyz;
        vLocal = position;
        vEdge = normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 vN, vP, vLocal, vEdge;
      uniform vec3 leaf,shade,light;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = vec3(0.,0.,1.);
        vec3 R = reflect(-V,N);
        float face = abs(normalize(vEdge).z);
        float height = clamp(.5 + vP.y*.24,0.,1.);
        float key = dot(N, normalize(vec3(-.36, .78, .44)));
        float facing = max(N.z,0.);
        float fill = clamp(.41 + key*.33 + height*.32 + .10*vP.x,0.,1.);
        float edge = smoothstep(.45, .87, max(abs(vLocal.x)*1.29,abs(vLocal.y)));
        float depth = clamp((vP.z + 8.)*.29 + .42, 0., 1.);
        float scatter = smoothstep(.38, 1.04, fill);
        vec3 c = mix(shade,leaf,smoothstep(.14,.66,fill));
        c = mix(c,light,scatter*scatter*.92);
        float cavity = mix(.11,.98,depth) * mix(.33,1.05,fill);
        c *= mix(1.,cavity + .095*edge,face);
        c *= .68 + .32*smoothstep(-.64,.06,key);
        c += vec3(.049,.14,.008)*edge;
        float interstice = smoothstep(.78,1.,abs(vLocal.z)*29.);
        c *= 1.-.28*interstice*(1.-edge)*face*(1.-height);
        c += vec3(.013,.042,.003) * (1.-interstice);
        // Broad softboxes, bright grazing reflections and narrow rim glints.
        float band = smoothstep(.55,.99, dot(R,normalize(vec3(-.45,.9,.05))));
        float line = pow(max(0.,dot(R,normalize(vec3(.76,.5,-.38)))),20.);
        float strip = pow(max(0.,1.-abs(R.y-.57)),12.) * smoothstep(-.5,.35,R.z);
        float fresnel = pow(1.-facing,3.);
        float sheen = .5*band + .76*line + .7*strip + .25*fresnel;
        c += vec3(.87,1.,.74) * sheen * (.4+.6*height);
        float glint = pow(max(0.,dot(R,normalize(vec3(-.65,.22,.73)))),28.);
        float reflection = pow(max(0.,1.-abs(R.y+.26)),28.)*smoothstep(.25,.92,R.z);
        c += vec3(.9,1.,.82) * (.48*glint + .53*reflection);
        c = mix(c,vec3(.9,1.,.74),max(0.,N.y-.68)*1.06*(1.-face));
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
}

const count = 96, tau = Math.PI * 2
const {sin,cos} = Math
const axis = new Vector3(0,0,1)
const matrix = new Matrix4(), tangent = new Vector3(), up = new Vector3(), side = new Vector3()
const turn = new Quaternion()
type Form = 'flow' | 'prototype' | 'together'

function pose(form: Form, t: number, phase: number, obj: Object3D) {
  const a = t * tau
  let spin = 0, scale = 1
  if (form === 'flow') {
    const z = .72 + .12*sin(phase*.55)
    obj.position.set(1.97*cos(a),1.29*sin(a),z*sin(2*a+.4+phase*.3))
    tangent.set(-1.97*sin(a),1.29*cos(a),2*z*cos(2*a+.4+phase*.3))
    spin = a*.5 + .91 + .56*sin(phase*.64) + .36*sin(a*2+.3)
  } else if (form === 'prototype') {
    const h = (t-.5)*2
    const spread = .51+.44*cos(phase*1.26)
    const s = Math.floor(t*4)
    const y = (t-.5)*2.42 + (s-1.5)*spread*.31
    obj.position.set(.52*sin(h*2.5+phase)*spread,y,.17*(s-1.5))
    tangent.set(.05,.95,.48)
    spin = .3 + h*1.5 + .72*sin(phase*1.1+h*2)
    scale = 1.30 + .06*cos(phase*1.4+h*2)
  } else {
    const b = 2*a
    const sign = t < .5 ? -1 : 1
    const tilt = .27 + sign*.54 + .12*cos(phase)
    obj.position.set(sign*.93+1.17*cos(b),1.15*sin(b)*cos(tilt),1.15*sin(b)*sin(tilt))
    tangent.set(-sin(b),cos(b)*cos(tilt),cos(b)*sin(tilt))
    spin = b + .5*cos(phase*.67+sign)
    scale = .64
  }
  tangent.normalize()
  up.set(0,0,1)
  side.crossVectors(up,tangent).normalize()
  up.crossVectors(tangent,side)
  matrix.makeBasis(side,up,tangent)
  obj.quaternion.setFromRotationMatrix(matrix).multiply(turn.setFromAxisAngle(axis,spin))
  obj.scale.set(scale,scale,form === 'prototype' ? .36 : 1)
}

export function createSpatialSculpture() {
  const fins = new InstancedMesh(screen(), new MeshStandardMaterial({roughness: .31, metalness: .22}), 64)
  const fin = new Object3D()
  const color = new Color()
  fins.scale.setScalar(.25)
  fins.frustumCulled = false
  fins.instanceMatrix.setUsage(DynamicDrawUsage)
  for (let i = 0; i < fins.count; i++) {
    color.copy(leaf).lerp(light,.52*i/(fins.count-1))
    fins.setColorAt(i, color)
  }
  function update(form: Form, phase: number) {
    fins.rotation.set(.12 * sin(phase), .17 * cos(phase), .36)
    for (let i = 0; i < fins.count; i++) {
      pose(form, i / fins.count, phase, fin)
      fin.updateMatrix()
      fins.setMatrixAt(i, fin.matrix)
    }
    fins.instanceMatrix.needsUpdate = true
  }
  return {fins, update}
}

export function sculpture(canvas: HTMLCanvasElement, start: Form) {
  const renderer = new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  const camera = new OrthographicCamera(-3.4,3.4,3,-3,.1,30)
  camera.position.z = 8
  const scene = new Scene()
  const mesh = new InstancedMesh(screen(),acrylic(),count)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  scene.add(mesh)
  let phase = .35, transition = 1, form = start
  let pointerX = 0, pointerY = 0, x = 0, y = 0
  const projection = new Matrix4()
  const modelView = new Matrix4()
  const {eye,view} = viewpoint(()=>{ if (!active) render(0) })
  const current = Array.from({length:count},()=>new Object3D())
  const origin = current.map(()=>new Object3D())
  let active = false, previous = 0
  function render(dt: number) {
    phase += dt*.76
    transition = Math.min(1,transition + dt*1.06)
    x += (pointerX-x)*.054
    y += (pointerY-y)*.054
    mesh.rotation.set(.14*sin(phase*.55)+.07*y,.12*cos(phase*.53)+.14*x,.48+.07*sin(phase*.38))
    mesh.scale.setScalar(1)
    mesh.updateMatrix()
    // Orbit the center so the polished edges change with the viewing angle.
    camera.position.set(.61*eye.x,.42*eye.y,1).setLength(8)
    camera.lookAt(0,0,0)
    camera.updateMatrixWorld()
    modelView.makeRotationFromQuaternion(camera.quaternion).transpose().multiply(mesh.matrix)
    let extent = 1
    for (let i = 0; i<count; ++i) {
      const obj = current[i]
      pose(form,i/count,phase,obj)
      if (transition < 1) {
        const k = Math.max(0,Math.min(1,(transition-i/count*.2)/.8))
        const remaining = 1 - k*k*(3-2*k)
        obj.position.lerp(origin[i].position,remaining)
        obj.quaternion.slerp(origin[i].quaternion,remaining)
        obj.scale.lerp(origin[i].scale,remaining)
      }
      obj.updateMatrix()
      mesh.setMatrixAt(i,obj.matrix)
      // Bound the rotating fins in camera space, including intermediate poses.
      const m = projection.multiplyMatrices(modelView,obj.matrix).elements
      const bound = (k:number)=>Math.abs(m[12+k])+.665*Math.abs(m[k])+.875*Math.abs(m[4+k])+.035*Math.abs(m[8+k])
      extent = Math.max(extent,bound(0)/2.92,bound(1)/2.44)
    }
    mesh.scale.setScalar((1+.085*eye.z)/extent)
    mesh.instanceMatrix.needsUpdate = true
    renderer.render(scene,camera)
  }
  function frame(time: number) {
    const dt = Math.min(.067,(time-previous)/1000)
    if (dt < 1/60-.001) return
    previous = time
    render(dt)
  }
  const resize = new ResizeObserver(()=>{
    const {clientWidth:w,clientHeight:h} = canvas
    if (!h || !w) return
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(1600000/(w*h))))
    renderer.setSize(w,h,false)
    const width = Math.max(6.19,5.45*w/h)
    camera.right = width/2
    camera.left = -camera.right
    camera.top = width*h/w/2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    render(0)
    canvas.classList.add('ready')
  })
  resize.observe(canvas)
  return {
    view,
    point(px:number,py:number) {pointerX=px;pointerY=py},
    select(next: Form,animated:boolean) {
      if (form === next) return
      origin.forEach((obj,i)=>obj.copy(current[i],false))
      form = next
      transition = active && animated ? 0 : 1
      render(0)
    },
    run(visible:boolean) {
      if (active === visible) return
      active = visible
      previous = performance.now()
      if (!visible && transition<1) {transition=1;render(0)}
      renderer.setAnimationLoop(visible ? frame : null)
    },
  }
}

import {
  CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry,
  SRGBColorSpace, Vector3, type Camera, type Raycaster,
} from 'three'

const width = .184
const height = .156
const buttonWidth = .159
const buttonHeight = .041
const buttonY = -.048

function card(w:number, h:number, draw:(c:CanvasRenderingContext2D)=>void) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w*6000)
  canvas.height = Math.round(h*6000)
  draw(canvas.getContext('2d')!)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return new Mesh(new PlaneGeometry(w,h), new MeshBasicMaterial({
    map, transparent:true, side:DoubleSide, toneMapped:false, depthWrite:false,
  }))
}

export function wristGuide() {
  const left = new Group()
  left.visible = false
  const panel = card(width,height,c=>{
    const {width:w,height:h} = c.canvas
    c.fillStyle = '#fff6e5'
    c.strokeStyle = '#d3a266'
    c.lineWidth = 10
    c.beginPath()
    c.roundRect(6,6,w-12,h-12,64)
    c.fill()
    c.stroke()
    c.textBaseline = 'middle'
    const rows = [
      ['Move', 'Left stick'],
      ['Turn', 'Right stick'],
      ['Travel', 'Hold A or X and pull'],
      ['Select', 'Right trigger'],
    ]
    rows.forEach(([action,input],index)=>{
      const y = 105 + 138*index
      c.fillStyle = '#873915'
      c.font = '700 68px "Inter Tight", Arial, sans-serif'
      c.fillText(action,78,y,246)
      c.fillStyle = '#281b1d'
      c.font = '600 66px "Inter Tight", Arial, sans-serif'
      c.fillText(input,383,y,646)
      if (index<rows.length-1) {
        c.fillStyle = '#dfc69b'
        c.fillRect(78,y+67,w-156,3)
      }
    })
  })
  // Offset along the inner wrist, keeping the fingers free.
  panel.position.set(.065,.062,0)
  panel.visible = false
  left.add(panel)
  const button = card(buttonWidth,buttonHeight,c=>{
    const {width:w,height:h} = c.canvas
    c.fillStyle = '#fff'
    c.beginPath()
    c.roundRect(0,0,w,h,45)
    c.fill()
    c.globalCompositeOperation = 'destination-out'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '700 87px "Inter Tight", Arial, sans-serif'
    c.fillText('Exit VR',w/2,h/2)
  })
  button.position.set(0,buttonY,.001)
  button.renderOrder = 1
  const cursor = new Mesh(new RingGeometry(.003,.0047,24),new MeshBasicMaterial({
    color:0xffd064, transparent:true, depthWrite:false, side:DoubleSide,
  }))
  cursor.renderOrder = 2
  panel.add(button,cursor)
  const eye = new Vector3()
  const towardEye = new Vector3()
  const normal = new Vector3()

  function pose(grip:Group|undefined, camera:Camera) {
    left.visible = !!grip
    cursor.visible = false
    button.material.color.setHex(0x913625)
    if (!grip) {
      panel.visible = false
      return
    }
    left.position.copy(grip.position)
    left.quaternion.copy(grip.quaternion)
    left.updateWorldMatrix(true,false)
    camera.getWorldPosition(eye)
    // +X is the inner face of the left hand in WebXR grip space.
    normal.set(1,0,0).transformDirection(left.matrixWorld)
    towardEye.setFromMatrixPosition(left.matrixWorld).sub(eye).negate().normalize()
    const facing = normal.dot(towardEye)
    panel.visible = panel.visible ? normal.y>.46 && facing>.32 : normal.y>.62 && facing>.44
    if (!panel.visible) return
    panel.lookAt(eye)
    panel.updateWorldMatrix(false,true)
  }

  function point(ray:Raycaster) {
    if (!panel.visible) return
    // Treat the whole panel as opaque to picking. Only the button can exit.
    const hit = ray.intersectObject(panel,false)[0]
    if (!hit?.uv) return
    const x = (hit.uv.x-.5)*width
    const y = (hit.uv.y-.5)*height
    const exit = Math.abs(x)<=buttonWidth/2 && Math.abs(y-buttonY)<=buttonHeight/2
    if (exit) button.material.color.setHex(0xdc4923)
    cursor.visible = true
    cursor.position.set(x,y,.002)
    cursor.material.color.setHex(exit ? 0xffeb8c : 0xaf4025)
    return {exit,distance:hit.distance}
  }
  return {left,pose,point}
}

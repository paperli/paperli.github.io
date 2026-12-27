import {
  DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Scene, SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type content from '../content.json'

export async function headset(canvas: HTMLCanvasElement, prefix:string, xr: typeof content.xr) {
  const loader = new TextureLoader()
  const [model,maps] = await Promise.all([
    new GLTFLoader().loadAsync(prefix+xr.model),
    Promise.all(xr.experiences.map(async exp=>{
      const map = await loader.loadAsync(prefix+exp.image)
      map.colorSpace = SRGBColorSpace
      map.flipY = false
      map.repeat.y = .581
      map.offset.y = exp.id === 'driving' ? .31 : .22
      return map
    }))
  ])
  const renderer = new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  const camera = new PerspectiveCamera(17.7,1.5625,.1,100)
  camera.position.set(1.35,2.58,10)
  camera.lookAt(0,.26,0)
  const scene = new Scene()
  const key = new DirectionalLight(0xfff7ef,2.3)
  key.position.set(-4,7,3)
  const rim = new DirectionalLight(0xddeeff,3.5)
  rim.position.set(4,2,-2)
  const obj = model.scene
  scene.add(obj,new HemisphereLight(0xf0f4ff,0x706271,2),key,rim)
  const display = obj.getObjectByName('Display') as Mesh
  const screen = new MeshBasicMaterial({map:maps[0],toneMapped:false})
  display.material = screen
  let selected = 0
  function draw() { renderer.render(scene,camera) }
  const resize = new ResizeObserver(()=>{
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    draw()
    canvas.classList.add('ready')
  })
  resize.observe(canvas)
  return {
    select(index:number,animated:boolean) {
      if (selected === index) return
      selected = index
      screen.map = maps[index]
      draw()
      if (animated) canvas.animate([{opacity:.35},{opacity:1}],{duration:410,easing:'ease-out'})
    },
    pose(progress:number) {
      obj.rotation.set((progress-.5)*.16,(progress-.5)*.7,(progress-.5)*.26)
      draw()
    }
  }
}

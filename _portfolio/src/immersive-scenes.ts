import {
  CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, RingGeometry, ShapeGeometry, SRGBColorSpace, TextureLoader, VideoTexture, Vector2, type ShaderMaterial,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type portfolio from '../content.json'
import type {createVisor} from './headset'
import type {createSpatialSculpture} from './sculpture'
import {phoneFactory} from './phones'

import {galleryMaterials, installRoom, inscription, shadow, type Navigate} from './gallery'
import {installations, phoneRadius, rooms, type Chapter} from './floor-plan'

const assets = '/assets/portfolio/'
export type Target = {surface: Mesh, action: () => void, aim?: Vector2}

function label(parent: Group, width: number, height: number, x: number, y: number, z: number, font = 'Inter Tight') {
  const canvas = document.createElement('canvas')
  const density = 1.5
  const pixelsWide = Math.ceil(width * 660)
  const pixelsHigh = Math.ceil(height * 660)
  canvas.width = Math.ceil(pixelsWide * density)
  canvas.height = Math.ceil(pixelsHigh * density)
  const paint = canvas.getContext('2d')!
  paint.scale(density, density)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const surface = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
    map: texture, transparent: true, toneMapped: false, depthWrite: false,
  }))
  surface.position.set(x, y, z)
  parent.add(surface)
  function write(lines: string[], size: number, color: string) {
    paint.clearRect(0, 0, pixelsWide, pixelsHigh)
    paint.fillStyle = color
    paint.textAlign = 'center'
    paint.textBaseline = 'middle'
    paint.font = `600 ${size}px "${font}", Arial, sans-serif`
    lines.forEach((line, index) => {
      const offset = index - (lines.length - 1) / 2
      paint.fillText(line, pixelsWide / 2, pixelsHigh / 2 + offset * size * 1.19, pixelsWide - 24)
    })
    texture.needsUpdate = true
  }
  return {surface, write}
}

function block(parent: Group, dimensions: [number, number, number], position: [number, number, number],
  color: number, radius = .025) {
  const mesh = new Mesh(new RoundedBoxGeometry(...dimensions, 2, radius),
    new MeshStandardMaterial({color, roughness: .78}))
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

type Placement = typeof installations.Principles[number]

function station(parent:Group, {x,z,yaw}:Placement) {
  const stand = new Group()
  stand.position.set(x,0,z)
  stand.rotation.y = yaw
  parent.add(stand)
  return stand
}

// A brass inlay follows the arc of the phones, flush with the walkable floor.
function inlay(parent:Group,radius:number,span:number,width:number,material:ShaderMaterial) {
  const ring = new Mesh(new RingGeometry(radius-width,radius,128,1,Math.PI/2-span/2,span),material)
  ring.rotation.x = -Math.PI/2
  ring.position.y = .004
  parent.add(ring)
}

const textureLoader = new TextureLoader()
function imageMaterial(path: string, color = 0x39363c) {
  const material = new MeshBasicMaterial({color, toneMapped: false})
  const texture = textureLoader.load(assets + path, () => {
    material.color.set(0xffffff)
    material.needsUpdate = true
  }, undefined, () => {})
  texture.colorSpace = SRGBColorSpace
  material.map = texture
  return material
}

function device(parent: Group, width: number, height: number, x: number, y: number, z: number,
  tilt: number, material: MeshBasicMaterial) {
  const body = new Group()
  body.position.set(x, y, z)
  body.rotation.y = tilt
  parent.add(body)
  block(body, [width, height, .045], [0, 0, 0], 0x201e22, .022)
  const screen = new Mesh(new PlaneGeometry(width - .026, height - .039), material)
  screen.position.z = .024
  body.add(screen)
  return screen
}

function controllerMaterial(accent: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 272
  canvas.height = 552
  const g = canvas.getContext('2d')!
  g.fillStyle = '#30226c'
  g.fillRect(0, 0, 272, 552)
  g.fillStyle = '#ffda52'
  g.textAlign = 'center'
  g.font = 'italic 600 38px Georgia'
  g.fillText('Weekend', 136, 100)
  g.beginPath()
  g.arc(136, 289, 79, 0, Math.PI * 2)
  g.fillStyle = accent
  g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.roundRect(123, 248, 26, 58, 13)
  g.fill()
  g.strokeStyle = '#ffffff'
  g.lineWidth = 7
  g.beginPath()
  g.arc(136, 290, 24, 0, Math.PI)
  g.moveTo(136, 314)
  g.lineTo(136, 333)
  g.moveTo(118, 333)
  g.lineTo(154, 333)
  g.stroke()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new MeshBasicMaterial({map, toneMapped: false})
}

export function buildChapter(chapter: Chapter, root: Group, onContact: (id: string) => void,
  factories: {sculpture: typeof createSpatialSculpture, visor: typeof createVisor}, reduced: boolean,
  content: typeof portfolio, navigate: Navigate, materials: ReturnType<typeof galleryMaterials>) {
  const group = new Group()
  root.add(group)
  const targets: Target[] = []
  const room = installRoom(group,rooms[chapter],materials,targets,navigate,content,onContact,reduced)
  const controls = room.controls
  function goldEdge(parent:Group,w:number,d:number,y:number) {
    const edge = new Mesh(new RoundedBoxGeometry(w,.02,d,2,.008),materials.gold.metal)
    edge.position.y = y
    parent.add(edge)
  }
  let update = (_time: number) => {}
  let stop = () => {}
  let release = () => {}

  switch (chapter) {
    case 'Principles': {
      const sculptures = content.principles.map((principle,i)=>{
        const placement = installations.Principles[i]
        const stand = station(group,placement)
        const {width:w,depth:d} = placement
        shadow(stand,[0,.008,0],w*1.7,d*1.8)
        block(stand,[w-.2,.12,d-.2],[0,.06,0],0x352626)
        const base = block(stand,[w,.61,d],[0,.425,0],0x473331,.045)
        goldEdge(stand,w-.024,d-.024,.74)
        block(stand,[w,.056,d],[0,.778,0],0xfff5e5,.02)
        room.blockers.push(base)
        shadow(stand,[0,.81,0],w,d*.83)
        const {fins,update:shape} = factories.sculpture()
        fins.position.set(0,1.67,0)
        fins.scale.setScalar(.30)
        stand.add(fins)
        // The animated forms cannot obscure the words at seated eye height.
        const quote = label(stand,w-.18,.55,0,.43,d/2+.005)
        quote.write(principle.lines,90,'#fff6dd')
        return (time:number) => shape(principle.id as Parameters<typeof shape>[0],reduced ? .35 : time*.00048)
      })
      update = time=>sculptures.forEach(animate=>animate(time))
      break
    }
    case 'Gaming': {
      const preview = new Group()
      group.add(preview)
      block(preview, [2.9, .045, 2.5], [0, .023, -2.3], 0x9b6752, .02)
      block(preview, [2.72, .58, .59], [0, .39, -3.91], 0x52322b)
      for (const x of [-.9, 0, .9]) block(preview, [.875, .44, .03], [x, .4, -3.604], 0x644136)
      block(preview, [2.77, 1.58, .15], [0, 1.76, -3.95], 0x17141c, .05)
      const screen = new Mesh(new PlaneGeometry(2.65, 1.49), imageMaterial(content.gaming.screen))
      screen.position.set(0, 1.76, -3.867)
      preview.add(screen)
      const lamp = new Mesh(new CylinderGeometry(.23, .30, .22, 24),
        new MeshStandardMaterial({color: 0xff7d2a, emissive: 0xff6b1e, emissiveIntensity: .34}))
      lamp.position.set(-1.72, 1.04, -3.63)
      preview.add(lamp)
      block(preview, [.12, .36, .12], [-1.72, .77, -3.63], 0x684335)
      block(preview, [3.2, .45, .8], [0, .22, -1.02], 0x994727, .15)
      for (const side of [-1, 1]) {
        device(preview, .36, .71, side * 1.06, 1.42, -2.52, -side * .19,
          controllerMaterial(side < 0 ? '#1686ff' : '#ff8629'))
      }
      const credit = label(group, 2.42, .18, 0, 2.72, -3.87)
      credit.write([content.gaming.credit], 70, '#fff5ed')

      let closed = false
      release = () => { closed = true }
      void import('./lounge').then(async ({createLounge}) => {
        if (closed) return
        const {group: lounge, players, table, backdrop, floor} = await createLounge(assets, content.gaming)
        // No GPU resources have been uploaded until the first render. The
        // session's normal scene traversal disposes both groups once attached.
        if (closed) return
        lounge.scale.setScalar(.88)
        lounge.position.z = -3.68
        // The shared gallery now supplies the floor and walls around the set.
        floor.visible = false
        backdrop.scale.set(.89,.47,1)
        table.position.z -= .8
        players.forEach((player, i) => {
          const side = i * 2 - 1
          player.position.set(side * 1.63, 1.9, 1.92)
          player.rotation.set(-.07, -side * .52, -side * .15)
        })
        credit.surface.position.set(0,3.09,-3.67)
        credit.surface.scale.setScalar(1.36)
        group.add(lounge)
        preview.visible = false
      }).catch(error => console.warn('Using the immersive gaming preview', error))
      break
    }
    case 'VR': {
      for (const experience of content.xr.experiences) {
        const driving = experience.id === 'driving'
        const stand = station(group,installations.VR[driving ? 0 : 1])

        shadow(stand,[0,.008,0],3.35,1.85)
        block(stand,[2.04,.13,.76],[0,.065,0],0x1b2832)
        const base = block(stand,[2.26,.79,.9],[0,.495,0],0x273e4e,.055)
        goldEdge(stand,2.28,.92,.887)
        block(stand,[2.3,.064,.94],[0,.927,0],0xdedbd2)
        shadow(stand,[0,.962,0],2.18,.77)
        for (const x of [-.61,.61]) {
          block(stand,[.072,.27,.07],[x,1.08,0],0xd5ac70)
        }
        inscription(stand,[0,.586,.455],2.03,.24,experience.title,148)
        inscription(stand,[0,.359,.455],1.92,.16,experience.credit,96,0xf3c782)

        const visor = factories.visor()
        visor.object.scale.setScalar(.63)
        // The shared model is authored forward of its origin. Center the
        // housing over the two supports and keep the notch unobstructed.
        visor.object.position.set(0,1.7,-.43)
        stand.add(visor.object)
        const view = textureLoader.load(assets + experience.image)
        view.colorSpace = SRGBColorSpace
        view.flipY = false
        view.repeat.y = .581
        view.offset.y = driving ? .31 : .22
        visor.display.material.map = view
        room.blockers.push(base,visor.display)
      }
      break
    }
    case 'Apps': {
      inlay(group,phoneRadius,Math.PI*.6,.027,materials.gold.metal)
      const video = document.createElement('video')
      video.playsInline = true
      video.muted = true
      video.preload = 'none'
      const videoMap = new VideoTexture(video)
      videoMap.colorSpace = SRGBColorSpace
      const activeMaterial = new MeshBasicMaterial({map: videoMap, toneMapped: false})
      let active = -1
      let playback = 0
      const createPhone = phoneFactory()
      const screens: Mesh<ShapeGeometry, MeshBasicMaterial>[] = []
      const posters = content.mobile.projects.map(project => imageMaterial(project.poster))
      stop = () => {
        playback++
        video.pause()
        if (active >= 0) screens[active].material = posters[active]
        active = -1
      }
      video.addEventListener('ended', stop)
      release = () => {
        video.removeEventListener('ended', stop)
        video.removeAttribute('src')
        video.load()
        activeMaterial.dispose()
        videoMap.dispose()
      }
      content.mobile.projects.forEach((project, i) => {
        const placement = installations.Apps[i]
        const stand = station(group,placement)
        const {width:w,depth:d} = placement
        shadow(stand,[0,.008,0],2.6,1.63)
        block(stand,[w-.20,.115,d-.13],[0,.0575,0],0x201b23)
        const base = block(stand,[w,.61,d],[0,.42,0],0x422f33,.05)
        goldEdge(stand,w-.018,d-.018,.735)
        block(stand,[w,.056,d],[0,.773,0],0xeedec8,.02)
        block(stand,[.13,.31,.105],[0,.93,-.05],0xb48d63)
        shadow(stand,[0,.805,0],1.2,.57)
        const {body,screen,frame} = createPhone(posters[i],i)
        body.position.set(0,1.91,.024)
        body.scale.setScalar(.945)
        stand.add(body)
        room.blockers.push(base,frame)
        screens.push(screen)
        const toggle = () => {
          if (active === i) { stop(); return }
          stop()
          active = i
          const attempt = playback
          video.src = assets + project.video
          void video.play().then(() => {
            if (playback === attempt) screen.material = activeMaterial
          }).catch(() => {
            if (playback === attempt) stop()
          })
        }
        const title = inscription(stand,[.103,.51,.448],.94,.22,project.name,137)
        inscription(stand,[0,.30,.448],1.26,.15,project.short,86,0xe7c583)
        const play = inscription(stand,[-.485,.51,.448],.18,.18,'▶',104)
        const pause = inscription(stand,[-.485,.51,.448],.18,.18,'Ⅱ',104,0xfac370)
        // The whole front caption is selectable. The plinth sides and
        // the metal back of the phone should only stop the beam.
        const caption = new Mesh(new PlaneGeometry(w-.06,.56),new MeshBasicMaterial({visible:false}))
        caption.position.set(0,.42,d/2+.009)
        stand.add(caption)
        targets.push({surface:screen,action:toggle},{surface:caption,action:toggle})
        controls.push(hover=>{
          play.visible = active !== i
          pause.visible = !play.visible
          const aimed = hover.has(screen) || hover.has(caption)
          title.material.color.setHex(aimed ? 0x82fff3 : active===i ? 0xfac370 : 0xffefd2)
          base.material.emissive.setHex(aimed ? 0x192528 : 0x000000)
        })
      })
      break
    }
  }
  return {group, targets, controls, blockers:room.blockers, locate:room.locate, update, stop, release() {
    release()
    room.release()
  }}
}

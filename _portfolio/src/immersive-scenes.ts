import {
  CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, TextureLoader, VideoTexture, Vector2,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type portfolio from '../content.json'
import type {createVisor} from './headset'
import type {createSpatialSculpture} from './sculpture'

import {galleryMaterials, ink, installRoom, inscription, link, plaque, shadow, type Navigate} from './gallery'
import {rooms, type Chapter} from './floor-plan'

const assets = '/assets/portfolio/'
export type SceneState = {experience: number}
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

export function buildChapter(chapter: Chapter, root: Group, state: SceneState, onContact: (id: string) => void,
  factories: {sculpture: typeof createSpatialSculpture, visor: typeof createVisor}, reduced: boolean,
  content: typeof portfolio, navigate: Navigate, materials: ReturnType<typeof galleryMaterials>) {
  const group = new Group()
  root.add(group)
  const targets: Target[] = []
  const room = installRoom(group,rooms[chapter],materials,targets,navigate,content,onContact,reduced)
  const controls = room.controls
  let update = (_time: number) => {}
  let stop = () => {}
  let release = () => {}

  switch (chapter) {
    case 'Principles': {
      const sculptures = content.principles.map((principle,i)=>{
        const x = (i-1)*2.42
        block(group,[1.53,.78,1.18],[x,.39,-2.8],0xe7ddd0,.04)
        shadow(group,[x,.008,-2.8],2.4,1.95)
        shadow(group,[x,.79,-2.8],1.45,.91)
        const {fins,update:shape} = factories.sculpture()
        fins.position.set(x,1.63,-2.8)
        group.add(fins)
        const quote = label(group,2.28,.77,x,2.92,-3.99)
        quote.write(principle.lines,121,'#fff6dd')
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
      shadow(group,[0,.008,-3.49],5.45,2.16)
      shadow(group,[0,.863,-3.45],2.47,.91)
      block(group, [3.8, .095, .91], [0, .81, -3.49], 0xc7c5c8)
      for (const side of [-1, 1]) block(group, [.23, .78, .68], [side * 1.46, .39, -3.49], 0x797782)
      const visor = factories.visor()
      visor.object.scale.setScalar(.54)
      visor.object.position.set(0, 1.75, -3.36)
      group.add(visor.object)
      const originalMaterial = visor.display.material
      const maps = content.xr.experiences.map((experience, i) => {
        const material = imageMaterial(experience.image)
        material.map!.flipY = false
        material.map!.repeat.y = .65
        material.map!.offset.y = i === 0 ? .28 : .2
        return material
      })
      const heading = label(group, 2.67, .25, 0, 2.46, -2.86)
      let last = -1
      update = () => {
        if (last === state.experience) return
        last = state.experience
        visor.display.material = maps[last]
        const experience = content.xr.experiences[last]
        heading.write([`${experience.title} · ${experience.credit}`], 74, '#fff3dc')
      }
      release = () => {
        originalMaterial.dispose()
        maps.forEach(material => { material.map?.dispose(); material.dispose() })
      }
      content.xr.experiences.forEach((item, i) => {
        const x = (i-.5)*.85
        plaque(group,[.8,.29,.07],[x,.835,-3.012])
        const plate = inscription(group,[x,.835,-2.97],.76,.26,item.label,96,ink)
        controls.push(link(plate,targets,()=>{ state.experience = i },()=>state.experience === i))
      })
      break
    }
    case 'Apps': {
      shadow(group,[0,.008,-3.2],5.1,2.14)
      block(group, [3.08, .89, .93], [0, .445, -3.2], 0xe3b99e, .06)
      const video = document.createElement('video')
      video.playsInline = true
      video.muted = true
      video.preload = 'none'
      const videoMap = new VideoTexture(video)
      videoMap.colorSpace = SRGBColorSpace
      const activeMaterial = new MeshBasicMaterial({map: videoMap, toneMapped: false})
      let active = -1
      let playback = 0
      const screens: Mesh<PlaneGeometry, MeshBasicMaterial>[] = []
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
        const x = (i - 1) * .83
        const screen = device(group, .61, 1.22, x, 1.74, -2.82, (1 - i) * .09, posters[i])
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
        targets.push({surface: screen, action: toggle})
        block(group,[.09,.35,.09],[x,1,-2.9],0xb6825c)
        shadow(group,[x,.896,-2.96],.51,.36)
        plaque(group,[.78,.29,.04],[x,.692,-2.728])
        const title = inscription(group,[x+.082,.692,-2.7],.575,.27,project.name,89,ink)
        const play = inscription(group,[x-.276,.692,-2.696],.17,.17,'▶',66,ink)
        const pause = inscription(group,[x-.276,.692,-2.696],.17,.17,'Ⅱ',68,0xa9310a)
        targets.push({surface:play,action:toggle})
        const paint = link(title,targets,toggle,()=>active === i)
        controls.push((hover,time,dt)=>{
          play.visible = active !== i
          pause.visible = !play.visible
          if (hover.has(screen) || hover.has(play)) hover.add(title)
          paint(hover,time,dt)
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

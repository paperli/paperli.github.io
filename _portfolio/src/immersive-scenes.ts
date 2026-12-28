import {
  CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, TextureLoader, VideoTexture,
} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import type portfolio from '../content.json'
import type {createVisor} from './headset'
import type {createSpatialSculpture} from './sculpture'

const assets = '/assets/portfolio/'
export const chapters = ['Principles', 'Gaming', 'VR', 'Apps', 'About'] as const
export type Chapter = typeof chapters[number]
export type SceneState = {chapter: Chapter, principle: number, experience: number}
export type Target = {surface: Mesh, action: () => void, active?: () => boolean}

export function label(parent: Group, width: number, height: number, x: number, y: number, z: number, font = 'Inter Tight') {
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
  function write(lines: string[], size: number, color: string, background?: readonly [string, string]) {
    paint.clearRect(0, 0, pixelsWide, pixelsHigh)
    if (background) {
      const gradient = paint.createLinearGradient(0, 0, 0, pixelsHigh)
      gradient.addColorStop(0, background[0])
      gradient.addColorStop(1, background[1])
      paint.fillStyle = gradient
      paint.beginPath()
      paint.roundRect(2, 2, pixelsWide - 4, pixelsHigh - 4, Math.min(28, pixelsHigh / 3))
      paint.fill()
      paint.lineWidth = 2
      paint.strokeStyle = '#81584578'
      paint.stroke()
    }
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

export function button(parent: Group, targets: Target[], text: string | (() => string), x: number, y: number, z: number,
  width: number, action: () => void, active?: () => boolean, height = .147) {
  const panel = label(parent, width, height, x, y, z)
  const target = {surface: panel.surface, action, active}
  targets.push(target)
  let previous = ''
  const backgrounds = {
    idle: ['#fff9f1', '#f1dcc8'],
    hover: ['#fff2df', '#f4c398'],
    selected: ['#ffe2c3', '#f2ac81'],
  } as const
  return (hovered: Set<Mesh>) => {
    const style = hovered.has(panel.surface) ? 'hover' : active?.() ? 'selected' : 'idle'
    const caption = typeof text === 'function' ? text() : text
    const appearance = style + caption
    if (appearance === previous) return
    previous = appearance
    panel.write([caption], 42, '#35231e', backgrounds[style])
  }
}

function block(parent: Group, dimensions: [number, number, number], position: [number, number, number],
  color: number, radius = .025) {
  const mesh = new Mesh(new RoundedBoxGeometry(...dimensions, 2, radius),
    new MeshStandardMaterial({color, roughness: .78}))
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

function room(parent: Group, wall: number, floor: number) {
  block(parent, [8, .12, 8], [0, -.06, -1], floor)
  block(parent, [8, 3.8, .18], [0, 1.9, -5.1], wall)
  block(parent, [8, .15, 8], [0, 3.79, -1], wall)
  for (const side of [-1, 1]) {
    const trim = block(parent, [.038, .025, 5.3], [side * 2.95, 3.70, -2.10], 0xfff1d7)
    trim.material.emissive.setHex(0xffdfbd)
    trim.material.emissiveIntensity = .65
    block(parent, [.075, 3.56, .058], [side * 2.72, 1.8, -4.96], floor)
    block(parent, [.18, 3.8, 8], [side * 4, 1.9, -1], wall)
  }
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
  content: typeof portfolio) {
  const group = new Group()
  root.add(group)
  const targets: Target[] = []
  const controls: ReturnType<typeof button>[] = []
  let update = (_time: number) => {}
  let stop = () => {}
  let release = () => {}

  switch (chapter) {
    case 'Principles': {
      room(group, 0xeee8dc, 0xc5b8a4)
      block(group, [1.41, .67, .97], [0, .335, -3.1], 0xe7ddd0, .045)
      const {fins, update: shape} = factories.sculpture()
      fins.position.set(0, 1.51, -3.04)
      group.add(fins)
      const quote = label(group, 2.35, .56, 0, 2.43, -3.14)
      let last = -1
      update = time => {
        const selected = content.principles[state.principle]
        if (last !== state.principle) {
          quote.write([selected.lines.slice(0, 2).join(' '), selected.lines[2]], 75, '#211c1a')
          last = state.principle
        }
        shape(selected.id as Parameters<typeof shape>[0], reduced ? .35 : time * .00048)
      }
      const step = (direction: number) => () => {
        state.principle = (state.principle + direction + content.principles.length) % content.principles.length
      }
      controls.push(button(group, targets, 'Previous', -.69, 1.22, -2.12, .53, step(-1)),
        button(group, targets, 'Next', .69, 1.22, -2.12, .53, step(1)))
      break
    }
    case 'Gaming': {
      const preview = new Group()
      group.add(preview)
      room(preview, 0x392a40, 0x6d4b44)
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
        const {group: lounge, players, table} = await createLounge(assets, content.gaming)
        // No GPU resources have been uploaded until the first render. The
        // session's normal scene traversal disposes both groups once attached.
        if (closed) return
        lounge.scale.setScalar(1.06)
        lounge.position.z = -5.04
        // Keep the table's front edge behind the Exit VR button.
        table.position.z -= .8
        // Close the sides, ceiling and rear beyond the flat page's field of view.
        for (const side of [-1, 1]) {
          block(lounge, [.14, 4.5, 8.2], [side * 6.04, 2.2, 3.44], 0x392a45)
          const strip = block(lounge, [.04, .025, 7.8], [side * 4.64, 4.33, 3.45], 0xffe3cf)
          strip.material.emissive.setHex(0xffc9ae)
          const sconce = block(lounge, [.095, .85, .065], [side * 1.92, 2.05, 7.38], 0xffbb88)
          sconce.material.emissive.setHex(0xff9752)
        }
        block(lounge, [12, .14, 8.1], [0, 4.43, 3.44], 0x281b35)
        block(lounge, [12, 4.5, .14], [0, 2.2, 7.48], 0x322039)
        // Both hands sit beside the table and behind the navigation at z = -2.
        players.forEach((player, i) => {
          const side = i * 2 - 1
          player.position.set(side * 1.67, 1.58, 2.15)
          player.rotation.set(-.07, -side * .52, -side * .15)
        })
        credit.surface.position.set(0, 3.56, -5.02)
        credit.surface.scale.setScalar(1.45)
        group.add(lounge)
        preview.visible = false
      }).catch(error => console.warn('Using the immersive gaming preview', error))
      break
    }
    case 'VR': {
      room(group, 0xa8a6ab, 0x686870)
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
        heading.write([`${experience.title} · ${experience.credit}`], 74, '#181820')
      }
      release = () => {
        originalMaterial.dispose()
        maps.forEach(material => { material.map?.dispose(); material.dispose() })
      }
      content.xr.experiences.forEach((item, i) => {
        controls.push(button(group, targets, item.label, (i - .5) * .64, 1.23, -2.12, .57,
          () => { state.experience = i }, () => state.experience === i))
      })
      break
    }
    case 'Apps': {
      room(group, 0xe4c9b8, 0xc1a899)
      block(group, [3.08, .49, .93], [0, .245, -3.28], 0xe3b99e, .06)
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
        const caption = () => active === i ? 'Pause ' + project.name : '▶  ' + project.name
        controls.push(button(group, targets, caption, x, .99, -2.69, .71, toggle, () => active === i))
      })
      break
    }
    case 'About': {
      room(group, 0xefe6d9, 0xc4b6a2)
      block(group, [3.34, 1.54, .1], [0, 1.74, -3.23], 0xe3d4c2, .06)
      const brand = label(group, 2.8, .35, 0, 2.19, -3.16, 'Pixelify Sans')
      const drawName = () => brand.write([content.name], 153, '#211b17')
      drawName()
      if (!document.fonts.check('600 153px "Pixelify Sans"')) void document.fonts.ready.then(drawName)
      const sentences = content.bio.match(/[^.]+\./g)?.map(sentence => sentence.trim()) ?? [content.bio]
      label(group, 2.95, .38, 0, 1.78, -3.16).write(sentences, 56, '#352c26')
      content.contacts.forEach((contact, index) => {
        const x = index % 2 ? .47 : -.47
        const y = index < 2 ? 1.44 : 1.24
        const name = contact.id === 'email' ? contact.handle : `${contact.label} · ${contact.handle}`
        controls.push(button(group, targets, name, x, y, -2.42, .88, () => onContact(contact.id)))
      })
      break
    }
  }
  return {group, targets, controls, update, stop, release}
}

import {
  Group, Mesh, MeshBasicMaterial, NoColorSpace, PlaneGeometry, ShaderMaterial,
  SRGBColorSpace, TextureLoader, Vector2,
} from 'three'
import type portfolio from '../content.json'
import type {Target} from './immersive-scenes'
import {canvasMap, frame, plane} from './gallery'

function installPortrait(wall: Group, content: typeof portfolio) {
  const width = 1.26
  const height = width * 1.25
  frame(wall, -1.34, 1.68, width, height)
  const portrait = new TextureLoader().load('/assets/portfolio/paper-lee.webp')
  portrait.colorSpace = SRGBColorSpace
  portrait.anisotropy = 4
  plane(wall, width, height, [-1.34, 1.68, .12], new MeshBasicMaterial({map: portrait}))

  const bio = canvasMap(2048, 1280, c => {
    c.fillStyle = '#fff4de'
    c.font = '600 288px "Pixelify Sans", monospace'
    c.fillText(content.name, 0, 235, 2032)
    c.font = '600 100px "Inter Tight", Arial, sans-serif'
    c.fillStyle = '#ffbb72'
    c.fillText(content.role, 12, 404)
    c.fillRect(12, 493, 190, 6)
    c.fillStyle = '#fff4de'
    c.font = '500 90px "Inter Tight", Arial, sans-serif'
    let line = ''
    let y = 646
    for (const word of content.bio.split(' ')) {
      const next = (line + ' ' + word).trim()
      if (c.measureText(next).width > 2024) {
        c.fillText(line, 12, y)
        line = word
        y += 116
      } else line = next
    }
    c.fillText(line, 12, y)
  })
  plane(wall, 2.56, 1.6, [.88, 1.68, .035], new MeshBasicMaterial({
    map: bio, transparent: true, depthWrite: false, toneMapped: false,
  }))
}

// Build a rounded relief from the same 24-unit SVG symbols as the page header.
// Red encodes height. Green and blue store the resting and illuminated
// captions, so aiming at the frame reveals the actual handle.
function iconRelief(id: string, caption: string, handle:string) {
  const symbol = document.querySelector('#i-' + id + ' path')
  const path = new Path2D(symbol!.getAttribute('d')!)
  const relief = canvasMap(768, 768, c => {
    c.save()
    c.translate(156, 72)
    c.scale(19, 19)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = 2.4
    c.shadowColor = '#070b19cc'
    c.shadowBlur = 11
    c.shadowOffsetY = 12
    c.stroke(path)
    c.shadowColor = 'transparent'
    for (let i = 0; i < 32; i++) {
      const radius = 1 - i / 32
      const height = Math.round(255 * Math.sqrt(1 - radius * radius))
      c.strokeStyle = 'rgb(' + height + ',0,0)'
      c.lineWidth = 2.4 * radius
      c.stroke(path)
    }
    c.restore()
    c.fillStyle = c.strokeStyle = '#00ffff'
    c.fillRect(44, 596, 680, 4)
    c.fillStyle = '#00ff00'
    c.font = '600 92px "Inter Tight", Arial, sans-serif'
    c.fillText(caption, 40, 715, 558)
    c.globalCompositeOperation = 'lighter'
    c.fillStyle = '#0000ff'
    c.font = '600 74px "Inter Tight", Arial, sans-serif'
    c.fillText(handle, 40, 707, 558)
    c.lineWidth = 11
    c.lineCap = 'square'
    c.beginPath()
    c.moveTo(646, 710)
    c.lineTo(710, 646)
    c.lineTo(650, 646)
    c.moveTo(710, 646)
    c.lineTo(710, 706)
    c.stroke()
  })
  relief.colorSpace = NoColorSpace
  return relief
}

const vertexShader = `
  varying vec2 coords;
  void main() {
    coords = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`

const fragmentShader = `
  varying vec2 coords;
  uniform sampler2D relief;
  uniform vec2 aim;
  uniform float focus;
  uniform float phase;
  void main() {
    vec4 mask = texture2D(relief, coords);
    vec2 stepX = vec2(.004, 0.);
    vec2 stepY = stepX.yx;
    float dx = texture2D(relief, coords - stepX).r - texture2D(relief, coords + stepX).r;
    float dy = texture2D(relief, coords - stepY).r - texture2D(relief, coords + stepY).r;
    vec3 normal = normalize(vec3(dx, dy, .22));
    float sky = .5 + .5 * sin(4. * normal.y + 2. * normal.x + 10. * coords.y);
    vec3 metal = mix(vec3(.11, .15, .21), vec3(.94, .97, 1.), sky);
    metal += .32 * max(0., normal.y);
    vec3 paper = mix(vec3(.012,.014,.025), vec3(.054,.064,.092), coords.y);
    if (focus > .001) {
      float beam = exp(-5. * dot(coords - aim, coords - aim));
      float sweep = coords.x + .48 * coords.y + .1 * normal.x;
      float gloss = pow(max(0., cos(sweep * 8. - phase)), 12.);
      metal += focus * (vec3(.04,.07,.12) + gloss + .14 * beam);
      vec2 border = min(coords, 1. - coords);
      paper += focus * vec3(.38,.74,1.) * (.09 * beam + .66 * exp(-120. * min(border.x,border.y)));
    }
    vec3 reliefColor = mix(vec3(.003,.005,.012), metal, smoothstep(.01,.17,mask.r));
    vec3 ink = mix(vec3(1.,.86,.63), vec3(.39,.98,.95), focus);
    float letters = mix(mask.g, mask.b, smoothstep(.3, .7, focus));
    vec3 color = coords.y < .235 ? mix(paper,ink,letters*mask.a) : mix(paper,reliefColor,mask.a);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }`

export function installArtistWalls(left: Group, right: Group, targets: Target[], content: typeof portfolio,
  onContact: (id: string) => void, reduced: boolean) {
  installPortrait(left, content)
  const size = 1.02
  const icons = content.contacts.map(({id, label, handle}, index) => {
    const x = -.6 + (index % 2 - .5) * 1.26
    const y = index < 2 ? 2.30 : 1.04
    frame(right, x, y, size, size)
    const relief = iconRelief(id, label, handle)
    const aim = new Vector2(.5, .5)
    const uniforms = {
      relief: {value: relief}, aim: {value: aim}, focus: {value: 0}, phase: {value: 0},
    }
    const surface = new Mesh(new PlaneGeometry(size, size), new ShaderMaterial({
      uniforms, vertexShader, fragmentShader, toneMapped: false,
    }))
    surface.position.set(x, y, .12)
    right.add(surface)
    targets.push({surface, aim, action: () => onContact(id)})

    function paint(hover: Set<Mesh>, time: number, dt: number) {
      const active = hover.has(surface)
      const target = active ? 1 : 0
      uniforms.focus.value += (target - uniforms.focus.value) * (reduced ? 1 : 1 - Math.exp(-dt * 16))
      uniforms.phase.value = reduced ? 0 : time * .003
    }
    return {paint, relief}
  })
  return {
    controls: icons.map(icon => icon.paint),
    release: () => icons.forEach(icon => icon.relief.dispose()),
  }
}

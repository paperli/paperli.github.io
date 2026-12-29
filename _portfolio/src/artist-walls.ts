import {
  Group, Mesh, MeshBasicMaterial, NoColorSpace, PlaneGeometry, ShaderMaterial,
  SRGBColorSpace, TextureLoader, Vector2,
} from 'three'
import type portfolio from '../content.json'
import type {Target} from './immersive-scenes'
import {canvasMap, darkPlate, frame, plane} from './gallery'

const bioWidth = 2.24
const bioLeft = -.27
const bioTop = 2.55

function installPortrait(wall: Group, content: typeof portfolio) {
  const width = 1.26
  const height = width * 1.25
  frame(wall, -1.24, 1.68, width, height)
  const portrait = new TextureLoader().load('/assets/portfolio/paper-lee.webp')
  portrait.colorSpace = SRGBColorSpace
  portrait.anisotropy = 4
  plane(wall, width, height, [-1.24, 1.68, .12], new MeshBasicMaterial({map: portrait}))

  let baseline = 646
  const bio = canvasMap(2048, 1280, c => {
    c.fillStyle = '#fff4de'
    c.font = '600 288px "Pixelify Sans", monospace'
    c.fillText(content.name, 0, 235, 2032)
    c.font = '600 100px "Inter Tight", Arial, sans-serif'
    c.fillStyle = '#acdc76'
    c.fillText(content.role, 12, 404)
    c.fillRect(12, 493, 190, 6)
    c.fillStyle = '#fff4de'
    c.font = '500 90px "Inter Tight", Arial, sans-serif'
    let line = ''
    for (const word of content.bio.split(' ')) {
      const next = (line + ' ' + word).trim()
      if (c.measureText(next).width > 2024) {
        c.fillText(line, 12, baseline)
        line = word
        baseline += 116
      } else line = next
    }
    c.fillText(line, 12, baseline)
  })
  const bioHeight = bioWidth * 1280 / 2048
  plane(wall, bioWidth, bioHeight, [bioLeft + bioWidth/2, bioTop - bioHeight/2, .035], new MeshBasicMaterial({
    map: bio, transparent: true, depthWrite: false, toneMapped: false,
  }))
  // Follow the last line even when a fallback font wraps the paragraph differently.
  return bioTop - baseline * bioWidth / 2048
}

// Build a rounded relief from the same 24-unit SVG symbols as the page header.
// Red encodes height. Green and blue store the resting and illuminated
// captions, so aiming anywhere on the plate reveals the actual handle.
function iconRelief(id: string, caption: string, handle: string) {
  const symbol = document.querySelector('#i-' + id + ' path')
  const path = new Path2D(symbol!.getAttribute('d')!)
  const relief = canvasMap(768, 768, c => {
    c.save()
    c.translate(228, 138)
    c.scale(13, 13)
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
    c.fillRect(299, 515, 170, 5)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#00ff00'
    c.font = '550 98px "Inter Tight", Arial, sans-serif'
    c.fillText(caption, 384, 632, 692)
    c.globalCompositeOperation = 'lighter'
    c.fillStyle = '#0000ff'
    c.font = '550 88px "Inter Tight", Arial, sans-serif'
    c.fillText(handle, 384, 632, 692)
    c.lineWidth = 10
    c.lineCap = 'square'
    c.beginPath()
    c.moveTo(648, 120)
    c.lineTo(707, 61)
    c.lineTo(651, 61)
    c.moveTo(707, 61)
    c.lineTo(707, 117)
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
  vec3 silver(float height, float beam) {
    vec2 stepX = vec2(.004, 0.);
    vec2 stepY = stepX.yx;
    float dx = texture2D(relief, coords - stepX).r - texture2D(relief, coords + stepX).r;
    float dy = texture2D(relief, coords - stepY).r - texture2D(relief, coords + stepY).r;
    vec3 normal = normalize(vec3(dx, dy, .22));
    float sky = .5 + .5 * sin(4. * normal.y + 2. * normal.x + 14. * coords.y);
    vec3 metal = mix(vec3(.105, .13, .17), vec3(.85, .89, .92), sky);
    metal += .32 * max(0., normal.y);
    if (focus > .001) {
      float sweep = coords.x + .48 * coords.y + .1 * normal.x;
      float gloss = pow(max(0., cos(sweep * 10. - phase)), 12.);
      metal += .12 * beam + .7 * focus * gloss;
    }
    return mix(vec3(.003,.005,.012), metal, smoothstep(.01,.17,height));
  }
  void main() {
    vec4 mask = texture2D(relief, coords);
    vec3 plate = mix(vec3(.008,.0086,.0116), vec3(.0176,.0185,.0242), coords.y);
    float beam = focus * exp(-5. * dot(coords - aim, coords - aim));
    plate += vec3(.036,.033,.026) * beam;
    if (coords.y < .36 || coords.y > .825) {
      vec3 brass = vec3(.624,.412,.175);
      vec3 ivory = vec3(1.,.888,.68);
      vec3 ink = coords.y < .28 ? ivory : mix(brass, ivory, focus);
      float letters = mix(mask.g, mask.b, smoothstep(.25, .75, focus));
      gl_FragColor = vec4(mix(plate, ink, letters * mask.a), 1.);
    } else {
      gl_FragColor = vec4(mix(plate, silver(mask.r, beam), mask.a), 1.);
    }
    #include <colorspace_fragment>
  }`

export function installArtistWall(wall: Group, targets: Target[], content: typeof portfolio,
  onContact: (id: string) => void, reduced: boolean) {
  const baseline = installPortrait(wall, content)
  const size = .46
  const gap = .12
  const step = size + gap
  const middle = (content.contacts.length - 1) / 2
  const y = baseline - .14 - size/2
  const face = new PlaneGeometry(size, size)
  const icons = content.contacts.map(({id, label, handle}, index) => {
    const x = bioLeft + bioWidth/2 + (index - middle) * step
    darkPlate(wall, x, y, size, size)
    const relief = iconRelief(id, label, handle)
    const aim = new Vector2(.5, .5)
    const uniforms = {
      relief: {value: relief}, aim: {value: aim}, focus: {value: 0}, phase: {value: 0},
    }
    const surface = new Mesh(face, new ShaderMaterial({
      uniforms, vertexShader, fragmentShader, toneMapped: false,
    }))
    surface.position.set(x, y, .042)
    wall.add(surface)
    targets.push({surface, aim, action: () => onContact(id)})

    function paint(hover: Set<Mesh>, time: number, dt: number) {
      const active = hover.has(surface)
      const target = active ? 1 : 0
      uniforms.focus.value += (target - uniforms.focus.value) * (reduced ? 1 : 1 - Math.exp(-dt * 16))
      uniforms.phase.value = reduced ? 0 : time * .0018
    }
    return {paint, relief}
  })
  return {
    controls: icons.map(icon => icon.paint),
    release: () => icons.forEach(icon => icon.relief.dispose()),
  }
}

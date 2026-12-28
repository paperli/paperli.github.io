import {
  AdditiveBlending, CanvasTexture, Color, Group, Mesh, PlaneGeometry,
  ShaderMaterial, SRGBColorSpace, Vector2,
} from 'three'

// The printed linework doubles as a flow map for the lamp shader.
const editions = {
  Gallery: ['Entry', '#91b7dc', '#192738', '#fff4df', 0x9fe9ff],
  Principles: ['Principles', '#77bb41', '#172d21', '#f0ffd3', 0xbaff62],
  Gaming: ['TV × Mobile', '#a7a0ff', '#251949', '#ffea94', 0xc17aff],
  VR: ['Virtual reality', '#56ccc0', '#072e41', '#e4ffa8', 0x4dfff1],
  Apps: ['Mobile apps', '#ffcf4d', '#392038', '#f74b3e', 0xffcb39],
} as const

export type Exhibit = keyof typeof editions

export function print(exhibit: Exhibit, miniature = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = miniature ? 512 : 1024
  const c = canvas.getContext('2d')!
  if (miniature) c.scale(.5,.5)
  const [title, paper, ink, accent] = editions[exhibit]
  c.fillStyle = paper
  c.fillRect(0, 0, 1024, 1024)
  c.translate(512, miniature ? 520 : 433)
  if (miniature) c.scale(1.08,1.08)
  c.strokeStyle = ink
  c.fillStyle = ink
  c.lineWidth = 12
  c.lineJoin = 'round'
  const tau = Math.PI * 2
  function panel(x: number, y: number, w: number, h: number, radius: number, fill: string) {
    c.beginPath()
    c.roundRect(x, y, w, h, radius)
    c.fillStyle = fill
    c.fill()
    c.stroke()
  }
  function disc(x: number, y: number, r: number, fill: string) {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fillStyle = fill
    c.fill()
  }
  c.save()
  if (exhibit === 'Gallery') {
    // Repeated roof planes echo the other editions. The crossbar and
    // illuminated doorway form the negative space of a capital A.
    for (let i=6;i>=0;i--) {
      const x = i*17-53
      const y = -i*10+24
      c.beginPath()
      c.moveTo(x,y-345)
      c.lineTo(x+353,y+305)
      c.lineTo(x-353,y+305)
      c.closePath()
      c.fillStyle = i ? paper : ink
      c.fill()
      c.stroke()
    }
    c.fillStyle = paper
    c.beginPath()
    c.moveTo(-53,-116)
    c.lineTo(43,62)
    c.lineTo(-149,62)
    c.closePath()
    c.fill()
    c.fillStyle = accent
    c.fillRect(-138,149,170,185)
  } else if (exhibit === 'Principles') {
    // Folding pages, echoing the fin sculpture.
    c.rotate(-.66)
    for (let i = 0; i < 24; i++) {
      c.rotate(.119)
      panel(-82, -349, 255, 546, 52, i === 23 ? accent : paper)
    }
  } else if (exhibit === 'Gaming') {
    c.rotate(-.12)
    for (let i = 0; i < 7; i++) panel(-393+i*13, -224-i*12, 610, 411, 52, i===6 ? ink : paper)
    c.lineWidth = 23
    c.strokeStyle = accent
    c.beginPath()
    c.moveTo(-234,-83)
    for (let i = 0; i < 17; i++) c.lineTo(-210+i*23, -83+Math.sin(i*2.3)*Math.sin(i*.2)*135)
    c.stroke()
    c.strokeStyle = ink
    c.lineWidth = 12
    c.rotate(.40)
    panel(78,-176,251,456,47,accent)
    disc(204,54,85,ink)
    disc(204,54,58,paper)
    panel(165,-135,79,4,2,ink)
  } else if (exhibit === 'VR') {
    c.rotate(-.24)
    for (let i=0; i<10; i++) {
      c.translate(-11,12)
      c.beginPath()
      c.moveTo(-193,-250)
      c.bezierCurveTo(-500,-250,-380,325,-94,98)
      c.quadraticCurveTo(40,-9,162,98)
      c.bezierCurveTo(450,325,553,-250,271,-250)
      c.closePath()
      c.fillStyle = i===9 ? ink : paper
      c.fill()
      c.stroke()
    }
    for (const x of [-163,243]) {
      disc(x,-51,125,accent)
      for (let i=0; i<6; i++) disc(x+i*6,-51-i*5,107-i*16,i%2 ? paper : ink)
    }
  } else {
    c.rotate(.36)
    for (let i=0; i<10; i++) {
      const x = -355+i*39
      const y = -176-i*22
      panel(x,y,333,550,62,i===9 ? accent : paper)
      if (i===9) {
        panel(x+120,y+37,93,6,3,ink)
        for (let k=0; k<12; k++) {
          const a = k*tau/12
          disc(x+166+Math.cos(a)*100,y+274+Math.sin(a)*100,21,ink)
        }
        disc(x+166,y+274,54,paper)
      }
    }
  }
  c.restore()
  c.resetTransform()
  if (!miniature) {
    c.fillStyle = ink
    c.fillRect(57,819,910,6)
    c.font = '650 117px "Inter Tight", Arial, sans-serif'
    c.fillText(title,52,955,753)
    c.lineCap = 'square'
    c.lineWidth = 15
    c.beginPath()
    c.moveTo(871,951)
    c.lineTo(952,870)
    c.lineTo(877,870)
    c.moveTo(952,870)
    c.lineTo(952,945)
    c.stroke()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

const vertexShader = `
  varying vec2 coords;
  void main() {
    coords = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`

const fragmentShader = `
  varying vec2 coords;
  uniform sampler2D art;
  uniform vec3 neon;
  uniform float focus;
  uniform float phase;
  uniform vec2 aim;
  uniform float footer;
  void main() {
    vec3 paper = texture2D(art, coords).rgb;
    vec3 result = paper * .81;
    if (focus > .001) {
      vec2 d = coords - aim;
      float r = length(d);
      float beam = exp(-6. * r*r);
      float mask = dot(paper, vec3(.30,.59,.11));
      float edge = length(vec2(dFdx(mask),dFdy(mask)));
      float wave = sin(coords.x*11. + sin(coords.y*7. - phase) * 2. + r*13. - phase*3.);
      float current = pow(max(wave,0.),5.);
      float ink = 1. - smoothstep(.045,.22,mask);
      float illustration = smoothstep(footer-.03,footer,coords.y);
      vec3 lit = paper*(1. + .5*beam);
      lit += illustration * (.04*beam + neon * (ink*(.15 + .76*current) + min(edge*4.,1.)*(.6+current)));
      vec2 border = min(coords, 1.-coords);
      lit += neon * exp(-min(border.x,border.y)*120.) * (1.+current);
      result = mix(result, lit, focus);
    }
    gl_FragColor = vec4(result,1.);
    #include <colorspace_fragment>
  }`

export function createPrint(group: Group, exhibit: Exhibit, x: number, reduced: boolean, art: CanvasTexture,
  miniature = false) {
  const neon = new Color(editions[exhibit][4])
  const uniforms = {
    art: {value: art}, neon: {value: neon}, focus: {value: 0}, phase: {value: 0},
    aim: {value: new Vector2(.5,.5)}, footer:{value:miniature ? 0 : .21},
  }
  const face = new Mesh(new PlaneGeometry(1.4,1.4), new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, toneMapped: false,
  }))
  face.position.set(x,1.61,.12)
  const glow = new Mesh(new PlaneGeometry(2.2,2.2), new ShaderMaterial({
    uniforms, vertexShader, transparent: true, blending: AdditiveBlending, depthWrite: false,
    fragmentShader: `
      varying vec2 coords;
      uniform float focus;
      uniform vec3 neon;
      void main() {
        vec2 offset = max(abs(coords-.5)-.327,0.);
        gl_FragColor = vec4(neon, .68 * focus * exp(-length(offset)*25.));
        #include <colorspace_fragment>
      }`,
  }))
  glow.position.set(x,1.61,miniature ? .11 : .011)
  group.add(face, glow)
  return {
    surface: face,
    aim: uniforms.aim.value,
    paint(hovered: Set<Mesh>, time: number, dt: number) {
      const level = hovered.has(face) ? 1 : 0
      uniforms.focus.value += (level - uniforms.focus.value) * (reduced ? 1 : 1-Math.exp(-dt*15))
      uniforms.phase.value = reduced ? 0 : time*.0013
      glow.visible = uniforms.focus.value > .001
    },

  }
}

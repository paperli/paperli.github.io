import {
  CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Shape, ShapeGeometry, SRGBColorSpace,
} from 'three'

// A separate display keeps text legible when the grip is mirrored.
function glass() {
  const x = .231, y = .5, r = .061
  const path = new Shape()
  path.moveTo(x - r, y)
  path.lineTo(-x + r, y)
  path.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI)
  path.lineTo(-x, -y + r)
  path.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5)
  path.lineTo(x - r, -y)
  path.absarc(x - r, -y + r, r, Math.PI * 1.5, Math.PI * 2)
  path.lineTo(x, y - r)
  path.absarc(x - r, y - r, r, 0, Math.PI / 2)
  const geo = new ShapeGeometry(path, 10)
  const pos = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (2*x) + .5, pos.getY(i) + .5)
  return geo
}

function controllerUI(logo: HTMLImageElement, right: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 440
  canvas.height = 952
  const c = canvas.getContext('2d')!
  const bg = c.createRadialGradient(right ? 45 : 395, 240, 25, 205, 390, 665)
  bg.addColorStop(0, right ? '#b15dff' : '#6253fc')
  bg.addColorStop(.68, right ? '#632dd6' : '#3d2bb8')
  bg.addColorStop(1, right ? '#391883' : '#251577')
  c.fillStyle = bg
  c.fillRect(0, 0, 440, 952)
  c.drawImage(logo, 72, 138, 296, 73)
  c.translate(220, 458)
  const disc = (radius: number, offset: number, color: string | CanvasGradient) => {
    c.beginPath()
    c.arc(0, offset, radius, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  c.shadowColor = '#16094099'
  c.shadowBlur = 36
  c.shadowOffsetY = 28
  disc(168, 9, '#251568')
  c.shadowBlur = c.shadowOffsetY = 0
  disc(168, 0, right ? '#421c97' : '#241d93')
  disc(148, 8, right ? '#c54215' : '#0e39b3')
  const face = c.createLinearGradient(-72, -129, 75, 138)
  face.addColorStop(0, right ? '#ffd56b' : '#57e5ff')
  face.addColorStop(.66, right ? '#ff8225' : '#1684ff')
  face.addColorStop(1, right ? '#fc6411' : '#2359ff')
  disc(148, -5, face)
  c.strokeStyle = '#ffffff88'
  c.lineWidth = 4
  c.beginPath()
  c.arc(0, -4, 146, Math.PI * 1.06, Math.PI * 1.92)
  c.stroke()
  c.lineCap = 'round'
  c.lineWidth = 13
  c.strokeStyle = '#fff'
  c.beginPath()
  c.roundRect(-22, -70, 44, 78, 22)
  c.moveTo(45, -14)
  c.arc(0, -14, 45, 0, Math.PI)
  c.moveTo(0, 31)
  c.lineTo(0, 60)
  c.moveTo(-21, 60)
  c.lineTo(21, 60)
  c.stroke()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return new MeshBasicMaterial({map, toneMapped: false})
}

export function player(model: Group, logo: HTMLImageElement, side: number) {
  const grip = model.clone()
  grip.scale.x = side
  const sleeve = grip.getObjectByName('Sleeve') as Mesh<ShapeGeometry, MeshStandardMaterial>
  if (side < 0) {
    sleeve.material = sleeve.material.clone()
    sleeve.material.color.setHex(0x7056fa)
  }
  const body = new Group()
  const screen = new Mesh(glass(), controllerUI(logo, side > 0))
  screen.position.z = .0045
  body.add(grip, screen)
  return body
}

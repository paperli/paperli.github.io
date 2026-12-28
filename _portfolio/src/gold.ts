import {
  CanvasTexture, Color, Mesh, NoColorSpace, PlaneGeometry, ShaderMaterial, Vector4,
  type Group, type Raycaster,
} from 'three'
import {halfAngle, lens} from './lamp'

const vertexShader = `
  varying vec3 worldPoint;
  varying vec2 coords;
  void main() {
    coords = uv;
    worldPoint = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`

// All gold shares the right-hand beam. The first surface limits its reach.
// The sweep uses world coordinates so it continues across adjacent pieces.
const glint = `
  varying vec3 worldPoint;
  varying vec2 coords;
  uniform vec4 source;
  uniform vec4 axis;
  uniform float slope;
  float shine(float frequency) {
    if (source.w <= 0.) return 0.;
    vec3 p = worldPoint - source.xyz;
    float along = dot(p, axis.xyz);
    if (along < 0. || along > source.w + .10) return 0.;
    float radius = .026 + slope * along;
    float r = length(p - axis.xyz * along) / radius;
    float beam = (1. - smoothstep(.22, 1.05, r))
               * (1. - smoothstep(source.w + .02, source.w + .10, along));
    if (beam <= 0.) return 0.;
    float line = dot(worldPoint, vec3(1., .81, 1.));
    float band = .5 + .5 * cos(line * frequency - axis.w);
    return beam * (.48 + .9 * pow(band, 6.) + .28 * exp(-5. * r*r));
  }
  vec3 gild(vec3 base, float brightness) {
    return base + brightness * vec3(1.24, .62, .18)
                + smoothstep(.66, 1.4, brightness) * vec3(0., .24, .62);
  }`

export function createGold() {
  const source = new Vector4(0,0,0,0)
  const axis = new Vector4(0,0,0,0)
  const uniforms = {source:{value:source},axis:{value:axis},slope:{value:Math.tan(halfAngle)}}
  function update(ray:Raycaster,distance:number,seconds:number) {
    const {origin,direction} = ray.ray
    source.set(origin.x,origin.y,origin.z,distance-lens).addScaledVector(
      axis.set(direction.x,direction.y,direction.z,0),lens)
    axis.w = seconds*4.6
  }

  const metal = new ShaderMaterial({
    uniforms, vertexShader, toneMapped:false,
    fragmentShader:glint+`
      void main() {
        gl_FragColor = vec4(gild(vec3(.64,.364,.123),shine(8.)),1.);
        #include <colorspace_fragment>
      }`,
  })
  // Draw both the fine inlay and the reflected light on the adjacent wall in
  // one pass. Thin lines keep their coverage at a distance and in stereo.
  const molding = new ShaderMaterial({
    uniforms, vertexShader, transparent:true, depthWrite:false, toneMapped:false,
    fragmentShader:glint+`
      void main() {
        float brightness = shine(8.);
        float v = abs(coords.y - .5);
        float aa = max(.003, .55*fwidth(coords.y));
        float stripe = 1. - smoothstep(.046-aa, .046+aa, v);
        float halo = exp(-v*9.) * (.05 + .55*brightness);
        vec3 color = gild(vec3(.68,.385,.137),brightness);
        gl_FragColor = vec4(color, min(1., stripe + halo));
        #include <colorspace_fragment>
      }`,
  })
  function trim(wall:Group,width:number,x:number,y:number) {
    const band = new Mesh(new PlaneGeometry(width,.22),molding)
    band.position.set(x,y,.034)
    wall.add(band)
  }

  // Red marks gold lettering or linework. The map also uses green and blue
  // for its legend and locator. Only the gold and its fringe catch the light.
  function decal(mask:CanvasTexture, color:number, frequency:number) {
    mask.colorSpace = NoColorSpace
    mask.premultiplyAlpha = true
    return new ShaderMaterial({
      uniforms:{...uniforms,mask:{value:mask},inkColor:{value:new Color(color)},frequency:{value:frequency}},
      vertexShader,toneMapped:false,
      transparent:true,depthWrite:false,
      fragmentShader:glint+`
        uniform sampler2D mask;
        uniform vec3 inkColor;
        uniform float frequency;
        void main() {
          vec4 m = texture2D(mask,coords);
          if (m.a == 0.) discard;
          float brightness = shine(frequency);
          float ink = m.r + m.g + m.b;
          float glow = max(0., m.a - ink) * min(brightness, 1.);
          float alpha = min(1., ink + glow);
          vec3 color = gild(inkColor,brightness) * m.r
                     + vec3(1.,.888,.68) * m.g + vec3(1.,.1,.052) * m.b
                     + vec3(.92,.405,.073) * glow;
          gl_FragColor = vec4(color / max(alpha,.0001),alpha);
          #include <colorspace_fragment>
        }`,
    })
  }
  return {update,trim,metal,decal}
}

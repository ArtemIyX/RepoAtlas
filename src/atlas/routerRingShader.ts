import { GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js'
import { routerLightExtent, routerQuadExtent, routerRim } from '../domain/routerGeometry'

const vertex = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  vUV = aUV;
  vec3 position = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const fragment = `
in vec2 vUV;
out vec4 finalColor;
uniform float uBreath;
uniform float uHover;
uniform float uHeld;
uniform float uSelected;
uniform float uRipple;
uniform float uPixelSize;

void main() {
  vec2 p = (vUV * 2.0 - 1.0) * ${routerQuadExtent.toFixed(2)};
  float r = length(p);
  const float rim = ${routerRim.toFixed(2)};
  float aa = max(0.001, uPixelSize * 0.8);
  float limit = 1.0 - smoothstep(0.99, ${routerLightExtent.toFixed(2)}, r);
  float reach = mix(0.11 + uBreath * 0.055, 0.063, uHeld);
  float haze = exp(-abs(r - rim) / reach) * limit;
  float halo = haze * (0.18 + uBreath * 0.08 + uHover * 0.10 + uSelected * 0.08);
  float core = 1.0 - smoothstep(rim - aa, rim + aa, r);
  float width = 0.012 + 0.008 * uSelected + 0.006 * uHeld;
  float edge = 1.0 - smoothstep(max(0.0, width - aa), width + aa, abs(r - rim));
  float rimAlpha = edge * (0.57 + 0.16 * uHover + 0.20 * uSelected + 0.07 * uHeld);
  vec3 darkness = mix(vec3(0.018, 0.020, 0.046), vec3(0.11, 0.060, 0.050), smoothstep(0.32, rim, r));
  float rippleDistance = (r - rim * mix(0.90, 0.12, uRipple)) / 0.035;
  float ripple = exp(-rippleDistance * rippleDistance) * sin(3.14159 * uRipple);
  float veil = (0.26 + 0.14 * smoothstep(0.20, rim, r)) * core;
  vec3 base = (darkness * veil + vec3(0.23, 0.27, 0.45) * ripple * 0.11) * core
            + vec3(0.85, 0.40, 0.17) * halo * (1.0 - core);
  vec3 rimLight = mix(vec3(1.0, 0.65, 0.32), vec3(1.0, 0.84, 0.60), max(uSelected, uHeld));
  float baseAlpha = veil + halo * (1.0 - core);
  finalColor = vec4(rimLight * rimAlpha + base * (1.0 - rimAlpha), rimAlpha + baseAlpha * (1.0 - rimAlpha));
}
`

export function createRouterRingProgram() {
  return GlProgram.from({ vertex, fragment, name: 'router-breathing-ring' })
}

export interface RouterRingState {
  breath: number
  hover: number
  held: number
  selected: number
  ripple: number
}

export function createRouterRingShader(radius: number, program: GlProgram) {
  const size = radius * routerQuadExtent
  const uniforms = new UniformGroup({
    uBreath: { value: 0.5, type: 'f32' },
    uHover: { value: 0, type: 'f32' },
    uHeld: { value: 0, type: 'f32' },
    uSelected: { value: 0, type: 'f32' },
    uRipple: { value: 1, type: 'f32' },
    uPixelSize: { value: 0.02, type: 'f32' },
  })
  const shader = new Shader({ glProgram: program, resources: { ringUniforms: uniforms } })
  const geometry = new MeshGeometry({
    positions: new Float32Array([-size, -size, size, -size, size, size, -size, size]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  })
  const mesh = new Mesh({ geometry, shader, cullable: true })

  return {
    mesh,
    draw({ breath, hover, held, selected, ripple }: RouterRingState, rasterScale: number) {
      uniforms.uniforms.uBreath = breath
      uniforms.uniforms.uHover = hover
      uniforms.uniforms.uHeld = held
      uniforms.uniforms.uSelected = selected
      uniforms.uniforms.uRipple = ripple
      uniforms.uniforms.uPixelSize = 1 / Math.max(1, radius * rasterScale)
    },
    dispose() {
      if (!mesh.destroyed) mesh.destroy()
      geometry.destroy()
      shader.destroy()
    },
  }
}

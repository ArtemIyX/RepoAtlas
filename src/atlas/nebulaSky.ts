const vertexSource = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`

// A folded dust lane and three independently seeded star layers.
const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_size;
uniform vec2 u_pointer;
uniform float u_time;
uniform vec4 u_lens;
uniform float u_ripple;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(cell), hash(cell + vec2(1.0, 0.0)), u.x),
    mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), u.x),
    u.y
  );
}

float dust(vec2 p) {
  return 0.57 * noise(p) + 0.27 * noise(p * 2.1 + 19.0)
       + 0.11 * noise(p * 4.5 - 8.0) + 0.05 * noise(p * 9.2);
}

float starLayer(vec2 p, float seed, float density, float reach, float pixel) {
  vec2 cell = floor(p);
  float pick = hash(cell + seed);
  vec2 center = 0.19 + 0.62 * vec2(hash(cell + seed + 9.0), hash(cell + seed + 43.0));
  float d = length(fract(p) - center);
  float core = 1.0 - smoothstep(reach * 0.36, reach + pixel, d);
  float halo = (1.0 - smoothstep(0.0, reach * 3.0 + pixel, d)) * 0.17;
  float flicker = 0.88 + 0.12 * sin(u_time * 0.7 + pick * 160.0);
  return step(1.0 - density, pick) * (core + halo) * flicker;
}

vec2 warpRouterSky(vec2 p) {
  // The lens is projected into the backdrop only. The map uses a separate canvas.
  if (u_lens.z <= 0.0) return p;
  float aspect = u_size.x / u_size.y;
  vec2 center = vec2((u_lens.x - 0.5) * aspect, 0.5 - u_lens.y);
  vec2 offset = p - center;
  float r = length(offset) / u_lens.z;
  if (r >= 1.0) return p;

  float bend = smoothstep(0.26, 0.76, r) * (1.0 - smoothstep(0.78, 1.0, r));
  float wave = 0.0;
  if (u_ripple > 0.0 && u_ripple < 1.0) {
    float crest = mix(0.92, 0.10, u_ripple);
    float phase = (r - crest) / 0.083;
    wave = phase * exp(-phase * phase) * sin(3.14159 * u_ripple);
  }

  float twist = bend * (0.25 + 0.20 * u_lens.w);
  vec2 rotated = mat2(cos(twist), sin(twist), -sin(twist), cos(twist)) * offset;
  float pull = bend * (0.25 + 0.21 * u_lens.w) + wave * 0.22 * (1.0 - r);
  return center + rotated * (1.0 - pull);
}

void main() {
  vec2 p = warpRouterSky((gl_FragCoord.xy - 0.5 * u_size) / u_size.y);
  vec2 nebula = p + u_pointer * 0.026;
  vec2 band = mat2(0.83, -0.56, 0.56, 0.83) * nebula;
  float slow = u_time * 0.008;
  float billows = dust(nebula * 3.8 + vec2(slow, -slow * 0.7) + vec2(18.9, 7.5));
  band.y += (billows - 0.5) * 0.32;
  float across = band.y + 0.045 + sin(band.x * 2.7 + 0.8) * 0.12;
  float wide = exp(-7.0 * across * across);
  float narrow = exp(-38.0 * (across + 0.036) * (across + 0.036));
  float wisps = dust(band * vec2(6.7, 11.4) + vec2(billows * 2.2, slow));
  float broken = smoothstep(0.32, 0.83, wisps);
  float voids = 0.45 + 0.55 * smoothstep(0.25, 0.64, billows);

  vec3 color = vec3(0.017, 0.021, 0.060);
  color += vec3(0.082, 0.033, 0.172) * wide * billows * voids;
  color += vec3(0.024, 0.125, 0.149) * narrow * broken * voids;
  color += vec3(0.108, 0.036, 0.094) * wide * broken * (0.55 + 0.45 * sin(band.x * 3.2));
  color *= 0.78 + 0.22 * exp(-0.9 * dot(p, p));

  float px = 1.0 / u_size.y;
  float farStars = starLayer((p + 0.009 * u_pointer) * 78.0, 41.0, 0.12, 0.047, px * 34.0);
  float midStars = starLayer((p + 0.023 * u_pointer) * 51.0, 73.0, 0.12, 0.061, px * 23.0);
  float nearStars = starLayer((p + 0.045 * u_pointer) * 34.0, 17.0, 0.073, 0.072, px * 16.0);
  color += farStars * vec3(0.19, 0.25, 0.44);
  color += midStars * vec3(0.24, 0.40, 0.47);
  color += nearStars * vec3(0.51, 0.49, 0.65);
  gl_FragColor = vec4(color, 1.0);
}
`

export interface SkyLens {
  /** Center as fractions of the backdrop width and height, measured from the top left. */
  x: number
  y: number
  /** Radius as a fraction of backdrop height. */
  radius: number
  hover: number
  ripple: number
}

const maxSkyPixels = 1280 * 720

export function getNebulaResolution(width: number, height: number) {
  const scale = Math.min(0.55, Math.sqrt(maxSkyPixels / Math.max(1, width * height)))
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  }
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return undefined
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
  gl.deleteShader(shader)
  return undefined
}

export function createNebulaRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return undefined

  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = gl.createProgram()
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex)
    if (fragment) gl.deleteShader(fragment)
    if (program) gl.deleteProgram(program)
    return undefined
  }

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.bindAttribLocation(program, 0, 'a_position')
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return undefined
  }

  const buffer = gl.createBuffer()
  if (!buffer) {
    gl.deleteProgram(program)
    return undefined
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const size = gl.getUniformLocation(program, 'u_size')
  const pointer = gl.getUniformLocation(program, 'u_pointer')
  const time = gl.getUniformLocation(program, 'u_time')
  const lens = gl.getUniformLocation(program, 'u_lens')
  const ripple = gl.getUniformLocation(program, 'u_ripple')

  return {
    resize(cssWidth: number, cssHeight: number) {
      const { width, height } = getNebulaResolution(cssWidth, cssHeight)
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      gl.viewport(0, 0, width, height)
      gl.uniform2f(size, width, height)
    },
    draw(seconds: number, x: number, y: number, router?: SkyLens) {
      if (gl.isContextLost()) return false
      gl.uniform1f(time, seconds)
      gl.uniform2f(pointer, x, y)
      gl.uniform4f(lens, router?.x ?? 0, router?.y ?? 0, router?.radius ?? 0, router?.hover ?? 0)
      gl.uniform1f(ripple, router?.ripple ?? 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return true
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}

// Adapted from SAMRUK's zec-mascot-demo.html. This is the companion mesh
// emitted alongside zec-mascot.glb by the approved mascot generator.
import model from './model-data.json'
import { LOOKS, type MascotState } from './states'

const vertex = `
  attribute vec3 position, normal;
  uniform mat3 rotation;
  uniform vec3 offset, scale;
  uniform float lift;
  varying vec3 surface;
  void main() {
    vec3 p = rotation * (position * scale + offset);
    p.y += lift;
    surface = normalize(rotation * normal);
    gl_Position = vec4(p.xy * .50 / (1.0 - p.z * .065), -p.z * .17, 1.0);
  }
`
const fragment = `
  precision mediump float;
  uniform vec3 color;
  varying vec3 surface;
  void main() {
    vec3 n = normalize(surface);
    vec3 light = normalize(vec3(-.45,.8,1.25));
    float diffuse = max(dot(n,light),0.);
    float back = max(dot(n,normalize(vec3(.9,.3,-.4))),0.);
    float hemi = .41 + .19 * max(n.y,0.);
    vec3 c = color * (hemi + .56 * diffuse + .19 * back);
    float specular = pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.),18.);
    gl_FragColor = vec4(c + vec3(.08,.07,.05) * specular, 1.);
  }
`

// Column-major ZYX rotation, matching the standalone viewer.
function rotate(x: number, y: number, z: number) {
  const sx = Math.sin(x), sy = Math.sin(y), sz = Math.sin(z)
  const cx = Math.cos(x), cy = Math.cos(y), cz = Math.cos(z)
  return [
    cy * cz, cy * sz, -sy,
    cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx,
    cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx,
  ]
}

function expression(state: MascotState) {
  switch (state) {
    case 'error': case 'critical': case 'proof_rejected': return 'worry'
    case 'greeting': case 'success': case 'proof_confirmed': case 'proof_created': case 'proof_local': return 'happy'
    case 'upload': case 'attachment': case 'idle': return 'normal'
    default: return 'focus'
  }
}

export function createRenderer(gl: WebGLRenderingContext) {
  const program = gl.createProgram()
  if (!program) throw Error('WebGL program unavailable')
  const buffers: WebGLBuffer[] = []
  function dispose() {
    for (const buffer of buffers) gl.deleteBuffer(buffer)
    gl.useProgram(null)
    gl.deleteProgram(program)
  }
  function upload(rows: number[]) {
    const buffer = gl.createBuffer()
    if (!buffer) throw Error('WebGL memory unavailable')
    buffers.push(buffer)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.STATIC_DRAW)
  }

  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)
      if (!shader) throw Error('Cannot create shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('WebGL program unavailable')
    gl.useProgram(program)
    gl.enable(gl.DEPTH_TEST)
    for (const [name, rows] of [['position', model.flatMap(m => m.vertices)], ['normal', model.flatMap(m => m.normals)]] as const) {
      const location = gl.getAttribLocation(program, name)
      upload(rows)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0)
    }
    if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL initialization failed')
  } catch (error) {
    dispose()
    throw error
  }
  const rotation = gl.getUniformLocation(program, 'rotation')
  const offset = gl.getUniformLocation(program, 'offset')
  const scale = gl.getUniformLocation(program, 'scale')
  const color = gl.getUniformLocation(program, 'color')
  const lift = gl.getUniformLocation(program, 'lift')
  let first = 0
  const meshes = model.map(({ name, group, color, pivot, vertices }) => {
    const count = vertices.length / 3
    const mesh = { name, group, color, pivot, first, count }
    first += count
    return mesh
  })

  function draw(state: MascotState, time: number, age: number, x: number, y: number) {
    const face = expression(state)
    const led = parseInt(LOOKS[state].led.slice(1), 16)
    const tint = [led >> 16, (led >> 8) & 255, led & 255]
    let bounce = .06 * Math.sin(time * 2)
    let roll = -.105 + .025 * Math.sin(time * 1.6)
    if (face === 'happy') {
      bounce += .12 * Math.max(0, Math.sin(age * 5)) * Math.exp(-age * .7)
      roll += .10 * Math.sin(age * 7) * Math.exp(-age)
    } else if (face === 'worry') roll += .10 * Math.sin(age * 20) * Math.exp(-age * .8)
    else if (face === 'focus') roll += .065 * Math.sin(time * 3)
    if (state === 'compare') x = Math.sin(time * 2.6)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniformMatrix3fv(rotation, false, rotate(.05 + y * .07, -.23 + x * .12, roll))
    gl.uniform1f(lift, bounce)

    const blink = Math.pow(Math.max(0, Math.sin(time * 1.1)), 65)
    const opening = Math.max(.075, 1 - blink * .95) * (face === 'focus' ? .57 : face === 'happy' ? .87 : 1)
    for (const mesh of meshes) {
      const { group } = mesh
      let [px, py, pz] = mesh.pivot
      let height = 1
      let rgb = mesh.color
      if (group === 'eye' || group === 'pupil' || group === 'glint') {
        height = opening
        py = .21 + (py - .21) * opening
        if (group !== 'eye') {
          if (blink > .7) continue
          px += x * .032
          py -= y * .032 * opening
        }
      } else if (group === 'mouth') {
        // Leave the upper edge open for a pixel smile. A focused expression
        // uses the horizontal bar alone, a concerned one inverts the smile.
        if ((mesh.name === 'Mouth upper') !== (face === 'focus')) continue
        if (face === 'worry') py = -.255 - (py + .255)
        if (face === 'focus') {
          height = .65
          py = -.255
        }
      }
      if ((group === 'eye' || group === 'mouth') && state !== 'idle' && state !== 'greeting')
        rgb = rgb.map((v, i) => v * .35 + tint[i] * .65 / 255)
      gl.uniform3f(offset, px, py, pz)
      gl.uniform3f(scale, 1, height, 1)
      gl.uniform3fv(color, rgb)
      gl.drawArrays(gl.TRIANGLES, mesh.first, mesh.count)
    }
  }
  return { draw, dispose }
}

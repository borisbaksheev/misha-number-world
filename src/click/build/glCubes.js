// @ts-check
/**
 * Small instanced WebGL2 renderer for toy cubes: three meshes (soft cube, big
 * block, ball), one draw call each, plus drawn faces and soft ground shadows.
 * No libraries. All buffers are allocated once.
 */

export const FLOATS = 13; // position 3, size 3, colour 3, glow, rotation, grid, stripe
export const MAX_CUBES = 3100;
export const MAX_BALLS = 220;

const LIGHT = `
const vec3 KEY = normalize(vec3(-0.45, 0.85, 0.62));
vec3 shade(vec3 base, vec3 n, vec3 view, float ao, float gloss) {
  float key = max(dot(n, KEY) * 0.72 + 0.28, 0.0);
  float sky = n.y * 0.5 + 0.5;
  vec3 light = vec3(1.0, 0.965, 0.9) * key * 0.86 + mix(vec3(0.42, 0.34, 0.42), vec3(0.5, 0.58, 0.7), sky) * 0.66;
  vec3 lin = base * base;
  vec3 c = lin * light * mix(vec3(0.55, 0.42, 0.5), vec3(1.0), ao);
  float spec = pow(max(dot(n, normalize(KEY + view)), 0.0), 46.0) * 0.34 * gloss;
  float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.16;
  c += (spec + rim * sky) * ao;
  return sqrt(clamp(c, 0.0, 1.0));
}`;

const CUBE_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 iPos;
layout(location=3) in vec3 iSize;
layout(location=4) in vec3 iColor;
layout(location=5) in vec4 iMisc;
uniform mat4 uViewProj;
out vec3 vLocal; out vec3 vNormal; out vec3 vWorld; out vec3 vColor; out vec3 vMisc;
void main() {
  vec3 p = aPos * iSize;
  vec3 n = normalize(aNormal / iSize);
  float a = iMisc.y;
  if (a != 0.0) {
    float c = cos(a), s = sin(a);
    mat3 r = mat3(c, s, 0.0, -s * c, c * c, s, s * s, -s * c, c);
    p = r * p; n = r * n;
  }
  vec3 w = p + iPos;
  vLocal = aPos; vNormal = n; vWorld = w; vColor = iColor; vMisc = vec3(iMisc.x, iMisc.z, iMisc.w);
  gl_Position = uViewProj * vec4(w, 1.0);
}`;

const CUBE_FS = `#version 300 es
precision highp float;
in vec3 vLocal; in vec3 vNormal; in vec3 vWorld; in vec3 vColor; in vec3 vMisc;
uniform vec3 uEye;
uniform vec3 uPalette[10];
uniform float uBall;
out vec4 outColor;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  vec3 base = vColor;
  float ao = 1.0;
  if (uBall < 0.5) {
    vec3 a = abs(vLocal);
    vec2 uv = a.x > a.y && a.x > a.z ? vLocal.yz : (a.y > a.z ? vLocal.xz : vLocal.xy);
    float edge = 0.5 - max(abs(uv.x), abs(uv.y));
    if (vMisc.y > 0.5) {
      // A big cube: ten by ten small cubes on every side.
      vec3 cell = (vLocal + 0.5) * 10.0;
      vec2 g = (uv + 0.5) * 10.0;
      float w = max(fwidth(g.x), fwidth(g.y));
      vec2 f = abs(fract(g) - 0.5);
      float line = smoothstep(0.38, 0.5, max(f.x, f.y)) * (1.0 - smoothstep(0.3, 0.9, w));
      int layer = int(clamp(floor(cell.y), 0.0, 9.0));
      base = mix(base, uPalette[layer], vMisc.z);
      ao = 1.0 - 0.5 * line;
      ao *= mix(mix(0.5, 0.86, vMisc.z), 1.0, smoothstep(0.0, mix(0.08, 0.03, vMisc.z), edge));
    } else {
      // Soft seam at the edges and a gently raised panel in the middle.
      ao = mix(0.62, 1.0, smoothstep(0.0, 0.13, edge));
      vec2 q = abs(uv) - 0.2;
      float panel = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.1;
      base *= 1.0 + 0.055 * (1.0 - smoothstep(-0.015, 0.015, panel));
      base *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 0.03, abs(panel - 0.01)));
    }
  }
  ao *= mix(0.74, 1.0, smoothstep(-0.2, 1.6, vWorld.y));
  vec3 c = shade(base, n, normalize(uEye - vWorld), ao, 1.0);
  outColor = vec4(mix(c, vec3(1.0), vMisc.x), 1.0);
}`;

const FACE_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
uniform mat4 uViewProj;
uniform vec3 uCenter;
uniform float uSize;
out vec2 vUv;
void main() {
  vUv = aCorner;
  gl_Position = uViewProj * vec4(uCenter + vec3(aCorner * uSize, 0.0), 1.0);
}`;

// Our own friend: big round eyes set wide apart, honey-brown irises, a small
// tilted smile and round cheeks. uv is −1…1 across the face.
const FACE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uBlink; uniform float uJoy; uniform float uOh; uniform vec2 uLook;
out vec4 outColor;
vec4 over(vec4 top, vec4 under) { return top + under * (1.0 - top.a); }
vec4 fill(vec3 c, float d, float a) {
  float w = fwidth(d) * 0.9 + 0.0005;
  float k = (1.0 - smoothstep(-w, w, d)) * a;
  return vec4(c * k, k);
}
vec4 eye(vec2 p, float side) {
  vec2 c = vec2(0.36 * side, 0.16);
  vec2 q = p - c;
  q.y /= max(1.0 - uBlink, 0.09); // a blink squashes the whole eye shut
  float white = length(q / vec2(1.0, 1.12)) - 0.27;
  vec2 iris = q - uLook * 0.09;
  vec4 col = fill(vec3(0.13, 0.1, 0.2), length(q / vec2(1.0, 1.12)) - 0.292, 0.32);
  vec3 ball = mix(vec3(0.84, 0.87, 0.95), vec3(1.0), smoothstep(-0.3, 0.12, q.y - q.x * 0.3 + 0.05));
  col = over(fill(ball, white, 1.0), col);
  vec4 inner = fill(vec3(0.42, 0.24, 0.12), length(iris) - 0.17, 1.0);
  inner = over(fill(vec3(0.72, 0.43, 0.18), length(iris - vec2(0.0, -0.03)) - 0.125, 0.85), inner);
  inner = over(fill(vec3(0.07, 0.05, 0.12), length(iris) - 0.1, 1.0), inner);
  inner = over(fill(vec3(1.0), length(iris - vec2(-0.055, 0.075)) - 0.05, 1.0), inner);
  inner = over(fill(vec3(1.0), length(iris - vec2(0.06, -0.06)) - 0.022, 0.8), inner);
  col = over(inner * (1.0 - smoothstep(-0.01, 0.005, white)), col);
  col.rgb = mix(col.rgb, vec3(0.16, 0.11, 0.22) * col.a, smoothstep(0.6, 0.95, uBlink));
  return col;
}
void main() {
  vec2 p = vUv;
  vec4 col = vec4(0.0);
  col = over(fill(vec3(1.0, 0.36, 0.46), length((p - vec2(-0.66, -0.2)) / vec2(1.0, 0.72)) - 0.12, 0.4), col);
  col = over(fill(vec3(1.0, 0.36, 0.46), length((p - vec2(0.66, -0.2)) / vec2(1.0, 0.72)) - 0.12, 0.4), col);
  col = over(eye(p, -1.0), col);
  col = over(eye(p, 1.0), col);
  vec2 m = p - vec2(0.0, -0.33);
  float bend = m.y - 1.25 * m.x * m.x * (0.8 + 0.4 * uJoy) + 0.06;
  float line = max(abs(bend) - 0.03, abs(m.x) - 0.23);
  float open = max(max(m.y - 0.035, -(m.y + 0.2 * uJoy - 2.6 * m.x * m.x)), abs(m.x) - 0.27);
  float oh = length(m / vec2(0.85, 1.0)) - 0.085;
  vec4 smile = fill(vec3(0.2, 0.1, 0.2), line, 1.0 - uJoy);
  vec4 laugh = fill(vec3(0.42, 0.1, 0.2), open, uJoy);
  laugh = over(fill(vec3(1.0, 0.5, 0.55), max(open, length(m - vec2(0.0, -0.2)) - 0.1), uJoy), laugh);
  vec4 mouth = over(laugh, smile) * (1.0 - uOh);
  mouth = over(fill(vec3(0.35, 0.1, 0.2), oh, uOh), mouth);
  outColor = over(mouth, col);
}`;

const GROUND_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
uniform mat4 uViewProj;
uniform vec3 uPad; // centre x, centre z, radius
out vec2 vXZ;
void main() {
  vXZ = uPad.xy + aCorner * uPad.z * 1.8;
  gl_Position = uViewProj * vec4(vXZ.x, 0.0, vXZ.y, 1.0);
}`;

const GROUND_FS = `#version 300 es
precision highp float;
in vec2 vXZ;
uniform vec3 uPad;
uniform vec4 uBox[4];    // centre x, z, half width, half depth
uniform vec2 uBoxInfo[4]; // height, strength
out vec4 outColor;
float box(vec2 p, vec4 b, float r) {
  vec2 q = abs(p - b.xy) - b.zw + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  float r = length(vXZ - uPad.xy) / uPad.z;
  float w = fwidth(r);
  float disc = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
  float ring = 1.0 - smoothstep(0.0, 0.012 + w, abs(r - 0.965));
  float shadow = 0.0;
  for (int i = 0; i < 4; i++) {
    float s = uBoxInfo[i].y;
    if (s <= 0.0) continue;
    float h = uBoxInfo[i].x;
    float contact = exp(-max(box(vXZ, uBox[i], 0.3), 0.0) * 2.6 / (0.5 + 0.12 * h)) * 0.42;
    vec4 far = uBox[i];
    far.xy += vec2(0.16, -0.12) * h;
    far.zw += 0.1 * h;
    float soft = 0.35 + h * 0.34;
    float wide = (1.0 - smoothstep(-soft, soft, box(vXZ, far, 0.4))) * 0.26;
    shadow = max(shadow, (contact + wide * (1.0 - contact)) * s);
  }
  vec4 pad = vec4(mix(vec3(1.0, 0.985, 0.95), vec3(1.0), ring), 1.0) * disc * (0.55 + 0.3 * ring);
  float a = shadow * (disc * 0.45 + 0.55) * (1.0 - smoothstep(1.2, 1.75, r));
  outColor = vec4(pad.rgb * (1.0 - a) + vec3(0.2, 0.16, 0.36) * a, pad.a + a * (1.0 - pad.a));
}`;

/** Cube with rounded edges: a flat middle and a bevel strip per side. @param {number} bevel */
function roundedCube(bevel) {
  const stops = [-0.5, -0.5 + bevel * 0.35, -0.5 + bevel, 0.5 - bevel, 0.5 - bevel * 0.35, 0.5];
  const inner = 0.5 - bevel;
  /** @type {number[]} */ const v = [];
  /** @type {number[]} */ const idx = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [1, -1]) {
      const first = v.length / 6;
      for (const b of stops) {
        for (const a of stops) {
          const p = [0, 0, 0];
          p[axis] = 0.5 * sign;
          p[(axis + 1) % 3] = a;
          p[(axis + 2) % 3] = b;
          const core = p.map((x) => Math.max(-inner, Math.min(inner, x)));
          const n = p.map((x, i) => x - core[i]);
          const len = Math.hypot(...n) || 1;
          v.push(...core.map((x, i) => x + (n[i] / len) * bevel), ...n.map((x) => x / len));
        }
      }
      const s = stops.length;
      for (let j = 0; j < s - 1; j++) {
        for (let i = 0; i < s - 1; i++) {
          const o = first + j * s + i;
          if (sign > 0) idx.push(o, o + 1, o + s + 1, o, o + s + 1, o + s);
          else idx.push(o, o + s + 1, o + 1, o, o + s, o + s + 1);
        }
      }
    }
  }
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

function ball() {
  const rows = 12;
  const cols = 18;
  /** @type {number[]} */ const v = [];
  /** @type {number[]} */ const idx = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const t = (j / rows) * Math.PI;
      const f = (i / cols) * Math.PI * 2;
      const n = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)];
      v.push(n[0] / 2, n[1] / 2, n[2] / 2, ...n);
      if (j < rows && i < cols) {
        const o = j * (cols + 1) + i;
        idx.push(o, o + 1, o + cols + 2, o, o + cols + 2, o + cols + 1);
      }
    }
  }
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

/**
 * @typedef {{ x: number, y: number, z: number, size: number, blink: number, joy: number, oh: number, lookX: number, lookY: number }} Face
 * @typedef {{
 *   viewProj: Float32Array, eye: number[],
 *   cubes: Float32Array, cubeCount: number,
 *   bigs: Float32Array, bigCount: number,
 *   balls: Float32Array, ballCount: number,
 *   faces: Face[], faceCount: number,
 *   pad: number[], boxes: Float32Array, boxInfo: Float32Array,
 * }} Frame
 */

/** @param {HTMLCanvasElement} canvas @param {number[][]} palette @returns {{ draw: (f: Frame) => void } | null} */
export function createRenderer(canvas, palette) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'default' });
  if (!context) return null;
  const gl = context;

  /** @param {string} vs @param {string} fs */
  function program(vs, fs) {
    const p = /** @type {WebGLProgram} */ (gl.createProgram());
    for (const [type, source] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]])) {
      const s = /** @type {WebGLShader} */ (gl.createShader(type));
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'link');
    /** @type {Record<string, WebGLUniformLocation | null>} */
    const u = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < count; i++) {
      const name = /** @type {WebGLActiveInfo} */ (gl.getActiveUniform(p, i)).name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  /** @param {{ vertices: Float32Array, indices: Uint16Array }} mesh @param {number} capacity */
  function instanced(mesh, capacity) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    const instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, capacity * FLOATS * 4, gl.DYNAMIC_DRAW);
    [[2, 3, 0], [3, 3, 12], [4, 3, 24], [5, 4, 36]].forEach(([loc, n, offset]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, FLOATS * 4, offset);
      gl.vertexAttribDivisor(loc, 1);
    });
    gl.bindVertexArray(null);
    const indexCount = mesh.indices.length;
    return (/** @type {Float32Array} */ data, /** @type {number} */ count) => {
      if (!count) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * FLOATS);
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0, count);
    };
  }

  /** @type {any} */ let kit = null;

  function setup() {
    const quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    kit = {
      cube: program(CUBE_VS, CUBE_FS),
      face: program(FACE_VS, FACE_FS),
      ground: program(GROUND_VS, GROUND_FS),
      quad,
      cubes: instanced(roundedCube(0.13), MAX_CUBES),
      bigs: instanced(roundedCube(0.018), 1010),
      balls: instanced(ball(), MAX_BALLS),
    };
    gl.useProgram(kit.cube.p);
    gl.uniform3fv(kit.cube.u.uPalette, new Float32Array(palette.reduce((all, c) => all.concat(c), /** @type {number[]} */ ([]))));
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // allows the browser to restore it
    kit = null;
  });
  canvas.addEventListener('webglcontextrestored', setup);
  try {
    setup();
  } catch (error) {
    console.warn('Number Builders: WebGL is not usable here', error);
    return null;
  }

  /** @param {Frame} f */
  function draw(f) {
    if (!kit || gl.isContextLost()) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(kit.ground.p);
    gl.uniformMatrix4fv(kit.ground.u.uViewProj, false, f.viewProj);
    gl.uniform3fv(kit.ground.u.uPad, f.pad);
    gl.uniform4fv(kit.ground.u.uBox, f.boxes);
    gl.uniform2fv(kit.ground.u.uBoxInfo, f.boxInfo);
    gl.bindVertexArray(kit.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    gl.useProgram(kit.cube.p);
    gl.uniformMatrix4fv(kit.cube.u.uViewProj, false, f.viewProj);
    gl.uniform3fv(kit.cube.u.uEye, f.eye);
    gl.uniform1f(kit.cube.u.uBall, 0);
    kit.cubes(f.cubes, f.cubeCount);
    kit.bigs(f.bigs, f.bigCount);
    gl.uniform1f(kit.cube.u.uBall, 1);
    kit.balls(f.balls, f.ballCount);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(kit.face.p);
    gl.uniformMatrix4fv(kit.face.u.uViewProj, false, f.viewProj);
    gl.bindVertexArray(kit.quad);
    for (let i = 0; i < f.faceCount; i++) {
      const a = f.faces[i];
      gl.uniform3f(kit.face.u.uCenter, a.x, a.y, a.z);
      gl.uniform1f(kit.face.u.uSize, a.size);
      gl.uniform1f(kit.face.u.uBlink, a.blink);
      gl.uniform1f(kit.face.u.uJoy, a.joy);
      gl.uniform1f(kit.face.u.uOh, a.oh);
      gl.uniform2f(kit.face.u.uLook, a.lookX, a.lookY);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  return { draw };
}

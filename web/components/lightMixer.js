// Mixes photographs of one scene, each lit by a single group of lights.
// Light adds up, so weighting and summing the pictures gives exactly what the room
// would look like with those lights at those levels. The page only sets the levels.

const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n  ');

const VERT = `#version 300 es
in vec2 p; out vec2 uv; uniform vec4 view;
void main(){ uv = (p * vec2(.5,-.5) + .5) * view.xy + view.zw; gl_Position = vec4(p,0.,1.); }`;
const frag = (n) => `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
${each(n, (i) => `uniform sampler2D t${i};`)}
uniform vec3 w[${n}]; uniform float seed, front;
void main(){
  vec3 c = vec3(0.), t;
  // the serial curtain (the last three pictures) is lit from the top down to front, brightest where the light has just arrived
  float d = (uv.y - front) / .05, run = (1. - smoothstep(-1., 1., d)) * (1. + 1.3 * exp(-(d + 1.2) * (d + 1.2)));
  ${each(n, (i) => `t = texture(t${i}, uv).rgb; c += t * t * 4. * w[${i}]${i >= n - 3 ? ' * run' : ''};`)}
  c *= .85; c = clamp(c * (2.51*c+.03) / (c*(2.43*c+.59)+.14), 0., 1.);
  c = mix(12.92*c, 1.055*pow(max(c,1e-6), vec3(1./2.4)) - .055, step(.0031308, c));
  o = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.99,78.23)) + seed) * 43758.5) - .5) / 160., 1.);
}`;

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => i.decode().then(() => ok(i), () => ok(i)); i.onerror = no; i.src = src; });

export async function createMixer(canvas, prefix, layers, unwanted = () => false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL is not available');
  const images = await Promise.all(layers.map((l) => load(`/renders/${prefix}-${l}.webp`)));
  if (unwanted()) return null; // a newer mixer owns the canvas now
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, frag(layers.length)));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  images.forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(gl.getUniformLocation(prog, `t${i}`), i);
  });
  const uW = gl.getUniformLocation(prog, 'w'), uV = gl.getUniformLocation(prog, 'view'), uS = gl.getUniformLocation(prog, 'seed'), uF = gl.getUniformLocation(prog, 'front');
  const ratio = images[0].width / images[0].height;
  const size = () => {
    // the pictures are soft, so more than about a million pixels only costs battery
    const d = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(1.1e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight)));
    const w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (canvas.width === w && canvas.height === h) return; // setting the size clears the picture
    canvas.width = w; canvas.height = h;
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  return {
    size,
    /** levels: an rgb triple for each layer. zoom 1 fills the frame. focus: which part stays in view when cropping, 0 to 1. front: how far down the curtain is lit. */
    draw(levels, zoom, focus, seed, front) {
      gl.useProgram(prog);
      const r = canvas.width / canvas.height;
      const vw = Math.min(1, r / ratio) / zoom, vh = Math.min(1, ratio / r) / zoom;
      gl.uniform4f(uV, vw, vh, (1 - vw) * focus[0], (1 - vh) * focus[1]);
      gl.uniform3fv(uW, levels); gl.uniform1f(uS, seed); gl.uniform1f(uF, front);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}

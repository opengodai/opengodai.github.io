// Takes the person out of a picture and puts them into a room. The network runs in a worker of
// its own. What it finds is coarse, so the edge is worked out here on the graphics chip.
import { only } from './load.js'
const sides = (wide) => wide ? [1024, 640] : [640, 1024]

function openWorker() {
  const worker = new Worker('/artip/cutout-worker.js', { type: 'module' }), waiting = new Map()
  let count = 0
  const fail = (err) => {
    tool.over = err
    for (const [, no] of waiting.values()) no(err)
    waiting.clear()
  }
  worker.onmessage = ({ data: { id, share, result, error } }) => {
    if (share !== undefined) return tool.progress?.(share)
    const [ok, no] = waiting.get(id) || []
    waiting.delete(id)
    if (error) no?.(Error(error))
    else ok?.(result)
  }
  worker.onerror = () => fail(Error('换背景的组件没有载入，请检查网络后重试。'))
  const tool = {
    over: null, // why it cannot be used any more
    // The part of a picture that is seen in the film, given in its own pixels.
    // fresh begins a new film: nothing is carried over from the picture before.
    async find(picture, { x, y, width, height }, fresh = true) {
      const [resizeWidth, resizeHeight] = sides(width > height)
      const bitmap = await createImageBitmap(picture, x, y, width, height, { resizeWidth, resizeHeight, resizeQuality: 'medium' })
      return new Promise((ok, no) => {
        if (tool.over) return no(tool.over)
        waiting.set(++count, [ok, no])
        worker.postMessage({ id: count, bitmap, fresh }, [bitmap])
      })
    },
    close() {
      worker.terminate()
      fail(new DOMException('操作已取消', 'AbortError'))
    },
  }
  return tool
}

// Where the person is in a picture, as shares of its size: the top, the lower edge, the row from
// which on an arm or a shoulder is cut off by each side, and what lies between left and right.
function outline({ data, width, height }) {
  const rows = new Float32Array(height), columns = new Float32Array(width), cut = [1, 1]
  let all = 0
  for (let y = height - 1; y >= 0; y--) for (let x = 0; x < width; x++) {
    if (data[4 * (y * width + x) + 3] < 128) continue
    rows[y]++
    columns[x]++
    all++
    if (!x) cut[0] = y / height
    if (x === width - 1) cut[1] = y / height
  }
  if (all < .004 * width * height) return null
  // The place that a share of the person lies before, so that specks do not count.
  const before = (list, share) => {
    let sum = 0
    return list.findIndex((n) => (sum += n) >= share * all) / list.length
  }
  const top = before(rows, .0005), end = before(rows, .997) + 1 / height
  const usual = (from, to) => rows.slice(Math.floor(from * height), Math.ceil(to * height)).sort()[Math.floor((to - from) * height / 2)]
  const until = (least, to) => (rows.subarray(0, Math.ceil(to * height)).findLastIndex((n) => n >= least) + 1) / height
  // A table cuts a person off, often at an angle, and arms that lie on it or what stands on it
  // reach further down. Legs are narrow as well, but much longer.
  const body = usual((top + end) / 2, end), narrow = end - until(.6 * body, end)
  let base = rows[height - 1] > .5 * body ? 1 : narrow < .25 * (end - top) ? end - narrow : end
  if (base < 1) {
    const full = until(.95 * usual(base - .2 * (base - top), base), base)
    if (base - full < .12 * (base - top)) base = full
  }
  return { top, base, high: rows[0] > .02 * width, left: cut[0], right: cut[1], from: before(columns, .1), to: before(columns, .9) }
}
// How large the picture is shown and where its corner lies in the film: the person ends at the
// film's lower edge, and no edge of the picture that cuts the person off can be seen.
export function place(views, picture, film) {
  const seen = views.map(outline).filter(Boolean)
  if (!seen.length) return null
  const at = (name, share) => seen.map((x) => x[name]).sort((a, b) => a - b)[Math.floor(share * (seen.length - 1))]
  const { width: w, height: h } = picture, { width: W, height: H } = film
  const across = W / w, down = H / h, cover = Math.max(across, down), head = W > H ? .1 : .16
  // Now and then the network loses half of a person. Such a view says nothing about the edge.
  const lowest = Math.min(...seen.map((x) => x.base).filter((x) => x > .8 * at('base', .5))), top = at('top', .1), high = seen.some((x) => x.high)
  const tall = (base) => (1 - head) * H / ((base - top) * h), left = at('left', .25), right = at('right', .25)
  let base = lowest, scale = Math.min(tall(base), 1.4 * cover, .95 * W / ((at('to', .5) - at('from', .5)) * w))
  if (Math.max(left, right) < base && scale < across) {
    // Both sides cut the person off. The film ends above that, or is filled from side to side.
    const above = Math.min(left, right), larger = above > top ? tall(above) : Infinity
    // A selfie would fill a wide film with a face that loses its chin. It is shown as high as the
    // film, like through a door, and the room beside it is blurred.
    if (W > H && w < h && above - top < .45) {
      scale = down / (base > .985 ? 1 : Math.max(base, .74))
      return { scale, x: (W - w * scale) / 2, y: 0, door: true }
    }
    if (larger < across) [base, scale] = [above, larger]
    else scale = across
  }
  if (base > .985) {
    base = 1
    if (cover < 1.05 * Math.min(across, down) && scale < 1.25 * cover) return { scale: cover, x: (W - w * cover) / 2, y: H - h * cover }
  }
  if (high) scale = Math.max(scale, down / base)
  let x = W / 2 - (at('from', .5) + at('to', .5)) / 2 * w * scale, y = H - base * h * scale
  if (left < base) x = Math.min(x, 0)
  if (right < base) x = Math.max(x, W - w * scale)
  if (!high) y = Math.max(y, .05 * H - top * h * scale)
  return { scale, x, y }
}

const vertex = `#version 300 es
out vec2 at;
void main() { at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(at * 2. - 1., 0, 1); }`
// What was the person in the picture before still is, where the same thing is seen: the answers of
// the network are averaged over some pictures. counts holds how many good ones there were.
const steady = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D small, old, counts, steps;
uniform float trust, fresh;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 count;
void main() {
  vec4 step = texture(steps, at);
  vec2 one = 1. / vec2(textureSize(small, 0)), move = step.xy * one, from = at + move;
  vec4 now = texture(small, at);
  float a = texture(old, from).a, off = fresh, guess = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 p = at + vec2(x, y) * one;
    vec3 d = abs(texture(small, p).rgb - texture(old, p + move).rgb);
    off += max(d.r, max(d.g, d.b)) / 9.;
  }
  float same = from == clamp(from, 0., 1.) ? smoothstep(.12, .04, off) * step.w : 0.;
  // Where the network fails, what is around a place that was hidden before says more.
  for (int i = 0; i < 8; i++) guess += texture(old, at + 12. * one * vec2(cos(float(i) * .785), sin(float(i) * .785))).a / 8.;
  float answer = mix(guess, now.a, max(trust, fresh));
  float n = min(10., same * texture(counts, from).r + trust), part = trust / n;
  if (now.a > a) part = max(part, step.z);
  a = mix(a, answer, max(part, 1. - same));
  // Nothing stays half there.
  color = vec4(now.rgb, a + .15 * same * (smoothstep(.1, .9, a) - a));
  count = vec4(n);
}`
// The colours that surely belong to the person and to the old room, spread to their surroundings.
const spread = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D person, room;
uniform vec2 step;
uniform bool first;
layout(location = 0) out vec4 inside;
layout(location = 1) out vec4 outside;
void main() {
  inside = outside = vec4(0);
  for (int i = -14; i <= 14; i++) {
    vec2 p = at + float(i) * step;
    float w = exp(-float(i * i) / 60.);
    if (first) {
      vec4 c = texture(person, p);
      inside += w * vec4(c.rgb, 1) * (smoothstep(.8, 1., c.a) + .0005 * c.a);
      outside += w * vec4(c.rgb, 1) * (smoothstep(.2, 0., c.a) + .0005 * (1. - c.a));
    } else {
      inside += w * texture(person, p);
      outside += w * texture(room, p);
    }
  }
}`
const compose = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D picture, small, inside, outside, room;
uniform vec4 crop, part;
uniform float door;
out vec4 color;
vec3 blurred(vec2 p) {
  vec3 sum = vec3(0);
  for (int i = 0; i < 32; i++) {
    float r = sqrt((float(i) + .5) / 32.), t = float(i) * 2.39996;
    sum += textureLod(room, p + r * vec2(.022 * cos(t), .039 * sin(t)), 3.5).rgb;
  }
  return sum / 32.;
}
void main() {
  vec2 p = vec2(at.x, 1. - at.y);
  vec3 behind = texture(room, p).rgb;
  vec2 q = (p - part.xy) / part.zw;
  if (any(lessThan(q, vec2(0))) || any(greaterThan(q, vec2(1)))) {
    float far = max(part.x - p.x, p.x - part.x - part.z);
    color = vec4(door > 0. ? blurred(p) * (.72 - .3 * exp(-90. * far)) : behind, 1);
    return;
  }
  vec3 c = texture(picture, crop.xy + q * crop.zw).rgb;
  vec4 f4 = texture(inside, q), b4 = texture(outside, q);
  vec3 f = f4.a > 0. ? f4.rgb / f4.a : c, b = b4.a > 0. ? b4.rgb / b4.a : c;
  float a = texture(small, q).a;
  float edge = smoothstep(.0, .12, a) * smoothstep(1., .88, a);
  vec3 d = f - b;
  float k = clamp(dot(c - b, d) / max(dot(d, d), 1e-4), 0., 1.);
  float sure = smoothstep(.015, .08, dot(d, d));
  float fine = clamp(k, a - .4, a + .4);
  float s = smoothstep(.12, .88, mix(a, fine, sure * edge));
  // The rim still holds some light of the old room. The person's own colour takes its place.
  vec3 own = mix(f, c + sure * edge * (1. - fine) * (f - b), smoothstep(.55, .98, s));
  color = vec4(mix(behind, own, s), 1);
}`

// The picture is put together on a canvas of the film's size.
function openStage(width, height, room) {
  const canvas = new OffscreenCanvas(width, height), gl = canvas.getContext('webgl2', { alpha: false, antialias: false })
  if (!gl?.getExtension('EXT_color_buffer_float') && !gl?.getExtension('EXT_color_buffer_half_float'))
    throw Error('这个浏览器不能换背景，请换用新版 Chrome、Edge 或 Safari。')
  const program = (source) => {
    const p = gl.createProgram()
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, text)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    return (name) => name ? gl.getUniformLocation(p, name) : gl.useProgram(p)
  }
  const texture = (unit, smooth = gl.LINEAR) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  const steadying = program(steady), spreading = program(spread), composing = program(compose)
  texture(0); texture(1)
  texture(2, gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, room)
  gl.generateMipmap(gl.TEXTURE_2D)
  let turn = [], size = '', now = 7
  const target = (w, h, ...units) => {
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    units.forEach((unit, i) => {
      const t = texture(unit)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
    })
    gl.drawBuffers(units.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    return frame
  }
  const targets = (w, h) => {
    turn = Object.fromEntries([3, 5, 7, 9].map((unit) => [unit, target(w, h, unit, unit + 1)]))
    texture(11)
    size = w + ' ' + h
  }
  const pass = (shader, frame, values) => {
    shader()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    for (const [name, value] of Object.entries(values)) {
      const where = shader(name)
      if (Array.isArray(value)) gl['uniform' + value.length + 'fv'](where, value)
      else gl.uniform1i(where, value)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return {
    canvas,
    // crop is the part of the picture that found belongs to, spot is where it goes in the film. Both in pixels.
    draw(picture, found, crop, spot) {
      if (gl.isContextLost()) throw Error('画面处理中断了，请保持页面在前台后重试。')
      const { data, width: w, height: h, steps, columns, rows, trust, fresh } = found
      if (size !== w + ' ' + h) targets(w, h)
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture)
      gl.activeTexture(gl.TEXTURE1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer))
      gl.activeTexture(gl.TEXTURE11)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, columns, rows, 0, gl.RGBA, gl.FLOAT, steps)
      const old = now
      now = 16 - now
      gl.viewport(0, 0, w, h)
      pass(steadying, turn[now], { small: 1, old, counts: old + 1, steps: 11, trust: [trust], fresh: [+fresh] })
      pass(spreading, turn[3], { person: now, room: now, first: 1, step: [1 / w, 0] })
      pass(spreading, turn[5], { person: 3, room: 4, first: 0, step: [0, 1 / h] })
      gl.viewport(0, 0, width, height)
      pass(composing, null, { picture: 0, small: now, room: 2, inside: 5, outside: 6,
        crop: [crop.x / picture.width, crop.y / picture.height, crop.width / picture.width, crop.height / picture.height],
        part: [spot.x / width, spot.y / height, spot.width / width, spot.height / height], door: [+!!spot.door] })
      return canvas
    },
    close() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}

// The room fills the film.
export function cover(picture, width, height) {
  const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d')
  const scale = Math.max(width / picture.width, height / picture.height), w = picture.width * scale, h = picture.height * scale
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h)
  return canvas
}
// The network stays ready for a while, because one look at a room is mostly followed by another.
// It works for one film at a time: whoever begins ends what is still being made for another one.
let tool, idle, last, user
function rest() {
  tool?.close()
  tool = user = null
}
// For one film: start() learns from some of its pictures where the person is, compose() puts one
// after the other into the room. The same film, told by its name, needs to be looked at only once.
export function openScene(room, name, signal, progress) {
  const { width, height } = room, stage = openStage(width, height, room)
  only(rest)
  clearTimeout(idle)
  if (user || !tool || tool.over) {
    rest()
    tool = openWorker()
  }
  const mine = user = tool
  mine.progress = progress
  let film, spot = last?.name === name ? last.spot : null, fresh = true
  const end = () => { if (tool === mine) rest() }
  signal.addEventListener('abort', end)
  // alone is for single pictures, which have nothing to do with the one before.
  const compose = async (picture, alone = false) => {
    const { x, y, scale } = spot, share = picture.width / film.width // pictures to learn from are smaller
    const left = Math.max(0, Math.floor(-x / scale)), top = Math.max(0, Math.floor(-y / scale))
    const wide = Math.min(film.width, Math.ceil((width - x) / scale)) - left, high = Math.min(film.height, Math.ceil((height - y) / scale)) - top
    const crop = { x: left * share, y: top * share, width: wide * share, height: high * share }
    const found = await mine.find(picture, crop, fresh || alone)
    fresh = false
    return stage.draw(picture, found, crop, { x: x + left * scale, y: y + top * scale, width: wide * scale, height: high * scale, door: spot.door })
  }
  return {
    compose,
    // size is that of the film's pictures, looks are some from all over it, first are its first ones backwards.
    async start(size, looks, first = () => []) {
      film = size
      if (!spot) {
        const views = []
        for await (const look of looks()) if (look) views.push(await mine.find(look.canvas, { x: 0, y: 0, width: look.canvas.width, height: look.canvas.height }))
        spot = place(views, size, room)
        if (!spot) throw Error('画面里没有认出人物，不能换背景。请换一段人物清楚的画面，或选择原背景。')
        last = { name, spot }
      }
      for await (const look of await first()) if (look) await compose(look.canvas)
    },
    close() {
      signal.removeEventListener('abort', end)
      stage.close()
      if (user !== mine) return
      user = null
      idle = setTimeout(rest, 30000)
    },
  }
}

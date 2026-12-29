// Tells the person from the rest of a picture. It runs beside the page, on the graphics chip
// where the browser allows that. The network sees each picture alone and loses parts of the
// person now and then, so its answers are followed through the film.
import { parts, runtime, told } from './load.js'
// The same weights read wide pictures as well. These few numbers of the file say which side is the long one.
const wide = { 558: [160, 66], 1803: [32], 2326: [0, 67], 3605: [128], 125419: [160, 0, 0, 0, 0, 0, 0, 0, 0, 1], 126558: [64, 1, 0, 0, 0, 0, 0, 0, 0, 2],
  12959953: [192, 2, 10, 3, 8, 128, 4], 12959988: [192, 2, 10, 3, 8, 128, 4] }
const square = 16, margin = 40, reach = 28, memory = 10
let ready, session, across, before, palette, graphics = true
async function load() {
  const gpu = graphics && await navigator.gpu?.requestAdapter().catch(() => null)
  const [model, binary] = await parts(['person', gpu ? 'graphics' : 'plain'], (share) => postMessage({ share }))
  return { ort: await runtime(gpu ? 'ort.webgpu.min.mjs' : 'ort.wasm.min.mjs', binary), model, kind: gpu ? 'webgpu' : 'wasm' }
}
async function open(isWide) {
  const { ort, model, kind } = await (ready ??= load().catch((err) => {
    ready = null // the next attempt loads again
    throw err
  }))
  if (session && across === isWide) return ort
  await session?.release()
  session = null
  const file = isWide ? model.slice() : model
  if (isWide) for (const [at, bytes] of Object.entries(wide)) file.set(bytes, +at)
  try {
    session = await ort.InferenceSession.create(file, { executionProviders: [kind], logSeverityLevel: 3 })
    if (kind === 'webgpu') await session.run({ rgb: new ort.Tensor('float32', new Float32Array(3 * 320 * 512), isWide ? [1, 3, 320, 512] : [1, 3, 512, 320]) })
  } catch (err) {
    if (kind !== 'webgpu') throw err
    // Some devices offer their graphics chip and then fail. Without it the work takes longer.
    console.warn(err)
    ready = session = null
    graphics = false
    return open(isWide)
  }
  across = isWide
  return ort
}

// How much a square of one grey picture differs from a place in another, both given by where they begin.
function differs(now, then, a, b, line) {
  let sum = 0
  for (let row = 0; row < square; row += 2, a += 2 * line, b += 2 * line)
    for (let i = 0; i < square; i += 2) sum += Math.abs(now[a + i] - then[b + i])
  return sum / (square * square / 4)
}
// Where the content of each square was in the picture before. The movement of the squares around
// it and of the picture before are tried first, then what lies near the best of them.
function follow(now, then, width, height, old) {
  const columns = width / square, rows = height / square, line = width + 2 * margin
  const moves = new Float32Array(2 * columns * rows), rest = new Float32Array(columns * rows)
  const known = (list, i) => list && i >= 0 ? [Math.round(list[2 * i]), Math.round(list[2 * i + 1])] : [0, 0]
  // Between whole pixels: the lowest point of the curve through three of them.
  const curve = (a, b, c) => a + c > 2 * b ? Math.max(-.5, Math.min(.5, (a - c) / (2 * (a + c - 2 * b)))) : 0
  for (let i = 0; i < rest.length; i++) {
    const column = i % columns, at = ((i - column) / columns * square + margin) * line + column * square + margin
    const above = known(moves, i - columns), beside = known(moves, column ? i - 1 : -1)
    let best = Infinity, x = 0, y = 0
    const attempt = (dx, dy) => {
      if (Math.max(Math.abs(dx), Math.abs(dy)) > reach) return
      const cost = differs(now, then, at, at + dy * line + dx, line) + .2 * (Math.abs(dx - above[0]) + Math.abs(dy - above[1]))
      if (cost < best) [best, x, y] = [cost, dx, dy]
    }
    for (const [dx, dy] of [[0, 0], above, beside, known(old, i)]) attempt(dx, dy)
    for (let step = best < 2.5 ? 1 : 4; step; step >>= 1) {
      const [cx, cy] = [x, y]
      for (let k = 0; k < 9; k++) if (k !== 4) attempt(cx + step * (k % 3 - 1), cy + step * (Math.floor(k / 3) - 1))
    }
    const cost = (dx, dy) => differs(now, then, at, at + (y + dy) * line + x + dx, line)
    rest[i] = cost(0, 0)
    moves[2 * i] = x + curve(cost(-1, 0), rest[i], cost(1, 0))
    moves[2 * i + 1] = y + curve(cost(0, -1), rest[i], cost(0, 1))
  }
  return { moves, from: sources(moves, rest, columns, rows) }
}
// The square that each one comes from, -1 for what was not seen before. Two can not come from the
// same place: the one that moved less like all the others was hidden and only resembles it, as
// dark hair resembles a dark wall.
function sources(moves, rest, columns, rows) {
  const usual = [0, 1].map((k) => moves.filter((_, i) => i % 2 === k).sort()[rest.length >> 1])
  const odd = (i) => Math.hypot(moves[2 * i] - usual[0], moves[2 * i + 1] - usual[1]), owner = new Map()
  const from = Array.from(rest, (_, i) => {
    const x = i % columns + Math.round(moves[2 * i] / square), y = Math.floor(i / columns) + Math.round(moves[2 * i + 1] / square)
    return x >= 0 && y >= 0 && x < columns && y < rows ? y * columns + x : -1
  })
  for (const [i, place] of from.entries()) {
    const other = owner.get(place), first = other === undefined || odd(i) < odd(other)
    if (first) owner.set(place, i)
    if (other !== undefined && Math.hypot(moves[2 * i] - moves[2 * other], moves[2 * i + 1] - moves[2 * other + 1]) > 4) from[first ? other : i] = -1
  }
  return from.map((place, i) => rest[i] > 8 ? -1 : place)
}

// Where the picture shows what it showed before, the answers are averaged. An answer counts for
// less when much of the person is gone at once although nothing changed there: then the network
// is wrong. A part of the person that is found again counts more, above all in the person's colours.
const sooner = (own) => .15 + .5 * own
function weigh(from, share, own, { known, count }) {
  let had = 0, lost = 0
  for (const [i, at] of from.entries()) {
    if (at < 0) continue
    had += known[at] * count[at]
    lost += Math.max(0, known[at] - share[i]) * count[at]
  }
  const trust = Math.max(.1, Math.min(1, .04 * had / (lost || 1)))
  const counts = from.map((at) => Math.min(memory, (at < 0 ? 0 : count[at]) + trust))
  return { trust, count: counts, known: from.map((at, i) => {
    const then = at < 0 ? share[i] : known[at], part = trust / counts[i]
    return then + (share[i] > then ? Math.max(part, sooner(own[i])) : part) * (share[i] - then)
  }) }
}

// Colours that the film has so far shown on the person and hardly anywhere else belong to the
// person, also where the network misses a part, as long as the person is all around. The answer
// says for each square how much of its colours are the person's own.
const shade = (data, i) => (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4
function fill(alpha, data, width, known, { inside, outside }, columns, rows) {
  return known.map((_, at) => {
    const column = at % columns, row = Math.floor(at / columns)
    let sum = 0, count = 0, own = 0
    for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y++) for (let x = Math.max(0, column - 1); x <= Math.min(columns - 1, column + 1); x++) {
      sum += known[y * columns + x]
      count++
    }
    const around = Math.max(0, Math.min(1, (sum / count - .6) * 5))
    for (let y = row * square; y < (row + 1) * square; y++) for (let i = y * width + column * square, end = i + square; i < end; i++) {
      const c = shade(data, 4 * i), mine = inside[c] / (inside[c] + outside[c] + 20)
      own += mine / square ** 2
      if (mine > .8) alpha[i] += (1 - alpha[i]) * Math.min(1, (mine - .8) * 10) * around
    }
    return own
  })
}
function learn(alpha, data, { inside, outside }) {
  for (let c = 0; c < inside.length; c++) {
    inside[c] *= .97
    outside[c] *= .97
  }
  for (let i = 0; i < alpha.length; i++) {
    const c = shade(data, 4 * i)
    inside[c] += alpha[i]
    outside[c] += 1 - alpha[i]
  }
}

// Specks that have no connection to a person do not belong to anybody.
function tidy(alpha, width, height) {
  const cell = 4, columns = width / cell, rows = height / cell, groups = [], place = (i) => Math.floor(i / width / cell) * columns + Math.floor(i % width / cell)
  const open = new Uint8Array(columns * rows), group = new Int32Array(columns * rows)
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > .35) open[place(i)] = 1
  for (let first = 0; first < open.length; first++) {
    if (!open[first]) continue
    const list = [first]
    open[first] = 0
    for (const at of list) for (const next of [at % columns ? at - 1 : -1, (at + 1) % columns ? at + 1 : -1, at - columns, at + columns]) if (open[next]) {
      open[next] = 0
      list.push(next)
    }
    for (const at of list) group[at] = groups.length
    groups.push(list.length)
  }
  const least = .01 * Math.max(...groups)
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > .35 && groups[group[place(i)]] < least) alpha[i] = 0
}

// The network knows head and shoulders best and finds more of them from nearby. This is the part
// of the picture for a closer look, as large as the head needs it. It moves on when the head does.
function nearby(share, columns, rows, old) {
  const top = Math.floor(share.findIndex((n) => n > .5) / columns), head = []
  for (let x = 0; x < columns; x++) if ([0, 1, 2, 3, 4].some((y) => share[(top + y) * columns + x] > .5)) head.push(x)
  if (!head.length) return old
  const wide = head.at(-1) + 1 - head[0], size = Math.max(.4, Math.min(.8, Math.max(1.25 * wide / columns, 1.8 * wide / rows)))
  const part = { size, x: stay((head[0] + wide / 2) / columns - size / 2, size), y: stay((top - 1) / rows, size) }
  return old && Math.max(Math.abs(part.x - old.x), Math.abs(part.y - old.y), Math.abs(size - old.size)) < .06 ? old : part
}
const stay = (at, size) => Math.max(0, Math.min(1 - size, at))
const holds = ({ x, y, size }, i, columns, rows) => [i % columns / columns - x, Math.floor(i / columns) / rows - y].every((n) => n >= 0 && n < size)
// The same part in the next picture: most of its squares show where it has gone.
function carry(part, moves, columns, rows) {
  const steps = [[], []]
  for (let i = 0; i < columns * rows; i++) if (holds(part, i, columns, rows)) steps.forEach((list, k) => list.push(moves[2 * i + k]))
  const [dx, dy] = steps.map((list) => list.sort((a, b) => a - b)[list.length >> 1] / square)
  return { size: part.size, x: stay(part.x - dx / columns, part.size), y: stay(part.y - dy / rows, part.size) }
}
// Both answers in one. The closer look is right about the edges, also between a loose strand of
// hair and the face. Only where it misses something in the colours of the person, the other one
// counts. The look at an earlier picture still tells where the old room shows, and no more.
// Things that a picture cuts off are hard to tell, so the closer look fades out at its edges.
function join(alpha, near, { x, y, size }, data, width, height, earlier) {
  const left = Math.ceil(x * width), top = Math.ceil(y * height), wide = Math.floor(size * width), high = Math.floor(size * height), line = (wide >> 2) + 3
  const close = new Float32Array(wide * high), lost = new Float32Array(wide * high), all = new Float32Array(line * ((high >> 2) + 3)), own = new Float32Array(all.length)
  const place = (i) => (top + Math.floor(i / wide)) * width + left + i % wide, cell = (i) => ((Math.floor(i / wide) >> 2) + 1) * line + (i % wide >> 2) + 1
  for (let i = 0; i < close.length; i++) {
    const u = Math.min(width - 1.001, (i % wide + .5) / size - .5), v = Math.min(height - 1.001, (Math.floor(i / wide) + .5) / size - .5), from = Math.floor(v) * width + Math.floor(u)
    close[i] = (1 - v % 1) * ((1 - u % 1) * near[from] + u % 1 * near[from + 1]) + v % 1 * ((1 - u % 1) * near[from + width] + u % 1 * near[from + width + 1])
    lost[i] = Math.max(0, Math.min(1, (alpha[place(i)] - close[i] - .3) / .4))
    if (!lost[i]) continue
    const c = shade(data, 4 * place(i))
    all[cell(i)] += lost[i]
    own[cell(i)] += lost[i] * palette.inside[c] / (palette.inside[c] + palette.outside[c] + 1)
  }
  const around = [-1, 0, 1].flatMap((n) => [n - line, n, n + line]), sum = (list, at) => around.reduce((n, step) => n + list[at + step], 0)
  for (let i = 0; i < close.length; i++) {
    const edge = Math.min(i % wide, wide - 1 - i % wide, Math.floor(i / wide), high - 1 - Math.floor(i / wide))
    const mine = lost[i] && Math.max(0, Math.min(1, (sum(own, cell(i)) / sum(all, cell(i)) - .15) / .2))
    alpha[place(i)] += Math.min(1, (1 + edge) / 8) * (earlier ? lost[i] * (1 - mine) : 1 - lost[i] * mine) * (close[i] - alpha[place(i)])
  }
}
// The mean of the pixels in each square.
function shares(alpha, width, columns, rows) {
  const share = Array(columns * rows).fill(0)
  for (let i = 0; i < alpha.length; i++) share[Math.floor(i / width / square) * columns + Math.floor(i % width / square)] += alpha[i] / square ** 2
  return share
}

// What the network reads.
function colours(data) {
  const n = data.length / 4, rgb = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[c * n + i] = data[4 * i + c] / 255
  return rgb
}
// The grey picture with a margin, so that no movement leads out of it.
function shades(data, width, height) {
  const grey = new Uint8Array((width + 2 * margin) * (height + 2 * margin))
  for (let i = 0, y = -margin; y < height + margin; y++) for (let x = -margin; x < width + margin; x++, i++) {
    const at = 4 * (Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x)))
    grey[i] = .3 * data[at] + .59 * data[at + 1] + .11 * data[at + 2]
  }
  return grey
}
const pause = () => new Promise((ok) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => {
    port1.close()
    ok()
  }
  port2.postMessage(0)
})
// The answer is a small picture, with the share of the person in place of its opacity, and for
// each square the movement, how soon more of the person is believed there, and whether it was
// seen before. The bitmap is twice as large, for the closer look.
async function cut({ bitmap, fresh }) {
  const width = bitmap.width / 2, height = bitmap.height / 2, columns = width / square, rows = height / square
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  const see = ({ x, y, size }) => {
    pen.drawImage(bitmap, x * bitmap.width, y * bitmap.height, size * bitmap.width, size * bitmap.height, 0, 0, width, height)
    return pen.getImageData(0, 0, width, height).data
  }
  const data = see({ x: 0, y: 0, size: 1 }), grey = shades(data, width, height), ort = await open(width > height)
  // The next answer is written over the last one, so each of them is copied.
  const ask = async (data) => (await session.run({ rgb: new ort.Tensor('float32', colours(data), [1, 3, height, width]) })).alpha.data.slice()
  const answer = ask(data)
  answer.catch(() => {}) // said when it is needed below
  await pause() // so that the graphics chip works while the movement is worked out
  if (fresh) before = palette = null
  palette ??= { inside: new Float32Array(4096), outside: new Float32Array(4096) }
  let way = before && follow(grey, before.grey, width, height, before.moves)
  // After a cut most of the picture is new. In one scene it is never more than a quarter. The
  // person mostly is the same, so the colours stay known.
  if (way?.from.filter((at) => at < 0).length > .4 * columns * rows) way = before = null
  const alpha = await answer, found = shares(alpha, width, columns, rows), near = nearby(before?.known || found, columns, rows, before?.near)
  if (!before) learn(alpha, data, palette)
  // The closer look takes as long as the first one. It is for every fourth picture, and for those
  // in which a part of the head is missing. In between the last one is kept and goes with the head.
  let { closer, part, age = 9 } = before || {}
  if (closer) part = carry(part, way.moves, columns, rows)
  if (near && (++age > 3 || way.from.some((at, i) => before.known[at] - found[i] > .3 && holds(near, i, columns, rows)))) {
    closer = await ask(see(near))
    part = near
    age = 0
  }
  if (closer) join(alpha, closer, part, data, width, height, age > 0)
  bitmap.close()
  const own = before && fill(alpha, data, width, before.known, palette, columns, rows)
  tidy(alpha, width, height)
  const share = shares(alpha, width, columns, rows)
  const { trust, known, count } = before ? weigh(way.from, share, own, before) : { trust: 1, known: share, count: share.map(() => 1) }
  before = { grey, known, count, near, closer, part, age, moves: way?.moves }
  if (trust > .5) learn(alpha, data, palette)
  for (let i = 0; i < alpha.length; i++) data[4 * i + 3] = Math.round(255 * alpha[i])
  const steps = new Float32Array(share.flatMap((_, i) => way ? [way.moves[2 * i], way.moves[2 * i + 1], sooner(own[i]), way.from[i] < 0 ? 0 : 1] : [0, 0, 0, 0]))
  return { data, width, height, steps, columns, rows, trust, fresh: !way }
}
globalThis.onmessage = async ({ data: { id, ...work } }) => {
  try {
    const result = await cut(work)
    postMessage({ id, result }, [result.data.buffer])
  } catch (err) { postMessage({ id, error: told(err, '这次没能换好背景，请检查网络，关闭其他页面后重试。') }) }
}

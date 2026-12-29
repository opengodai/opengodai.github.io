// Chinese speech to text beside the page. The answer has the shape that speech.js expects from
// every recogniser: the text, its pieces, and the time at which each of them is heard.
import { parts, runtime, told } from './load.js'

// What the network hears: 80 bands of loudness every 10 ms, the way kaldi-native-fbank measures them.
const size = 512, long = 400, step = 160, bands = 80
const turn = Array.from({ length: size }, (_, i) => [...i.toString(2).padStart(9, '0')].reverse().reduce((n, bit) => 2 * n + +bit, 0))
const cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos(2 * Math.PI * i / size)), sin = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / size))
const fade = Float64Array.from({ length: long }, (_, i) => (.5 - .5 * Math.cos(2 * Math.PI * i / (long - 1))) ** .85)
const pitch = (hz) => 1127 * Math.log(1 + hz / 700), low = pitch(20), wide = (pitch(7600) - low) / (bands + 1)
const banks = Array.from({ length: bands }, (_, band) => Array.from({ length: size / 2 }, (_, i) => [i, 1 - Math.abs((pitch(i * 16000 / size) - low) / wide - band - 1)]).filter(([, share]) => share > 0))
function spectrum(re, im) {
  for (let n = 2; n <= size; n *= 2) for (let s = 0; s < size; s += n) for (let j = 0; j < n / 2; j++) {
    const p = s + j, q = p + n / 2, c = cos[j * size / n], t = sin[j * size / n]
    const a = re[q] * c - im[q] * t, b = re[q] * t + im[q] * c
    re[q] = re[p] - a
    im[q] = im[p] - b
    re[p] += a
    im[p] += b
  }
}
export function loudness(samples) {
  const count = Math.floor((samples.length + step / 2) / step), out = new Float32Array(count * bands), part = new Float64Array(long)
  for (let f = 0; f < count; f++) {
    const first = f * step + step / 2 - long / 2, re = new Float64Array(size), im = new Float64Array(size)
    let mean = 0
    for (let i = 0; i < long; i++) {
      let at = first + i // mirrored at both ends
      while (at < 0 || at >= samples.length) at = at < 0 ? -at - 1 : 2 * samples.length - 1 - at
      mean += (part[i] = samples[at]) / long
    }
    for (let i = 0; i < long; i++) re[turn[i]] = (part[i] - mean - .97 * (part[Math.max(0, i - 1)] - mean)) * fade[i]
    spectrum(re, im)
    banks.forEach((bank, band) => {
      let sum = 0
      for (const [i, share] of bank) sum += share * (re[i] ** 2 + im[i] ** 2)
      out[f * bands + band] = Math.log(Math.max(sum, 1.1920928955078125e-7))
    })
  }
  return { data: out, count }
}

// Printable stand-ins for bytes, the same as byteValue() in speech.js.
function byteValue(c) {
  const k = c.codePointAt(0)
  for (const [from, to, first] of [[32, 126, 32], [0x120, 0x131, 127], [0x134, 0x13e, 145], [0x141, 0x148, 156], [0x14a, 0x17e, 164], [0x180, 0x1a6, 217]])
    if (k >= from && k <= to) return k - from + first
  throw Error('unknown sign')
}
// A rare character may come out with some of its bytes missing. Then it is left out, so that the
// others keep their times.
export function whole(pieces) {
  const kept = [], strict = new TextDecoder('utf-8', { fatal: true })
  let text = ''
  for (let i = 0, end; i < pieces.length; i = end) {
    for (end = i + 1; end < pieces.length && !pieces[end].sign.startsWith('▁'); end++);
    const group = pieces.slice(i, end), signs = group.map((x) => x.sign).join('').replaceAll('▁', '')
    try {
      const word = strict.decode(Uint8Array.from(signs, byteValue))
      if (!word.trim()) continue
      text += (/[!-~]$/.test(text) ? ' ' : '') + word
      kept.push(...group)
    } catch { /* not a character */ }
  }
  return { text: text.trim(), tokens: kept.map((x) => x.sign), timestamps: kept.map((x) => x.time) }
}

async function load() {
  const [binary, model, list] = await parts(['plain', 'speech', 'signs'], (share) => postMessage({ share }))
  const ort = await runtime('ort.wasm.min.mjs', binary), signs = []
  for (const line of new TextDecoder().decode(list).split('\n')) {
    const [, sign, at] = /^(.*)\s+(\d+)$/.exec(line.trimEnd()) || []
    if (at) signs[at] = sign.trim() || ' '
  }
  return { ort, signs, session: await ort.InferenceSession.create(model, { executionProviders: ['wasm'], logSeverityLevel: 3 }) }
}
// One answer every 40 ms. A sign counts where it first appears.
async function hear(samples) {
  const { ort, signs, session } = await load(), { data, count } = loudness(samples)
  const { log_probs: { data: chances, dims: [, steps, width] } } = await session.run({ x: new ort.Tensor('float32', data, [1, count, bands]), x_lens: new ort.Tensor('int64', BigInt64Array.of(BigInt(count)), [1]) })
  const pieces = []
  for (let t = 0, last = 0; t < steps; t++) {
    let best = 0
    for (let k = 1; k < width; k++) if (chances[t * width + k] > chances[t * width + best]) best = k
    if (best && best !== last && signs[best] !== '<unk>') pieces.push({ sign: signs[best], time: +(t * .04).toFixed(2) })
    last = best
  }
  return whole(pieces)
}
globalThis.onmessage = async ({ data }) => {
  try { postMessage({ result: await hear(data) }) }
  catch (err) { postMessage({ error: told(err, '这次没能识别，请检查网络，关闭其他页面后重试。') }) }
}

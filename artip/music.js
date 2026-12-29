// Music under a film. It goes on for as long as the film does, begins softly, steps back while
// somebody speaks, comes back in the pauses and fades out at the end. Film and master get the
// same mix.
import { voiced } from './look.js'
import { Input, BlobSource, ALL_FORMATS, AudioBufferSink } from './mediabunny.js'

// Pieces that belong to everybody, see NOTICE.txt. length is that of one round in seconds. Each
// file goes on for .24 seconds more, over which the next round is faded in.
const rate = 48000, overlap = .24
export const loops = [
  { id: 'warm', name: '温暖', length: 1084236 / rate }, { id: 'light', name: '轻松', length: 1316378 / rate }, { id: 'calm', name: '安静', length: 1588966 / rate },
  { id: 'ride', name: '活泼', length: 1228800 / rate }, { id: 'brave', name: '向上', length: 1130798 / rate }, { id: 'festive', name: '喜庆', length: 1417846 / rate },
]
// What render() takes for a loop of the page, or for a file of one's own.
export async function tuneOf(chosen, level) {
  const loop = loops.find((x) => 'loop:' + x.id === chosen)
  if (!loop) return { blob: chosen.blob, level }
  const res = await fetch('/artip/music/' + loop.id + '.mp3').catch(() => null)
  if (!res?.ok) throw Error('配乐没有载入。请检查网络后再试，或改选不加配乐。')
  return { blob: await res.blob(), round: loop.length, level }
}

// How far the music stays below the voice while somebody speaks and in the pauses, and how loud
// it is on its own. In decibels, the last as loudness of the whole.
const levels = { low: [-26, -17, -26], mid: [-21, -13, -21], high: [-16, -9, -16] }
const least = 12.5 // no phrase has less than this between the voice and the music
const ceiling = .83 // -1.6 dB, because AAC adds a little to the peaks

const db = (x) => 10 * Math.log10(x + 1e-12)
const tidy = (x) => Math.round(Math.round(x * 30) * rate / 30)
const channels = (buffer) => Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))

// Loudness as people hear it, by ITU-R BS.1770: the energy behind its two filters.
function heard(data) {
  const out = new Float32Array(data.length)
  const k = Math.tan(Math.PI * 1681.974 / rate), high = 10 ** .2, mid = high ** .4996668, a = 1 + k / .7071752 + k * k
  const l = Math.tan(Math.PI * 38.13547 / rate), c = 1 + l / .5003270 + l * l
  const shelf = [(high + mid * k / .7071752 + k * k) / a, 2 * (k * k - high) / a, (high - mid * k / .7071752 + k * k) / a, 2 * (k * k - 1) / a, (1 - k / .7071752 + k * k) / a]
  const pass = [1, -2, 1, 2 * (l * l - 1) / c, (1 - l / .5003270 + l * l) / c]
  let source = data
  for (const [b0, b1, b2, a1, a2] of [shelf, pass]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let i = 0; i < source.length; i++) {
      const x = source[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      out[i] = y
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
    }
    source = out
  }
  return out
}
// The energy of every fiftieth of a second, heard and plain. The two channels are added up.
const step = rate / 50
function energy(sound) {
  const of = (list) => {
    const out = new Float32Array(Math.ceil(list[0].length / step))
    for (const data of list) for (let i = 0; i < data.length; i++) out[Math.floor(i / step)] += data[i] * data[i] / step
    return out
  }
  return { heard: of(sound.map(heard)), plain: of(sound) }
}
function mean(list, from, to, use) {
  let sum = 0, n = 0
  for (let i = from; i < to; i++) if (!use || use[i]) {
    sum += list[i]
    n++
  }
  return n ? sum / n : 0
}

// The gain of the music for every fiftieth of a second, in decibels.
export function plan(music, speech, said, level) {
  const n = music.heard.length, [under, pause, alone] = levels[level] || levels.mid, loud = db(mean(music.heard, 0, n)), gain = new Float32Array(n)
  const spoken = said ? said.reduce((sum, x) => sum + x, 0) : 0
  if (spoken < 15) return gain.fill(alone - loud + .7)
  const voice = db(mean(speech.heard, 0, n, said)) - loud
  gain.fill(voice + pause)
  // A phrase ends where nobody speaks for longer than a breath. Each gets a gain of its own, so
  // that a soft one is not covered by a loud passage of the music. Soft words inside count as well.
  const free = ([from, to]) => ['heard', 'plain'].map((x) => db(mean(speech[x], from, to, said)) - db(Math.max(mean(music[x], from, to), ...blocks(music[x], from, to))) - least)
  for (let from = said.indexOf(1); from >= 0 && from < n;) {
    const parts = []
    let to = from
    for (let i = from; i < n && i - to < 28; i++) if (said[i]) {
      if (i > to || i === from) parts.push([i, i])
      parts.at(-1)[1] = to = i + 1
    }
    const most = Math.min(voice + under, ...free([from, to]), ...parts.filter(([a, b]) => b - a >= 10).flatMap(free))
    gain.fill(most, Math.max(0, from - 5), Math.min(n, to + 8))
    from = said.indexOf(1, to)
  }
  // Down in about a third of a second and finished before the voice begins, up in half of one.
  for (let i = n - 2; i >= 0; i--) gain[i] = Math.min(gain[i], gain[i + 1] + .55)
  for (let i = 1; i < n; i++) gain[i] = Math.min(gain[i], gain[i - 1] + .3)
  return gain
}
// The mean energy of stretches of .4 seconds, less what three decibels allow a single one.
const blocks = (list, from, to) => Array.from({ length: Math.max(0, Math.floor((to - from - 10) / 10)) }, (_, i) => mean(list, from + i * 10, from + i * 10 + 20) / 2)

// One piece of music, repeated until the film is full. Its last seconds are faded into the first
// ones of the next round, so there is no gap and no click between them.
export function repeat(piece, length, round) {
  const all = piece[0].length, own = !round
  let first = 0, last = all, cross = Math.round(overlap * rate)
  if (own) {
    // A file often begins with silence and ends in one or in a fade. Neither belongs into a loop.
    const level = energy(piece).plain, usual = mean(level, 0, level.length)
    first = Math.max(0, level.findIndex((x) => x > usual * .003)) * step
    if (all - first < length) last = Math.min(all, (level.findLastIndex((x) => x > usual * .12) + 1) * step)
    cross = Math.round(Math.min(2.5, (last - first) / rate * .15) * rate)
    round = last - first - cross
  } else round = Math.round(round * rate)
  if (last - first < rate * 2) throw Error('这段音乐太短，请换一段两秒以上的。')
  return piece.map((data) => {
    const out = new Float32Array(length)
    for (let start = 0; start < length; start += round) {
      const more = start + last - first < length || !own // another round follows
      for (let i = 0, n = Math.min(more ? round + cross : last - first, last - first, length - start); i < n; i++) {
        const rise = start && i < cross ? Math.sin(i / cross * Math.PI / 2) : 1, fall = more && i >= round ? Math.cos((i - round) / cross * Math.PI / 2) : 1
        out[start + i] += data[first + i] * rise * fall
      }
      if (!more) break
    }
    return out
  })
}

// The highest peak between the samples, where a converter would meet it. Four times as many
// points are looked at, near the high samples only.
export function truePeak(list) {
  const taps = 12, table = [1, 2, 3].map((q) => Array.from({ length: 2 * taps }, (_, i) => {
    const x = i - taps + 1 - q / 4
    return Math.sin(Math.PI * x) / (Math.PI * x) * (.5 + .5 * Math.cos(Math.PI * x / (taps + 1)))
  }))
  let peak = 0
  for (const data of list) {
    for (const x of data) peak = Math.max(peak, Math.abs(x))
    const near = peak * .6
    for (let i = taps; i < data.length - taps; i++) if (Math.abs(data[i]) > near) for (const row of table) {
      let sum = 0
      for (let j = 0; j < 2 * taps; j++) sum += data[i - taps + 1 + j] * row[j]
      peak = Math.max(peak, Math.abs(sum))
    }
  }
  return peak
}

// The start of a file, which is all that a film needs. The browser's own reader takes the whole
// file at once and only does it for a kind that cannot be read piece by piece.
async function read(blob, seconds, signal) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }), parts = []
  let sound
  try {
    const track = await input.getPrimaryAudioTrack()
    if (track && await track.canDecode()) {
      let n = 0
      for await (const { buffer } of new AudioBufferSink(track).buffers(0, seconds + 6)) {
        signal?.throwIfAborted()
        parts.push(buffer)
        n += buffer.length
      }
      const { sampleRate, numberOfChannels } = parts[0]
      sound = new AudioBuffer({ length: n, sampleRate, numberOfChannels })
      n = 0
      for (const part of parts) {
        for (let c = 0; c < numberOfChannels; c++) sound.copyToChannel(part.getChannelData(c), c, n)
        n += part.length
      }
    }
  } catch { signal?.throwIfAborted() } finally { input.dispose() }
  try { sound ??= await new OfflineAudioContext(2, 1, rate).decodeAudioData(await blob.arrayBuffer()) } catch {
    throw Error('无法读取这段音乐，请换一个 mp3、m4a、wav 或 aac 文件。')
  }
  signal?.throwIfAborted()
  return even(sound, Math.floor(sound.duration * rate))
}
// Two channels at the rate of the film.
async function even(sound, length) {
  const context = new OfflineAudioContext(Math.max(2, sound.numberOfChannels), length, rate), source = context.createBufferSource()
  source.buffer = sound
  source.connect(context.destination)
  source.start()
  return channels(await context.startRendering())
}
// Refuses a file before it is kept. Returns its length in seconds.
export async function checkTune(blob) {
  if (blob.size > 20 * 1024 * 1024) throw Error('音乐文件请控制在 20 MB 以内。')
  const [data] = await read(blob, 60)
  if (data.length < rate * 2) throw Error('这段音乐太短，请换一段两秒以上的。')
  if (!data.some((x) => Math.abs(x) > .001)) throw Error('这段音乐没有声音，请换一个文件。')
  return data.length / rate
}

// speech is the sound of the film so far, or nothing. Returns the sound that the film gets.
export async function mix({ blob, round, level, speech, seconds, signal }) {
  const length = tidy(seconds), music = repeat((await read(blob, seconds, signal)).slice(0, 2), length, round)
  const voice = speech && await even(speech, length), out = voice || music.map(() => new Float32Array(length))
  const gain = plan(energy(music), voice && energy(voice), voice && voiced({ sampleRate: rate, length, numberOfChannels: voice.length, getChannelData: (i) => voice[i] }), level)
  const rise = Math.min(1, seconds / 6) * rate, fall = Math.min(2, seconds / 5) * rate
  signal?.throwIfAborted()
  for (let i = 0, last = gain.length - 1; i < length; i++) {
    const at = Math.min(last, Math.max(0, i / step - .5)), k = Math.floor(at), here = gain[k] + (gain[Math.min(last, k + 1)] - gain[k]) * (at - k)
    const soft = (1 - Math.cos(Math.PI * Math.min(1, i / rise, (length - i) / fall))) / 2, factor = 10 ** (here / 20) * soft
    for (let c = 0; c < 2; c++) out[c][i] += music[c][i] * factor
  }
  const peak = truePeak(out), all = new AudioBuffer({ length, sampleRate: rate, numberOfChannels: out.length })
  if (peak > ceiling) for (const data of out) for (let i = 0; i < length; i++) data[i] *= ceiling / peak
  out.forEach((data, c) => all.copyToChannel(data, c))
  return all
}

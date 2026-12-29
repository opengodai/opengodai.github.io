// Only the packaged Android app exposes this single-job, memory-only bridge.
async function infer(text, speed, pcm, signal, mode = 0, onProgress) {
  const engine = window.ArtIPSpeech
  if (!engine) throw Error('离线语音需要安装 ArtIP 安卓版。')
  signal.throwIfAborted()
  const id = engine.begin()
  if (!id) throw Error('上一项语音任务还在结束，请稍后再试。')
  let timeout, stop, done, progress, released = false
  const clearProgress = () => {
    if (progress && window.artipSpeechProgress === progress) delete window.artipSpeechProgress
  }
  // pagehide may freeze the page before a Promise's finally can run.
  const release = () => {
    if (released) return
    released = true
    clearProgress()
    clearTimeout(timeout)
    if (stop) {
      signal.removeEventListener('abort', stop)
      window.removeEventListener('pagehide', stop)
    }
    if (window.artipSpeechDone === done) delete window.artipSpeechDone
    engine.drop(id)
  }
  try {
    if (pcm)
      for (let i = 0; i < pcm.length; i += 98304) {
        signal.throwIfAborted()
        let str = ''
        for (let j = i; j < Math.min(i + 98304, pcm.length); j += 8192)
          str += String.fromCharCode(...pcm.subarray(j, j + 8192))
        if (!engine.append(id, btoa(str)))
          throw Error('无法传递音轨，请检查时长。')
      }
    const size = await new Promise((resolve, reject) => {
      stop = () => {
        reject(new DOMException('操作已取消', 'AbortError'))
        release()
      }
      signal.addEventListener('abort', stop, { once: true })
      window.addEventListener('pagehide', stop, { once: true })
      timeout = setTimeout(
        () => reject(Error('语音处理超时，原素材仍在本机。')),
        180000,
      )
      done = window.artipSpeechDone = (job, n) => {
        if (job !== id || released) return
        clearProgress()
        resolve(n)
      }
      // Android reports completed TTS batches only. Conversion, transport
      // and validation can still fail after the final batch.
      if (text && typeof onProgress === 'function') {
        let latest = 0
        progress = window.artipSpeechProgress = (job, percent) => {
          if (job !== id || released || signal.aborted || window.artipSpeechProgress !== progress ||
              !Number.isInteger(percent) || percent <= latest || percent > 100) return
          latest = percent
          onProgress(percent)
        }
      }
      if (!engine.run(id, text, speed, mode)) {
        clearProgress()
        reject(Error('请检查文字或音频长度。'))
      }
    })
    if (released) throw new DOMException('操作已取消', 'AbortError')
    if (size === -1) throw Error('离线模型未能加载，请留出 600 MB 空间后重试。')
    if (size === -3) throw Error('语音信号无效或时长超限，未保存。')
    if (size <= 0) throw Error('手机无法完成语音处理，请检查内存与文字。')
    // Match the JNI output limits and Speech.read's fixed chunk size.
    if (!Number.isSafeInteger(size) || (text
      ? size < 8 || size % 4 || size > 4 + 4 * 44100 * (mode === 2 ? 60 : 120)
      : size >= 1048576))
      throw Error('语音结果长度异常，未保存。')
    const buf = new Uint8Array(size)
    for (let i = 0; i < size; ) {
      signal.throwIfAborted()
      const data = engine.read(id, i)
      const chunk = typeof data === 'string' ? atob(data) : ''
      if (chunk.length !== Math.min(131072, size - i))
        throw Error('语音接收中断，未保存不完整音频。')
      for (let j = 0; j < chunk.length; j++) buf[i++] = chunk.charCodeAt(j)
    }
    return buf
  } finally {
    release()
  }
}
// Match SpeechSignal.java. Only complete 20 ms windows count toward
// activity. All samples, including a short tail, must be finite and in range.
function validSignal(samples, rate, maxSeconds, reference = false) {
  if (rate !== 22050 && rate !== 44100) return false
  const width = rate / 50
  if (samples.length < 3 * width || samples.length > rate * maxSeconds) return false
  let peak = 0, active = 0, sustained = 0
  for (let first = 0; first < samples.length; first += width) {
    const count = Math.min(width, samples.length - first)
    const origin = samples[first]
    let sum = 0, energy = 0, low = 0, high = 0
    for (let i = first; i < first + count; i++) {
      const x = samples[i]
      if (!Number.isFinite(x) || Math.abs(x) > 2) return false
      peak = Math.max(peak, Math.abs(x))
      const delta = x - origin
      sum += delta
      energy += delta * delta
      if (reference) {
        low = Math.min(low, delta)
        high = Math.max(high, delta)
      }
    }
    if (count !== width) continue
    const mean = sum / count, power = energy / count - mean * mean
    if (!reference) {
      if (power >= .000001) active++
      continue
    }
    // Only sustained, DC-centred energy counts toward the reference floor.
    // The 20 ms, 96 PCM16 counts and peak/RMS limits match private voice QA.
    const excursion = Math.max(high - mean, mean - low)
    if (power >= (96 / 32768) ** 2 && excursion * excursion <= 100 * power) {
      active++
      sustained += count * power
    }
  }
  if (!reference) return peak > .01 && active >= 3
  return peak > .01 && active * 20 >= Math.floor(samples.length / width) &&
    sustained >= samples.length * .00001
}

export async function speak(text, speed, signal, voice = '', onProgress, verifyReference) {
  signal.throwIfAborted()
  if (typeof text !== 'string' || !text.trim()) throw Error('请先填写朗读文案。')
  let pcm
  if (voice) {
    const { soundForRecognition } = await import('/artip/render.js')
    signal.throwIfAborted()
    const sound = await soundForRecognition(voice, signal)
    signal.throwIfAborted()
    if (sound.duration < 3 || sound.duration > 20.001)
      throw Error('请选择 3 至 20 秒的清晰单人说话片段。')
    const ctx = new OfflineAudioContext(
      1,
      Math.min(441000, Math.round(sound.duration * 22050)),
      22050,
    )
    const src = ctx.createBufferSource()
    src.buffer = sound
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 90
    src.connect(hp).connect(ctx.destination)
    src.start()
    const mono = (await ctx.startRendering()).getChannelData(0)
    signal.throwIfAborted()
    const invalid = '参考录音太轻或持续声音不足，请换一段清晰的录音。'
    if (mono.length < 3 * 22050 || !validSignal(mono, 22050, 20, true)) throw Error(invalid)
    let peak = 0
    for (const f of mono) peak = Math.max(peak, Math.abs(f))
    for (let i = 0; i < mono.length; i++) mono[i] *= 0.85 / peak
    // Check the exact float32 samples the worker will receive after gain.
    if (!validSignal(mono, 22050, 20, true)) throw Error(invalid)
    // Decoding and resampling can outlive the approval checked by the sheet.
    // Check again before sending any reference samples to the native worker.
    if (typeof verifyReference !== 'function') throw Error('请先确认音色使用授权。')
    await verifyReference()
    signal.throwIfAborted()
    pcm = new Uint8Array(mono.buffer)
  }
  let bytes
  if (globalThis.location?.origin === 'http://127.0.0.1:18299' || globalThis.artipRemote === true) {
    if (!pcm) throw Error('请选择原声。')
    const response = await fetch('/artip/api/voice', {
      method: 'POST', mode: 'same-origin', redirect: 'error', credentials: 'omit', signal,
      headers: { 'X-ArtIP-Consent': 'local-voice-v1', 'Content-Type': 'application/octet-stream' },
      body: new Blob([JSON.stringify(text), '\n', pcm]),
    })
    if (response.status === 429) throw Error('本机已有朗读任务，请稍后重试。')
    if (!response.ok) throw Error('本机未完成配音，请检查原声与本机模型。')
    bytes = new Uint8Array(await response.arrayBuffer())
    signal.throwIfAborted()
    if (bytes.length < 8 || bytes.length % 4) throw Error('配音数据不完整。')
  } else {
    bytes = await infer(text, speed, pcm, signal, voice ? 2 : 0, onProgress)
  }
  const rate = new DataView(bytes.buffer).getUint32(0, true)
  const samples = new Float32Array(bytes.buffer, 4)
  if (!validSignal(samples, rate, voice ? 60 : 120))
    throw Error('未得到可播放的声音。')
  return { rate, samples, seconds: samples.length / rate }
}
// sherpa-onnx ByteBPE (4d40f91), printable bytes and the non-ASCII
// ranges used by UTF-8. Reject controls, unknown symbols and skipped bytes.
function byteValue(c) {
  const k = c.codePointAt(0)
  if (k >= 32 && k <= 126) return k
  if (k >= 0x120 && k <= 0x131) return k - 0x120 + 127
  if (k >= 0x134 && k <= 0x13e) return k - 0x134 + 145
  if (k >= 0x141 && k <= 0x148) return k - 0x141 + 156
  if (k >= 0x14a && k <= 0x17e) return k - 0x14a + 164
  if (k >= 0x180 && k <= 0x1a6) return k - 0x180 + 217
  return -1
}

// Compare every decoded byte with the original transcript. One token can
// span several characters and one character can consume several tokens.
function tokenTimes({ tokens, timestamps: times }, text, seconds) {
  if (!Array.isArray(tokens) || !Array.isArray(times) ||
      !tokens.length || tokens.length !== times.length || /[\p{C}�⁇]/u.test(text))
    return null
  for (let i = 0; i < times.length; i++) {
    const t = times[i]
    if (!Number.isFinite(t) || t < 0 || t >= seconds || (i && t <= times[i - 1]) ||
        typeof tokens[i] !== 'string' || !tokens[i] || /<[^>]+>/u.test(tokens[i]))
      return null
  }
  const encoder = new TextEncoder()
  const bytes = encoder.encode(text)
  const byteMode = tokens.some((piece) => /[\u0100-\u01a6]/u.test(piece))
  const stamps = []
  for (let i = 0; i < tokens.length; i++) {
    let piece = tokens[i]
    if (piece.startsWith('▁')) {
      if ((bytes[stamps.length] & 0xc0) === 0x80) return null
      const prev = bytes[stamps.length - 1]
      if (prev > 32 && prev < 127) {
        if (bytes[stamps.length] !== 32) return null
        stamps.push(times[i])
      }
      piece = piece.slice(1)
      if (!piece && (i + 1 === tokens.length || tokens[i + 1].startsWith('▁'))) return null
    }
    if (piece.includes('▁')) return null
    const values = byteMode ? Array.from(piece, byteValue) : encoder.encode(piece)
    for (const value of values) {
      if (bytes[stamps.length] !== value) return null
      stamps.push(times[i])
    }
  }
  if (stamps.length !== bytes.length) return null
  let offset = 0
  return Array.from(text, (c) => {
    const first = stamps[offset]
    offset += encoder.encode(c).length
    return { first, last: stamps[offset - 1] }
  })
}

// A film that is brought in may be longer than the one that is made of it.
const longest = 180, wrongLength = '提取文案支持 1 秒至 3 分钟的素材。太长时，请先在手机相册里截短再导入。'
function transcript(result, seconds) {
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > longest + .001)
    throw Error(wrongLength)
  if (typeof result?.text !== 'string' || !result.text.trim())
    throw Error('未听清普通话，请尝试更清晰的录音。')
  const text = result.text.trim()
  return { text, stamps: tokenTimes(result, text, seconds) }
}

// Keep numeric punctuation on both sides of the match. Dropping a decimal
// point, sign or percent symbol can turn one amount into another.
const digit = /[\p{Nd}〇零一二两三四五六七八九十百千万亿半壹贰叁肆伍陆柒捌玖拾佰仟]/u
const fold = (c) => c?.normalize('NFKC').toLowerCase().replace(/[’ʼ]/gu, "'").replace(/‐/gu, '-')
const wordPart = (c) => c && /^[\p{Script=Latin}\p{Nd}]+$/u.test(c)
const wordLink = (a, c, b) => /^['_.\/-]$/u.test(c) && wordPart(a) && wordPart(b)
function spelling(s, wordSpaces) {
  const units = Array.from(s, (c, pos) => ({ c: fold(c), pos }))
    .filter(({ c }) => !/^\s+$/u.test(c))
  const out = []
  units.forEach(({ c, pos }, i) => {
    const left = units[i - 1], right = units[i + 1]
    const numeric = /[%‰‱]/u.test(c) || (digit.test(right?.c) &&
      (/^[-/–—.]$/u.test(c) || digit.test(left?.c))) ||
      (/^[-–—]$/u.test(c) && ((left && !right) || /\p{Sc}/u.test(right?.c) ||
        (right?.c === '.' && digit.test(units[i + 2]?.c))))
    const withinWord = left?.pos === pos - 1 && right?.pos === pos + 1 && wordLink(left.c, c, right.c)
    if (/^\p{P}+$/u.test(c) && !numeric && !withinWord) return
    const prev = out.at(-1)
    if (wordSpaces && prev && pos > prev.pos + 1 && wordPart(prev.c) && wordPart(c))
      out.push({ c: ' ', pos: prev.pos + 1, end: pos })
    for (const part of c) out.push({ c: part, pos, end: pos + 1 })
  })
  return out
}
function clean(s, positions, wordSpaces = false) {
  let text = ''
  for (const { c, pos } of spelling(s, wordSpaces)) {
    text += c
    if (positions)
      for (let k = 0; k < c.length; k++) positions.push(pos)
  }
  return text
}
const numberPart = (c) => digit.test(c) || /[\p{Sc}%‰‱+±~\-−–—/⁄.,:]/u.test(c)
// Mark every interior boundary of common units, including spoken and
// compound forms. Include approximate and fractional quantities (十余元,
// 三天半). Match longer suffixes before shorter ones (点钟 vs 点).
const unitNames = [
  '人民币|美元|美金|港元|港币|日元|欧元|英镑|元钱|块钱|[元块角毛折倍]',
  '点整|点钟|个半小时|个半月|小时|分钟|秒钟|毫秒|星期|个月|[点刻分秒时天日周月年岁]',
  '公斤|千克|毫克|千米每小时|公里每小时|米每秒|公里|千米|厘米|毫米|平米|平方米|立方米',
  '毫升|摄氏度|华氏度|°[cf]|千瓦时|千瓦|[度斤吨克米升瓦个只次件人]',
  'km/?h|km|kg|mg|cm|mm|ml|kwh|kw|[gml]',
].join('|')
const unit = new RegExp(digit.source + '([多余]?(?:' + unitNames + ')[半多]?|[多余])', 'gu')
function unitBoundaries(text) {
  const blocked = new Set()
  for (const match of text.matchAll(unit)) {
    const end = match.index + match[0].length
    for (let i = end - match[1].length; i < end; i++) blocked.add(i)
    if (digit.test(text[end])) blocked.add(end)
  }
  return blocked
}
// ASR can spell out a sign, fraction or decimal. Protect both sides of
// the spoken separator without treating every occurrence of 点 as a number.
const separator = (c) => /[\p{P}点元块角毛至到]/u.test(c)
function splitsNumber(text, at, blocked) {
  if (blocked.has(at)) return true
  const left = text[at - 1], right = text[at]
  if (numberPart(left) && numberPart(right)) return true
  if (digit.test(text[at + 1]) && /零下|分之/u.test(text.slice(at - 1, at + 1))) return true
  if (digit.test(right)) {
    if (/(?:负|零下|分之)$/u.test(text.slice(0, at))) return true
    if (separator(left) && digit.test(text[at - 2])) return true
  }
  if (digit.test(left)) {
    if (text.startsWith('分之', at)) return true
    if (separator(right) && digit.test(text[at + 1])) return true
  }
  return false
}

// Mixed-language words may be emitted a letter at a time. Check the raw
// spelling so a space between two words remains a valid boundary.
function splitsWord(chars, at) {
  const left = fold(chars[at - 1]), right = fold(chars[at])
  return (wordPart(left) && wordPart(right)) || wordLink(fold(chars[at - 2]), left, right) ||
    wordLink(left, right, fold(chars[at + 1]))
}

// Where the lines of a heard text end: where the speaker pauses or a clause ends, never inside a
// word or a number. places tells what it costs to end a line before a character, and said when
// somebody speaks, see seams() and voiced() in look.js. The cheapest way through the text is taken.
const lineCost = (n) => 1 + Math.max(0, 5 - n) * .7 + Math.max(0, n - 10) ** 1.5 * .25
export function timedRows(result, seconds, places, said) {
  const { text, stamps } = transcript(result, seconds)
  const last = Math.floor(seconds * 30 + 0.001)
  const positions = []
  const normalized = clean(text, positions)
  if (!stamps || !normalized || last <= stamps.at(-1).last * 30) return [{ text }]
  const blocked = unitBoundaries(normalized)
  const chars = Array.from(text), at = stamps.map((x) => Math.floor(x.first * 30))
  const steps = stamps.slice(1).map((x, i) => x.first - stamps[i].last)
  const usual = steps.slice().sort((a, b) => a - b)[steps.length >> 1]
  // Seconds of silence before a character. A time may be a little earlier than the voice. With music
  // behind it nothing is silent, and what the times leave between two characters still tells something.
  const silence = (i) => {
    const rest = Math.max(0, steps[i - 1] - usual)
    if (!said) return rest
    let n = 0
    for (let k = Math.floor(stamps[i - 1].last * 50); k < Math.min(said.length, (stamps[i].first + .2) * 50); k++) n += !said[k]
    return Math.max(n / 50, rest / 2)
  }
  const ends = [{ i: 0, frame: 0, sum: 0 }]
  for (let i = 1, pos = 0, offset = 0; i <= chars.length; i++) {
    const end = i === chars.length, frame = end ? last : at[i]
    offset += chars[i - 1].length
    while (positions[pos] < i) pos++
    if (!end && (frame <= stamps[i - 1].last * 30 || last - frame < 18 ||
        splitsNumber(normalized, pos, blocked) || splitsWord(chars, i) || !chars.slice(i).join('').trim())) continue
    let own = 0
    if (!end) {
      const pause = silence(i), price = places ? places.get(offset) ?? Infinity : 1.7
      own = (pause > .2 && price > 1.7 ? 1.7 + (price - 1.7) * .3 : price) - Math.min(9, 12 * pause)
    }
    const next = { i, frame, sum: Infinity }
    for (const from of ends) {
      const line = chars.slice(from.i, i).join('').trim()
      if (!line || (from.i || !end) && frame - from.frame < (end ? 18 : 21)) continue
      const sum = from.sum + own + lineCost(clean(line).length)
      if (sum < next.sum) Object.assign(next, { sum, from, line })
    }
    if (next.from) ends.push(next)
  }
  const rows = []
  for (let x = ends.at(-1); x.from; x = x.from) rows.unshift({ start: x.from.frame, end: x.frame, text: x.line })
  return rows
}
// Keep recognition on the decoded sample clock. Rendering a BufferSource
// into a 16 kHz OfflineAudioContext can fold frequencies above 8 kHz into
// the speech band. All three recognition entry points use this one filter.
const asrRate = 16000
function recognitionFilter(rate) {
  // Blackman-windowed sinc at 7.4 kHz (scaled down for low-rate inputs).
  // Keep the transition width fixed in Hz when downsampling. 640 phases
  // cover 44.1/22.05/11.025 kHz exactly. Interpolate between adjacent rows
  // for other ratios. The cache is local to one job and contains no audio.
  const radius = Math.ceil(40 * Math.max(1, rate / asrRate))
  const cutoff = .4625 * Math.min(1, asrRate / rate)
  const table = []
  function row(phase) {
    if (table[phase]) return table[phase]
    const taps = new Float32Array(2 * radius)
    let total = 0
    for (let i = 0; i < taps.length; i++) {
      const t = i + 1 - radius - phase / 640
      const angle = Math.PI * t / radius
      const window = .42 + .5 * Math.cos(angle) + .08 * Math.cos(2 * angle)
      const x = 2 * Math.PI * cutoff * t
      taps[i] = window * (x === 0 ? 1 : Math.sin(x) / x)
      total += taps[i]
    }
    for (let i = 0; i < taps.length; i++) taps[i] /= total
    table[phase] = taps
    return taps
  }
  return { radius, row }
}

// Same speaker layouts as Web Audio down-mixing to mono. Other layouts
// follow its discrete rule. Do not substitute one side of a silent mix.
function recognitionMix(channels, i) {
  const [left, right, third, fourth, sl, sr] = channels
  switch (channels.length) {
    case 2: return (left[i] + right[i]) * .5
    case 4: return (left[i] + right[i] + third[i] + fourth[i]) * .25
    case 6: return Math.SQRT1_2 * (left[i] + right[i]) + third[i] + .5 * (sl[i] + sr[i])
    default: return left[i]
  }
}

async function recognitionPCM(sound, signal) {
  const { duration, sampleRate: rate, length, numberOfChannels: count } = sound
  const frames = Math.round(length * asrRate / rate)
  if (!Number.isSafeInteger(rate) || rate < 3000 || rate > 384000 ||
      !Number.isSafeInteger(length) || length < rate || length > longest * rate ||
      !Number.isSafeInteger(count) || count < 1 || count > 32 ||
      length * count * 4 > 96 * 1024 * 1024 - 4096 ||
      !Number.isFinite(duration) || Math.abs(duration * rate - length) > .01)
    throw Error(wrongLength)
  const invalid = '音轨采样异常，无法转写。'
  const silent = '未检测到可转写的声音，请检查音轨和声道。'
  const channels = Array.from({ length: count }, (_, c) => sound.getChannelData(c))
  if (channels.some(c => !(c instanceof Float32Array) || c.length !== length)) throw Error(invalid)
  const { radius, row } = rate === asrRate ? { radius: 0 } : recognitionFilter(rate)
  const block = 2048
  // The start rounds down and the end rounds up independently.
  const mono = new Float32Array(Math.ceil(block * rate / asrRate) + 1 + 2 * radius)
  const output = new Float32Array(frames)
  let low = Infinity, high = -Infinity, peak = 0
  let last = performance.now()
  for (let start = 0; start < frames; start += block) {
    if (start && performance.now() - last >= 8) {
      await new Promise(resolve => setTimeout(resolve, 0))
      last = performance.now()
    }
    signal.throwIfAborted()
    const end = Math.min(start + block, frames)
    const from = Math.max(0, Math.floor(start * rate / asrRate) - radius)
    const to = Math.min(length, Math.ceil(end * rate / asrRate) + radius)
    for (let i = from; i < to; i++) {
      const x = recognitionMix(channels, i)
      if (!Number.isFinite(x)) throw Error(invalid)
      low = Math.min(low, x)
      high = Math.max(high, x)
      mono[i - from] = x
    }
    for (let i = start; i < end; i++) {
      let value = 0
      if (!radius) value = mono[i - from]
      else {
        // Integer positions avoid accumulating rounding error. Zero extension
        // applies only at the two true endpoints, never at a block boundary.
        const pos = i * rate
        const first = Math.floor(pos / asrRate) + 1 - radius
        const phase = (pos % asrRate) / 25
        const index = Math.floor(phase), fraction = phase - index
        const taps = row(index)
        const left = Math.max(0, -first), right = Math.min(taps.length, length - first)
        const offset = first - from
        if (fraction) {
          const next = row(index + 1)
          for (let k = left; k < right; k++)
            value += mono[offset + k] * (taps[k] + fraction * (next[k] - taps[k]))
        } else {
          for (let k = left; k < right; k++) value += mono[offset + k] * taps[k]
        }
      }
      output[i] = value
      peak = Math.max(peak, Math.abs(output[i]))
    }
  }
  if (!Number.isFinite(peak)) throw Error(invalid)
  if (low === high || !peak) throw Error(silent)
  // Preserve all PCM16 values, including -32768. If a surround mix or
  // filter overshoots, attenuate the entire track once instead of clipping.
  const gain = 32768 / Math.max(1, peak)
  const pcm = new Int16Array(frames)
  let changes = false
  for (let i = 0; i < frames; i++) {
    pcm[i] = Math.min(32767, Math.round(output[i] * gain))
    if (pcm[i] !== pcm[0]) changes = true
  }
  if (!changes) throw Error(silent)
  return new Uint8Array(pcm.buffer)
}

// A recogniser takes a minute at most. A longer sound is cut where it is quietest.
function windows(pcm) {
  const x = new Int16Array(pcm.buffer), parts = []
  for (let from = 0, to; from < x.length; from = to) {
    to = x.length
    let least = Infinity
    for (let at = from + 40 * asrRate; x.length > from + 60 * asrRate && at < from + 58 * asrRate; at += asrRate / 10) {
      let sum = 0
      for (let i = at - asrRate / 10; i < at + asrRate / 10; i++) sum += x[i] * x[i]
      if (sum < least) [least, to] = [sum, at]
    }
    parts.push({ from: from / asrRate, pcm: pcm.slice(from * 2, to * 2) })
  }
  return parts
}
// What was heard in the parts, one behind the other. Times are only there when every part has them.
function joined(heard) {
  const all = { text: '', tokens: [], timestamps: [] }
  for (const { from, text, tokens, timestamps } of heard) {
    if (typeof text !== 'string' || !text.trim()) continue
    all.text += (/[!-~]$/.test(all.text) ? ' ' : '') + text.trim()
    all.tokens = all.tokens && tokens?.length ? all.tokens.concat(tokens) : null
    all.timestamps = all.tokens && timestamps?.length ? all.timestamps.concat(timestamps.map((t) => +(t + from).toFixed(2))) : null
  }
  return all
}

// own is given where this browser recognises the speech itself. It is told how much of what that
// needs has been loaded, and how much of the sound has been heard.
async function transcription(sound, signal, own) {
  signal.throwIfAborted()
  const job = new AbortController()
  const stop = () => job.abort()
  window.addEventListener('pagehide', stop, { once: true })
  signal.addEventListener('abort', stop, { once: true })
  try {
    const parts = windows(await recognitionPCM(sound, job.signal)), heard = []
    for (const { from, pcm } of parts) {
      job.signal.throwIfAborted()
      heard.push({ from, ...await heardIn(pcm, job.signal, own && ((share) => own(share, heard.length / parts.length))) })
    }
    return parts.length > 1 ? joined(heard) : heard[0]
  } finally {
    signal.removeEventListener('abort', stop)
    window.removeEventListener('pagehide', stop)
  }
}
async function heardIn(pcm, signal, own) {
  if (!own && (globalThis.location?.origin === 'http://127.0.0.1:18299' || globalThis.artipRemote === true)) {
    const response = await fetch('/artip/api/transcript', {
      method: 'POST', mode: 'same-origin', redirect: 'error', credentials: 'omit',
      signal, body: pcm,
      headers: { 'X-ArtIP-Consent': 'local-transcript-v1', 'Content-Type': 'application/octet-stream' },
    })
    if (!response.ok) throw Error(response.status === 429 ? '本机正在转写，请稍后重试。' : '本机未能识别原声，请检查音轨和模型。')
    const result = await response.json()
    signal.throwIfAborted()
    return result
  }
  if (!window.ArtIPSpeech) return (await import('/artip/hear.js')).hear(pcm, signal, own)
  const bytes = await infer('', 1, pcm, signal)
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}
export async function recognize(sound, signal, own) {
  const result = await transcription(sound, signal, own)
  const { seams, voiced } = await import('/artip/look.js')
  return timedRows(result, sound.duration, seams(String(result?.text).trim()), voiced(sound))
}
// Compare the entire generated voice, including any extra lead-in or tail.
// A recognizer mismatch is a reason to listen, never an automatic correction.
// Keep text differences even when the recognizer has no trustworthy clock.
export function voiceDifferences(result, spoken, seconds) {
  const raw = result?.text
  if (typeof raw !== 'string' || raw.length > 4000 || Array.from(raw).length > 2000 ||
      /[\p{C}�⁇]/u.test(raw) || !/[\p{L}\p{N}]/u.test(raw) ||
      !Number.isFinite(seconds) || seconds < 1 || seconds > 60)
    throw Error('未取得可核对的配音转写。')
  const heard = raw.trim()
  const differences = speechDifferences(spoken, heard)
  if (differences.items.length) {
    const stamps = tokenTimes(result, heard, seconds)
    if (stamps) {
      for (const item of differences.items) {
        // An omission has no timestamp. Start near the preceding heard
        // character, or at the start when there is none.
        const index = item.heard.from - Number(item.kind === 'missing')
        item.at = index < 0 ? 0 : Math.max(0, stamps[index].first - .5)
      }
    }
  }
  return { heard, differences }
}

export async function reviewVoice(blob, spoken, signal) {
  signal.throwIfAborted()
  const { soundForRecognition } = await import('/artip/render.js')
  signal.throwIfAborted()
  const sound = await soundForRecognition({ kind: 'voice', blob }, signal)
  const result = await transcription(sound, signal)
  signal.throwIfAborted()
  return voiceDifferences(result, spoken, sound.duration)
}

export async function compareSpeech(sound, script, signal) {
  const result = await transcription(sound, signal)
  return { heard: result.text, ...locateSpeech(result, script, sound.duration),
    differences: speechDifferences(script, result.text) }
}

// Text review is independent of timing. Report half-open code point offsets
// and context from the originals, including full-width and supplementary text.
function excerpt(chars, units, first, last) {
  const from = units[first]?.pos ?? units.at(-1)?.end ?? 0
  const to = last === first ? from : units[last - 1].end
  return {
    from, to, text: chars.slice(from, to).join(''),
    before: chars.slice(Math.max(0, from - 6), from).join(''),
    after: chars.slice(to, to + 6).join(''),
  }
}
export function speechDifferences(draft, heard) {
  const limit = 2000
  const skipped = { status: 'too-long', distance: null, items: [] }
  if (draft.length > 2 * limit || heard.length > 2 * limit) return skipped
  const original = Array.from(draft), transcript = Array.from(heard)
  if (original.length > limit || transcript.length > limit) return skipped
  const a = spelling(draft, true), b = spelling(heard, true)
  if (a.length > limit || b.length > limit) return skipped

  // One distance row and one byte per pair (at most 4 MB). Retain every
  // optimal predecessor so repeated words cannot force an arbitrary edit.
  const diagonal = 1, missing = 2, extra = 4
  const steps = new Uint8Array(a.length * b.length)
  const row = new Uint16Array(b.length + 1)
  for (let j = 0; j <= b.length; j++) row[j] = j
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const sub = previous + Number(a[i - 1].c !== b[j - 1].c)
      const del = row[j] + 1, ins = row[j - 1] + 1
      const best = Math.min(sub, del, ins)
      steps[(i - 1) * b.length + j - 1] = (sub === best ? diagonal : 0) |
        (del === best ? missing : 0) | (ins === best ? extra : 0)
      previous = row[j]
      row[j] = best
    }
  }
  const distance = row[b.length], runs = []
  const ambiguous = { status: 'ambiguous', distance, items: [] }
  let i = a.length, j = b.length
  while (i || j) {
    const step = !i ? extra : !j ? missing : steps[(i - 1) * b.length + j - 1]
    if (step & (step - 1)) return ambiguous
    const endA = i, endB = j
    if (step !== extra) i--
    if (step !== missing) j--
    if (step === diagonal && a[i].c === b[j].c) continue
    const kind = step === diagonal ? 'changed' : step === missing ? 'missing' : 'extra'
    const prev = runs.at(-1)
    if (prev?.kind === kind && prev.i === endA && prev.j === endB) {
      prev.i = i
      prev.j = j
    } else runs.push({ kind, i, j, endA, endB })
  }
  // NFKC can expand a single original character (e.g. ㎏) into multiple
  // letters. Never identify part of that character as a separate excerpt.
  const inside = (units, at) => at > 0 && units[at - 1].pos === units[at]?.pos
  for (const run of runs)
    if (inside(a, run.i) || inside(a, run.endA) || inside(b, run.j) || inside(b, run.endB))
      return ambiguous
  const items = runs.reverse().map(({ kind, i, j, endA, endB }) => ({
    kind, draft: excerpt(original, a, i, endA), heard: excerpt(transcript, b, j, endB),
  }))
  return { status: 'ok', distance, items }
}

export function subtitles(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('缺少可靠时间码')
  let end = 0
  for (const row of rows) {
    if (!Number.isSafeInteger(row?.start) || !Number.isSafeInteger(row.end) ||
        row.start < end || row.end <= row.start || row.end > longest * 30 ||
        typeof row.text !== 'string' || !row.text.trim() || /[\r\n]/u.test(row.text))
      throw Error('缺少可靠时间码')
    end = row.end
  }
  const stamp = (frame) =>
    new Date(Math.round((frame * 1000) / 30))
      .toISOString()
      .slice(11, 23)
      .replace('.', ',')
  return rows
    .map(
      (row, i) =>
        i +
        1 +
        '\n' +
        stamp(row.start) +
        ' --> ' +
        stamp(row.end) +
        '\n' +
        row.text +
        '\n',
    )
    .join('\n')
}

// Only reuse full, unambiguous lines spoken by the source. A transcript
// match cannot establish face visibility, eye direction or lip synchrony.
export function locateSpeech(result, script, seconds) {
  const { text: heard, stamps } = transcript(result, seconds)
  const lines = script.split(/[。！？；、;!?\n]+|(?<!\p{Nd})[，,]|[，,](?!\p{Nd})/u)
    .map((s) => s.trim()).filter((s) => clean(s))
  if (!lines.length) throw Error('请先填写口播文案')
  const chars = Array.from(heard)
  const positions = []
  const text = clean(heard, positions)
  if (!text) throw Error('原片中未识别到有效台词')
  const blocked = unitBoundaries(text)
  const digits = text.replace(/\p{P}/gu, '').replace(/[〇零一二三四五六七八九十]/gu,
    (x) => x === '〇' ? '0' : String('零一二三四五六七八九十'.indexOf(x)))
  const counting = (digits.match(/1234|5678/g) || []).length >= 3 &&
    digits.replace(/\D/g, '').length / digits.length >= .7
  const adjacent = []
  let previousEnd = -1
  const rows = lines.map((line) => {
    const q = clean(line)
    const i = text.indexOf(q)
    if (i < 0) return { line, issue: '未找到原句' }
    if (counting) return { line, issue: '重复数数素材' }
    if (q.length < 2 || i !== text.lastIndexOf(q))
      return { line, issue: '位置不唯一或过短' }
    if (splitsNumber(text, i, blocked) || splitsNumber(text, i + q.length, blocked))
      return { line, issue: '数字或单位不完整' }
    if (!stamps) return { line, issue: '缺少可靠时间码' }
    if (i && /(?:不|别|未|没|无|勿|禁止|不能|不要|并非|不建议)$/u.test(text.slice(0, i)))
      return { line, issue: '原句前含否定词，请核对完整语境' }
    const first = positions[i], last = positions[i + q.length - 1]
    if (positions[i - 1] === first || positions[i + q.length] === last ||
        splitsWord(chars, first) || splitsWord(chars, last + 1) ||
        clean(chars.slice(first, last + 1).join(''), null, true) !== clean(line, null, true))
      return { line, issue: '英文或编号不完整' }
    const t = stamps[first].first, u = stamps[last].last
    let start = Math.max(0, Math.floor(Math.max(t - .14,
      first ? (t + stamps[first - 1].last) / 2 : 0) * 30))
    // A boundary must fall after the preceding character and no later than
    // the following one. Adjacent rows must also be safe to deselect.
    if (i > 0) {
      start = Math.max(start, Math.floor(stamps[positions[i - 1]].last * 30) + 1)
      if (start > t * 30) return { line, issue: '无法按帧分离原句' }
    }
    const next = stamps[positions[i + q.length]]?.first ?? seconds
    const end = Math.max(Math.floor(u * 30) + 1, Math.floor(Math.min(seconds, u + .48,
      last + 1 < stamps.length ? (u + stamps[last + 1].first) / 2 : seconds) * 30))
    if (end > next * 30) return { line, issue: '无法按帧分离原句' }
    if (end - start < 6) return { line, issue: '片段过短' }
    adjacent.push(i === previousEnd)
    previousEnd = i + q.length
    return { line, start, end }
  })
  const spans = rows.filter((r) => !r.issue)
  const continuous = spans.every((r, i) => !i || r.start >= spans[i - 1].end)
  const cuts = []
  if (continuous && rows.length === spans.length && rows.length <= 150) {
    for (const { start, end, line } of spans) {
      const prev = cuts.at(-1)
      if (prev && adjacent[cuts.length] && start - prev.end < 9) prev.end = start
      cuts.push({ start, end, text: line })
    }
  }
  return { counting, rows, cuts, continuous }
}

import { provenance, fromAI, keptMark } from './policy.js'
import { trouble, uneven } from './trouble.js'
import {
  Input,
  BlobSource,
  ALL_FORMATS,
  CanvasSink,
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  EncodedAudioPacketSource,
  EncodedVideoPacketSource,
  EncodedPacketSink,
  NullTarget,
  AudioBufferSink,
  canEncodeVideo,
  canEncodeAudio,
} from './mediabunny.js'

const fps = 30,
  audioRate = 192000,
  videoRate = 12000000,
  maxWave = 96 * 1024 * 1024
function open(blob) {
  return new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })
}
// Browsers turn a canvas into the range of values that films have, but Safari's engine names the
// range of the canvas. Players would show such a film pale.
function nameRange(_, meta) {
  const colours = meta?.decoderConfig?.colorSpace
  if (colours) colours.fullRange = false
}

// The hidden mark of a film or a sound. MP3 keeps it among the texts that somebody has named. The WAV files of
// earlier versions of ArtIP have it in their comment.
async function movieTag(input) {
  const { raw } = await input.getMetadataTags(), mark = raw?.AIGC ?? raw?.TXXX?.AIGC ?? /^\{"AIGC".*/s.exec(raw?.ICMT)?.[0]
  return ArrayBuffer.isView(mark) ? utf8(mark) : mark
}
// An AI-assisted movie may have a recorded soundtrack, but its mark alone cannot establish the original voice.
const markedMovie = async (input) => fromAI(await movieTag(input))
export async function markedMP4(blob) {
  const input = open(blob)
  try { return await markedMovie(input) }
  finally { input.dispose() }
}
export async function filmFacts(blob) {
  const input = open(blob)
  try { return await movieFacts(input) }
  finally { input.dispose() }
}
// Single pictures of a film at these shares of its length, with the person in the room of scene if there is one.
// d then holds the settings of the finished film, so that the person stands where the film shows them.
export async function* stills(blob, shares, scene, d) {
  const input = open(blob)
  try {
    const track = await input.getPrimaryVideoTrack(), from = await track.getFirstTimestamp(), length = await track.computeDuration() - from
    if (scene) await prepare(scene, track, moments(d.cuts, Math.round(+d.seconds * fps), from), true)
    for await (const picture of new CanvasSink(track).canvasesAtTimestamps(shares.map((x) => from + x * length)))
      if (picture) yield { time: picture.timestamp - from, canvas: scene ? await scene.compose(picture.canvas, true) : picture.canvas }
  } finally { input.dispose() }
}

// A film with an AI voice or caption has the provenance tag, too. This second
// value is only in clips whose picture was generated. It holds the size, frame
// rate and length that the model delivered.
export async function generatedClip(blob) {
  const input = open(blob)
  try {
    const native = (await input.getMetadataTags()).raw?.['ArtIP.generated']
    return typeof native === 'string' && await markedMovie(input)
      ? { ...await movieFacts(input), native: native.slice(0, 80) } : null
  } finally { input.dispose() }
}

// The frame rate uses the same packets as the check in render().
async function movieFacts(input) {
  const video = await input.getPrimaryVideoTrack()
  return {
    width: await video.getDisplayWidth(), height: await video.getDisplayHeight(),
    fps: (await video.computePacketStats(180)).averagePacketRate,
    seconds: await video.computeDuration() - await video.getFirstTimestamp(),
    sound: !!(await input.getPrimaryAudioTrack()),
  }
}
// A clip from the studio's video service arrives without this app's tags. Copy
// every encoded packet into an MP4 that carries them and read the copy back.
// Nothing is decoded, so picture and sound stay exactly as generated. The mark
// of the service itself is kept. native is the description of
// the model's own output if this file was derived from it.
export async function markGenerated(blob, signal, native) {
  const source = open(blob)
  const output = new Output({
    format: new Mp4OutputFormat({ metadataFormat: 'mdta' }), target: new BufferTarget(),
  })
  let check, finished = false
  const packets = (track) => new EncodedPacketSink(track).packets()
  try {
    const video = await source.getPrimaryVideoTrack().catch(() => null)
    if (!video) throw Error('生成的文件不完整或缺少画面，未保存。')
    const before = await movieFacts(source)
    const tag = keptMark(await movieTag(source))
    const measured = [before.width + ' × ' + before.height, +before.fps.toFixed(2) + ' fps',
      before.seconds.toFixed(1) + ' 秒', before.sound ? '有声' : '无声'].join(' · ')
    native = typeof native === 'function' ? native(measured) : native || measured
    const tracks = [video, await source.getPrimaryAudioTrack()].filter(Boolean)
    const copies = []
    for (const track of tracks) {
      const codec = await track.getCodec()
      if (!codec) throw Error('无法识别生成文件的编码，未保存。')
      const copy = track === video ? new EncodedVideoPacketSource(codec) : new EncodedAudioPacketSource(codec)
      if (track === video) output.addVideoTrack(copy, { rotation: await video.getRotation() })
      else output.addAudioTrack(copy)
      copies.push(copy)
    }
    output.setMetadataTags({ raw: { AIGC: tag, 'ArtIP.generated': native } })
    signal.throwIfAborted()
    await output.start()
    // Both tracks must advance together to respect muxer backpressure.
    await Promise.all(tracks.map(async (track, i) => {
      let meta = { decoderConfig: await track.getDecoderConfig() }
      for await (const packet of packets(track)) {
        signal.throwIfAborted()
        await copies[i].add(packet, meta)
        meta = undefined
      }
      copies[i].close()
    }))
    signal.throwIfAborted()
    await output.finalize()
    finished = true
    const result = new Blob([output.target.buffer], { type: 'video/mp4' })
    check = open(result)
    const changed = () => { throw Error('写入生成标识后的文件与原始结果不一致，未保存。') }
    const written = [await check.getPrimaryVideoTrack(), await check.getPrimaryAudioTrack()].filter(Boolean)
    if (await movieTag(check) !== tag || (await generatedClip(result))?.native !== native ||
        written.length !== tracks.length) changed()
    for (const [i, track] of tracks.entries()) {
      const copy = packets(written[i])
      for await (const packet of packets(track)) {
        signal.throwIfAborted()
        const { value } = await copy.next()
        if (!value || value.type !== packet.type || value.byteLength !== packet.byteLength ||
            Math.abs(value.timestamp - packet.timestamp) > .0005 ||
            !packet.data.every((byte, at) => byte === value.data[at])) changed()
      }
      if (!(await copy.next()).done) changed()
    }
    const after = await movieFacts(check)
    if (after.width !== before.width || after.height !== before.height || after.sound !== before.sound) changed()
    return { blob: result, ...after, native }
  } finally {
    if (!finished) await output.cancel().catch(() => {})
    source.dispose()
    check?.dispose()
  }
}

// What AI has made or changed says so in the picture itself. By GB 45438-2025, 5.4, the mark
// stands in a corner from the first picture on, names AI and 生成 or 合成, and its letters are
// at least 5 % of the shorter side high, which this size of the font gives.
export function drawMark(ctx, width, height, words) {
  const size = Math.ceil(Math.min(width, height) * .06), pad = Math.round(size * .35), edge = Math.round(size * .5)
  ctx.save()
  ctx.font = 'bold ' + size + 'px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#15131be6'
  ctx.fillRect(edge, edge, ctx.measureText(words).width + 2 * pad, size + 2 * pad)
  ctx.fillStyle = 'white'
  ctx.fillText(words, edge + pad, edge + pad + Math.round(size * .87))
  ctx.restore()
}
async function redraw(blob, words) {
  const picture = await createImageBitmap(blob), canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(picture, 0, 0)
  picture.close()
  if (words) drawMark(ctx, canvas.width, canvas.height, words)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
// The copy of a generated picture that leaves the page.
export async function stampPicture(blob) { return markPicture(await redraw(blob, 'AI 生成')) }
// The copy of a generated clip that leaves the page.
export async function stampClip(blob, signal, update) {
  return (await remake([blob], { signal, update, words: 'AI 生成' })).blob
}
// The clips of a long text become one film. Each begins with the same picture, so every second
// one is shown a little nearer, as an editor cuts from one take of a person to the next.
export async function joinClips(clips, signal) { return remake(clips, { signal, near: 1.12 }) }
// Returns what markGenerated returns, and when each clip begins.
async function remake(clips, { signal, near = 1, words, update = () => {} }) {
  const inputs = clips.map(open), wrong = () => { throw Error(clips.length > 1 ? '几段视频不能接在一起，请重新生成。' : '无法读取这段视频，请重新取回。') }
  let output, finished = false
  try {
    const facts = await Promise.all(inputs.map(movieFacts)), [{ width, height, sound: spoken }] = facts
    if (facts.some((x) => x.width !== width || x.height !== height || x.sound !== spoken)) wrong()
    const counts = facts.map((x) => Math.floor(x.seconds * fps + .01)), starts = counts.map((_, i) => counts.slice(0, i).reduce((n, x) => n + x, 0)), count = starts.at(-1) + counts.at(-1)
    if (count > 60 * fps + 15) throw Error('接起来超过 60 秒，请缩短文案。')
    const mix = spoken && new OfflineAudioContext(clips.length > 1 ? 1 : 2, count * aacRate / fps, aacRate)
    if (mix) for (const [i, input] of inputs.entries()) {
      const from = await (await input.getPrimaryVideoTrack()).getFirstTimestamp(), source = mix.createBufferSource()
      source.buffer = await decodeSound(input, from, counts[i] / fps, signal, false)
      source.connect(mix.destination)
      source.start(starts[i] / fps)
    }
    const audio = mix && await encodeAAC(await mix.startRendering(), count, signal)
    const canvas = document.createElement('canvas'), film = new CanvasSource(canvas, { codec: 'avc', bitrate: videoRate, onEncodedPacket: nameRange }), sound = new EncodedAudioPacketSource('aac')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { alpha: false })
    ctx.imageSmoothingQuality = 'high'
    output = new Output({ format: new Mp4OutputFormat({ metadataFormat: 'mdta' }), target: new BufferTarget() })
    output.addVideoTrack(film, { frameRate: fps })
    if (audio) output.addAudioTrack(sound)
    const native = clips.length === 1 && (await generatedClip(clips[0]))?.native ||
      width + ' × ' + height + ' · ' + fps + ' fps · ' + (count / fps).toFixed(1) + ' 秒 · ' + (spoken ? '有声' : '无声') + (clips.length > 1 ? '，由 ' + clips.length + ' 段接成' : '')
    output.setMetadataTags({ raw: { AIGC: clips.length === 1 ? keptMark(await movieTag(inputs[0])) : provenance(), 'ArtIP.generated': native } })
    await output.start()
    const draw = async () => {
      for (const [i, input] of inputs.entries()) {
        const track = await input.getPrimaryVideoTrack(), from = await track.getFirstTimestamp(), scale = i % 2 ? near : 1
        let n = 0
        for await (const picture of new CanvasSink(track, { poolSize: 2 }).canvasesAtTimestamps(Array.from({ length: counts[i] }, (_, k) => from + (k + .5) / fps))) {
          signal.throwIfAborted()
          if (!picture) wrong()
          // Nearer to the face, which stands above the middle.
          ctx.drawImage(picture.canvas, -(scale - 1) * width / 2, -(scale - 1) * height * .3, width * scale, height * scale)
          if (words) drawMark(ctx, width, height, words)
          await film.add((starts[i] + n++) / fps, 1 / fps)
          update((starts[i] + n) / count)
        }
        if (n !== counts[i]) wrong()
      }
      film.close()
    }
    await Promise.all([draw(), audio && writeAAC(sound, audio, signal)])
    await output.finalize()
    finished = true
    const blob = new Blob([output.target.buffer], { type: 'video/mp4' }), check = open(blob)
    try { return { blob, ...await movieFacts(check), native, starts: starts.map((x) => x / fps) } } finally { check.dispose() }
  } finally {
    if (output && !finished) await output.cancel().catch(() => {})
    for (const input of inputs) input.dispose()
  }
}

const latin = (bytes) => new TextDecoder('latin1').decode(bytes), utf8 = (bytes) => new TextDecoder().decode(bytes)
// The parts of a RIFF file, which WAV and WebP are. Samples and pixels are skipped by their length.
async function* parts(blob) {
  for (let at = 12, n = 0; n < 1000 && at + 8 <= blob.size; n++) {
    const head = await blob.slice(at, at + 8).arrayBuffer(), size = new DataView(head).getUint32(4, true)
    yield { name: latin(head.slice(0, 4)), data: blob.slice(at + 8, at + 8 + size) }
    at += 8 + size + size % 2
  }
}
// The hidden mark of a sound. WAV has a part of its own for it.
export async function soundTag(blob) {
  if (latin(await blob.slice(0, 4).arrayBuffer()) === 'RIFF')
    for await (const { name, data } of parts(blob)) if (name === 'AIGC') return (await data.text()).replace(/\0+$/, '')
  const input = open(blob)
  try { return await movieTag(input) } catch { return } finally { input.dispose() } // left to the checks that every sound passes
}
export async function markedSound(blob) { return fromAI(await soundTag(blob)) }

// The texts that a picture carries beside its pixels: the text chunks of a PNG, the segments of a JPEG for applications,
// the parts XMP and EXIF of a WebP.
async function* notes(blob) {
  const take = async (at, n) => new Uint8Array(await blob.slice(at, at + Math.min(n, 1 << 20)).arrayBuffer())
  const number = (bytes) => bytes.reduce((n, x) => n * 256 + x, 0), start = latin(await take(0, 12))
  if (start.startsWith('PNG', 1)) for (let at = 8, n = 0, name, size; n < 4096 && name !== 'IEND' && at + 8 <= blob.size; n++, at += size + 12) {
    const head = await take(at, 8)
    name = latin(head.subarray(4))
    size = number(head.subarray(0, 4))
    if (['tEXt', 'iTXt', 'zTXt', 'eXIf'].includes(name)) yield readable(name, await take(at + 8, size))
  }
  else if (start.startsWith('\xff\xd8')) for (let at = 2, size; ; at += size + 2) {
    const head = await take(at, 4)
    if (head[0] !== 255 || head[1] === 0xda) break // the pixels begin
    size = number(head.subarray(2))
    if (head[1] === 0xe1) yield utf8(await take(at + 4, size - 2))
  }
  else if (/^RIFF[^]{4}WEBP/.test(start)) for await (const { name, data } of parts(blob)) if (['XMP ', 'EXIF'].includes(name)) yield data.text()
}
// An international text of a PNG may be compressed. The byte behind its name says so.
async function readable(name, data) {
  const end = data.indexOf(0)
  if (name !== 'iTXt' || data[end + 1] !== 1) return utf8(data)
  const from = data.indexOf(0, data.indexOf(0, end + 3) + 1) + 1
  return new Response(new Blob([data.subarray(from)]).stream().pipeThrough(new DecompressionStream('deflate'))).text().catch(() => '')
}
// A property or an attribute of XMP, the comment of EXIF, or a text chunk of that name.
const inPicture = /<(?:[\w.-]+:)?AIGC(?:\s[^>]*)?>([^]*?)<\/|\s(?!xmlns:)(?:[\w.-]+:)?AIGC\s*=\s*["']([^"']*)|(\{"AIGC"\s*:\s*\{[^{}]*\}\s*\})|^AIGC([^]*)/
async function pictureTag(blob) {
  for await (const text of notes(blob)) {
    const found = inPicture.exec(text.replaceAll('\0', ''))
    if (found) return found.slice(1).find((x) => x !== undefined).replaceAll('&quot;', '"').trim()
  }
}
export async function markedPicture(blob) { return fromAI(await pictureTag(blob)) }

function pngCRC(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let i = 0; i < 8; i++)
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}
const xmp = (tag) => '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  '<rdf:Description rdf:about="" xmlns:TC260="http://www.tc260.org.cn/ns/AIGC/1.0/"><TC260:AIGC>' + tag + '</TC260:AIGC></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
// Writes the mark into the picture itself, so that a download, a reimport or a backup retains it. It stands behind the
// header, and every byte of the image data stays. A picture that has a mark keeps it.
export async function markPicture(blob) {
  if (await markedPicture(blob)) return blob
  const head = new Uint8Array(await blob.slice(0, 6).arrayBuffer()), png = head[0] === 0x89, tag = provenance()
  if (!png && head[0] !== 255) return markPicture(await redraw(blob)) // of another kind
  const text = new TextEncoder().encode((png ? 'iTXtXML:com.adobe.xmp\0\0\0\0\0' : 'http://ns.adobe.com/xap/1.0/\0') + xmp(tag)), size = new DataView(new ArrayBuffer(8))
  size.setUint32(0, png ? text.length - 4 : 0xffe10000 + text.length + 2)
  size.setUint32(4, pngCRC(text))
  const at = png ? 33 : head[3] === 0xe0 ? 4 + head[4] * 256 + head[5] : 2 // behind the segment that names a JPEG
  const marked = new Blob([blob.slice(0, at), size.buffer.slice(0, 4), text, ...(png ? [size.buffer.slice(4)] : []), blob.slice(at)], { type: png ? 'image/png' : 'image/jpeg' })
  if (await pictureTag(marked) !== tag) throw Error('没有写入 AI 生成标识，未保存。请再试一次。')
  return marked
}
export async function framePNG(png, movie) {
  return (await markedMP4(movie)) ? markPicture(png) : png
}
const markedTrack = '视频带有生成合成标识，无法核对原声来源。请另选录音或使用无声画面。'

// Only new masters from wave() have this exact layout. Bound reads to the
// header and what stands behind the samples, never scan the PCM for a marker.
async function verifyMasterTag(master, pcmBytes, tag) {
  const end = 44 + pcmBytes
  if (!(master instanceof Blob) || master.type !== 'audio/wav' ||
      master.size < end || master.size > maxWave || master.size - end > 4096)
    throw Error('无损母带不完整，未保存。')
  const header = new DataView(await master.slice(0, 44).arrayBuffer())
  const ascii = new TextDecoder('latin1')
  const magic = ascii.decode(header)
  if (!magic.startsWith('RIFF') || !magic.startsWith('WAVEfmt ', 8) ||
      !magic.startsWith('data', 36) || header.getUint32(4, true) + 8 !== master.size ||
      header.getUint32(40, true) !== pcmBytes)
    throw Error('无损母带结构异常，未保存。')
  if (tag === undefined ? master.size === end : await soundTag(master) === tag) return
  throw Error('无损母带的生成合成标识与本次导出不符，未保存。')
}

// Leave room for the header and generation tag before allocating the mix.
function checkMix(length, rate, channels) {
  if (!Number.isSafeInteger(length) || length < 1 ||
      !Number.isSafeInteger(rate) || rate < 3000 || rate > 384000 ||
      !Number.isSafeInteger(channels) || channels < 1 || channels > 32)
    throw Error('音轨采样率、声道数或长度异常，未保存。')
  if (length * channels * 4 > maxWave - 4096)
    throw Error('无损母带过大，请缩短时长或更换音轨。')
}

// The WAVE demuxer caps a truncated data chunk to the last available frame.
// Validate the original RIFF boundaries before a shorter recording can be used.
async function checkWave(blob, signal) {
  signal.throwIfAborted()
  const read = async (at, n) => {
    const view = new DataView(await blob.slice(at, at + n).arrayBuffer())
    signal.throwIfAborted()
    return view
  }
  const head = await read(0, 12)
  if (head.byteLength < 12 || head.getUint32(0) !== 0x52494646 || head.getUint32(8) !== 0x57415645)
    return
  const invalid = () => { throw Error('WAV 录音不完整，请使用完整的原文件。') }
  const declared = head.getUint32(4, true)
  const end = declared === 0xffffffff ? blob.size : declared + 8
  if (end !== blob.size) invalid()
  let align, data = false
  for (let at = 12, count = 0; at < end; count++) {
    if (count >= 1024 || at + 8 > end) invalid()
    const chunk = await read(at, 8)
    const id = chunk.getUint32(0)
    let n = chunk.getUint32(4, true)
    at += 8
    if (id === 0x64617461 && n === 0xffffffff && declared === 0xffffffff) n = end - at
    if (n > end - at) invalid()
    if (id === 0x666d7420) {
      if (align || n < 16) invalid()
      const fmt = await read(at, 16)
      const format = fmt.getUint16(0, true)
      const channels = fmt.getUint16(2, true), bits = fmt.getUint16(14, true)
      align = fmt.getUint16(12, true)
      if (!align || !channels) invalid()
      if ([1, 3, 6, 7, 0xfffe].includes(format) &&
          (!bits || bits % 8 || align !== channels * (bits / 8))) invalid()
    } else if (id === 0x64617461) {
      if (!align || data || !n || n % align) invalid()
      data = true
    }
    at += n
    if (at < end) at += n & 1
  }
  if (!data) invalid()
}

// Interrupt pending reads even before the first buffer. Rendering owns several
// inputs and already closes them together in its own cancellation handler.
async function readSound(blob, signal, run) {
  await checkWave(blob, signal)
  signal.throwIfAborted()
  const input = open(blob)
  let closed = false
  function close() {
    if (closed) return
    closed = true
    input.dispose()
  }
  signal.addEventListener('abort', close, { once: true })
  try {
    const result = await run(input)
    signal.throwIfAborted()
    return result
  } catch (error) {
    signal.throwIfAborted()
    throw error
  } finally {
    signal.removeEventListener('abort', close)
    close()
  }
}

function discontinuity() {
  throw Error('这条音轨中间缺了一段，不能使用。请在剪辑软件里把文件重新导出一次再导入，或者换一条声音。')
}

// RFC 6716 section 3.1. Count samples from the Opus packet itself. A
// container's duration can include a missing packet or a shorter final edit.
function opusSamples(data) {
  if (!data?.length) discontinuity()
  const config = data[0] >> 3, code = data[0] & 3
  const count = code === 3 ? data[1] & 63 : code === 0 ? 1 : 2
  const frame = config < 12 ? [480, 960, 1920, 2880][config & 3]
    : config < 16 ? 480 << (config & 1) : 120 << (config & 3)
  if (!count || count * frame > 5760) discontinuity()
  return frame * count
}

// Check original packet starts before the decoder can normalize them. For
// AAC only use a known single access-unit LC clock with an explicit config.
async function packetClock(track, codec) {
  if (codec !== 'aac' && codec !== 'opus') return
  const config = await track.getDecoderConfig()
  const desc = config?.description
  const head = ArrayBuffer.isView(desc)
    ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength) : new Uint8Array(desc)
  if (codec === 'opus') {
    if (head.length < 19 || String.fromCharCode(...head.subarray(0, 8)) !== 'OpusHead')
      discontinuity()
    return { rate: 48000, skip: head[10] + head[11] * 256, samples: opusSamples }
  }
  if (config?.codec !== 'mp4a.40.2' || head.length < 2 || (head[0] >> 3) !== 2) return
  const index = ((head[0] & 7) << 1) | (head[1] >> 7)
  const rate = [
    96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350,
  ][index]
  if (!rate || rate !== config.sampleRate) return
  return { rate, samples: () => (head[1] & 4) ? 960 : 1024 }
}

// Clips that were joined without encoding them again leave a small gap or overlap in the sound, and
// some recorders stamp their packets by the clock. Less than a picture apart changes nothing. Up to a
// tenth of a second becomes silence. Where two packets overlap the later one counts. More is sound that is missing.
const slack = 1 / 30, hole = .1
// Every browser gives other times to what it decodes behind such a gap. So the samples are counted,
// and this tells behind which of them the file moves the sound, and by how many in all.
async function checkPacketClock(track, clock, from, until, signal, first) {
  if (!clock) return []
  const { rate, samples } = clock
  const resolution = await track.getTimeResolution()
  if (!Number.isFinite(resolution) || resolution <= 0) discontinuity()
  const sink = new EncodedPacketSink(track)
  // A timestamp seek returns the last of any packets that share a start.
  // Read from the first physical packet when history reaches the beginning.
  const initial = from <= first ? await sink.getFirstPacket() : await sink.getPacket(from)
  if (!initial || !Number.isFinite(initial.timestamp)) discontinuity()
  // Measured against one fixed origin, so that no rounding of a coarse clock can add up.
  const steps = []
  let expected = 0, moved = 0
  for await (const p of sink.packets(initial)) {
    signal.throwIfAborted()
    if (p.timestamp >= until) break
    const apart = Math.round((p.timestamp - initial.timestamp) * rate) - expected - moved
    if (!Number.isSafeInteger(apart) || Math.abs(apart) > hole * rate) discontinuity()
    if (Math.abs(apart) > slack * rate) steps.push({ behind: expected, moved: moved += apart })
    expected += samples(p.data)
  }
  signal.throwIfAborted()
  if (!expected || Math.round((until - initial.timestamp) * rate) > expected + moved + hole * rate)
    discontinuity()
  return steps
}

// Only trust gapless metadata from recognized, bounded layouts. Never trim
// by looking for quiet samples. Unknown layouts keep their track duration.
function mp3Samples(bytes, rate, first, end) {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (b.byteLength < 200) return
  let p = 0
  if (bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) {
    for (const v of bytes.subarray(6, 10)) {
      if (v > 127) return
      p = p * 128 + v
    }
    p += 10
  }
  // MPEG-1 Layer III. Require a counted Xing/Info header and the same
  // priming value used by the demuxer. Other MPEG versions are untouched.
  if (p + 180 > bytes.length || bytes[p] !== 255 || bytes[p + 1] !== 251) return
  p += 4 + (bytes[p + 3] >> 6 === 3 ? 17 : 32)
  if (![0x58696e67, 0x496e666f].includes(b.getUint32(p)) || b.getUint32(p + 4) !== 15) return
  const coded = b.getUint32(p + 8) * 1152
  p += 120
  if (!['LAME', 'Lavc', 'Lavf'].includes(String.fromCharCode(...bytes.subarray(p, p + 4)))) return
  const delay = b.getUint16(p + 21) >> 4, pad = b.getUint16(p + 22) & 4095
  if (-Math.round(first * rate) !== delay + 529 || pad < 529 ||
      Math.round((end - first) * rate) !== coded || coded <= delay + pad) return
  return coded - delay - pad
}

// RFC 7845 sections 4.3-4.5. Only the same logical stream's final page
// ending at EOF, with a valid checksum and the actual last packet.
function oggSamples(head, bytes, packet, clock, end) {
  if (head.length < 47 || !head.subarray(0, 6).every((v, i) => v === [79,103,103,83,0,2][i]) ||
      head[26] !== 1 || String.fromCharCode(...head.subarray(28, 36)) !== 'OpusHead' ||
      head[38] + head[39] * 256 !== clock.skip) return
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let p = bytes.length - 27; p >= 0; p--) {
    if (bytes[p] !== 79 || b.getUint32(p) !== 0x4f676753 || b.getUint16(p + 4) !== 4 ||
        !head.subarray(14, 18).every((v, i) => bytes[p + 14 + i] === v)) continue
    const count = bytes[p + 26]
    let size = 27 + count, last = 0
    if (!count || p + size > bytes.length || bytes[p + size - 1] === 255) continue
    for (let j = 0; j < count; j++) {
      const n = bytes[p + 27 + j]
      last = j && bytes[p + 26 + j] === 255 ? last + n : n
      size += n
    }
    if (p + size !== bytes.length || last !== packet.length ||
        !packet.every((v, i) => bytes[bytes.length - last + i] === v)) continue
    let crc = 0
    for (let i = p; i < bytes.length; i++) {
      if (i < p + 22 || i >= p + 26) crc ^= bytes[i] << 24
      for (let j = 0; j < 8; j++) crc = crc << 1 ^ (crc < 0 ? 0x04c11db7 : 0)
    }
    if ((crc >>> 0) !== b.getUint32(p + 22, true)) return
    const samples = Number(b.getBigUint64(p + 6, true)) - clock.skip
    const discard = Math.round(end * clock.rate) - samples
    if (samples > 0 && discard > 0 && discard <= clock.samples(packet)) return samples
    return
  }
}

// A simple unlaced WebM BlockGroup with one Block followed by a signed
// DiscardPadding. Reject ambiguous matches. Match payload, not file suffix.
function webmPadding(bytes, packet, id, duration) {
  function size(i) {
    const lead = bytes[i]
    if (lead & 128) return [i + 1, lead & 127]
    if (lead & 64) return [i + 2, (lead & 63) * 256 + bytes[i + 1]]
    return []
  }
  let trim
  for (let i = 0; i + packet.length + 12 <= bytes.length; i++) {
    if (bytes[i] !== 0xa0) continue
    const [at, length] = size(i + 1)
    if (bytes[at] !== 0xa1 || at + length > bytes.length) continue
    const [begin, block] = size(at + 1)
    if (block !== packet.length + 4 || bytes[begin] !== id + 128 || bytes[begin + 3] & 6) continue
    let p = begin + block
    if (bytes[p] === 0x9b) {
      const [at, width] = size(p + 1)
      if (!(width >= 1 && width <= 4) || at + width > bytes.length) continue
      let ticks = 0
      for (let j = 0; j < width; j++) ticks = ticks * 256 + bytes[at + j]
      if (ticks !== duration) continue
      p = at + width
    }
    if (bytes[p] !== 0x75 || bytes[p + 1] !== 0xa2) continue
    const [start, n] = size(p + 2)
    if (!(n >= 1 && n <= 8) || start + n !== at + length || bytes[start] & 128 ||
        !packet.every((v, j) => v === bytes[begin + 4 + j])) continue
    if (trim !== undefined) return
    let ns = 0
    for (let j = 0; j < n; j++) ns = ns * 256 + bytes[start + j]
    trim = Math.round(ns * 48000 / 1e9)
  }
  return trim
}

async function recordingEnd(input, blob, range, signal) {
  const { track, codec, clock, first, start, end } = range
  if (codec !== 'mp3' && codec !== 'opus') return end
  const type = (await input.getFormat()).name
  const read = async (from, to) => {
    const bytes = new Uint8Array(await blob.slice(from, to).arrayBuffer())
    signal.throwIfAborted()
    return bytes
  }
  if (codec === 'mp3' && type === 'MP3' && first < 0) {
    const rate = await track.getSampleRate()
    const n = mp3Samples(await read(0, 65536), rate, first, end)
    if (n) return n / rate
  }
  if (codec !== 'opus' || !['WebM', 'Ogg'].includes(type)) return end
  const last = await new EncodedPacketSink(track).getPacket(Infinity)
  if (!last || last.byteLength > 65536) return end
  const tail = await read(-65536)
  if (type === 'Ogg' && Math.abs(start) < 1e-9) {
    const n = oggSamples(await read(0, 47), tail, last.data, clock, end)
    if (n) return n / clock.rate
  }
  if (type === 'WebM') {
    const resolution = await track.getTimeResolution()
    const trim = webmPadding(tail, last.data, track.id, Math.round(last.duration * resolution))
    const tick = clock.rate / resolution
    // Every Opus packet occupies an integer multiple of 120 samples. A
    // millisecond clock rounds individual boundaries by less than half that.
    if (tick > 0 && tick < 60 && trim > 0 && trim < clock.samples(last.data)) {
      const lastStart = Math.round((last.timestamp - first) * clock.rate / 120) * 120
      const n = lastStart + clock.samples(last.data) - trim - clock.skip
      const difference = Math.round((end - start) * clock.rate) - n
      if (n > 0 && difference > 0 && difference <= 2 * tick) return start + n / clock.rate
    }
  }
  return end
}

async function soundRange(input, signal, recording) {
  signal.throwIfAborted()
  const track = await input.getPrimaryAudioTrack()
  if (!track) throw Error('这段素材里没有声音。请在“角色”里把声音改成无声，或另录一段。')
  const first = await track.getFirstTimestamp()
  const end = await track.computeDuration()
  const codec = await track.getCodec()
  const clock = await packetClock(track, codec)
  // Opus pre-skip is decoded once, even on a coarse WebM time base.
  const start = codec === 'opus' ? first + clock.skip / clock.rate : Math.max(0, first)
  signal.throwIfAborted()
  if (!Number.isFinite(start) || !Number.isFinite(first) || !Number.isFinite(end) || end <= start)
    discontinuity()
  const range = { track, first, start, end, codec, clock }
  if (recording) range.end = await recordingEnd(input, recording, range, signal)
  signal.throwIfAborted()
  return range
}

async function decodeSound(input, origin, seconds, signal, encode = true, cut, range) {
  const { track, first, start, end, codec, clock } = range ?? await soundRange(input, signal)
  signal.throwIfAborted()
  // Movie audio stays on the video clock. Only the parts before or after the declared audio span and
  // small gaps may be padded, never a missing decoded packet.
  if (origin === null) origin = start
  if (!Number.isFinite(origin) || !Number.isFinite(seconds) || seconds <= 0 ||
      origin >= end || origin + seconds <= start) discontinuity()
  const sink = new AudioBufferSink(track)
  // Decode codec history for a cut, without delivering it as a leading pause.
  const from = codec === 'aac' || codec === 'opus' ? Math.max(first, origin - .1) : origin
  const steps = await checkPacketClock(track, clock, from, Math.min(end, origin + seconds), signal, first)
  const early = -Math.min(0, ...steps.map((x) => x.moved)) / (clock?.rate || 1) // what overlaps comes later in the count
  let sound, cursor, floor, limit, sample, head, count = 0, moved = 0
  for await (const { timestamp, buffer } of sink.buffers(from, origin + seconds + early)) {
    signal.throwIfAborted()
    const { numberOfChannels, sampleRate, length } = buffer
    if (!sound) {
      // Round on the final sample grid, even for fractional-frame cuts.
      const offset = cut ? cut.from * sampleRate / fps : 0
      sample = t => Math.round((t - origin) * sampleRate + offset) - Math.round(offset)
      const size = cut ? Math.round(cut.to * sampleRate / fps) - Math.round(offset)
        : Math.round(sampleRate * seconds)
      checkMix(size, sampleRate, numberOfChannels)
      head = sample(timestamp)
      cursor = floor = Math.max(0, sample(start))
      limit = Math.min(size, sample(end))
      if (![head, cursor, limit].every(Number.isSafeInteger) || cursor >= limit)
        discontinuity()
      sound = new AudioBuffer({ length: size, sampleRate, numberOfChannels })
    }
    if (sound.sampleRate !== sampleRate || sound.numberOfChannels !== numberOfChannels)
      throw Error('音轨中途变更了采样率或声道数，未保存。')
    if (!Number.isSafeInteger(length) || length < 1) discontinuity()
    if (clock) moved = Math.round((steps.findLast((x) => x.behind * sampleRate <= count * clock.rate)?.moved || 0) * sampleRate / clock.rate)
    else {
      const apart = sample(timestamp) - head - count - moved
      if (!(Math.abs(apart) <= hole * sampleRate)) discontinuity()
      if (Math.abs(apart) > slack * sampleRate) moved += apart
    }
    const pos = head + count + moved, left = Math.max(floor, pos), right = Math.min(limit, pos + length)
    count += length
    if (right <= left) continue
    if (left - cursor > hole * sampleRate) discontinuity()
    for (let c = 0; c < numberOfChannels; c++) {
      const data = buffer.getChannelData(c).subarray(left - pos, right - pos)
      if (data.length !== right - left) discontinuity()
      for (let i = 0; i < data.length; i++)
        if (!Number.isFinite(data[i])) throw Error('音轨含有无效采样，未保存。')
      sound.copyToChannel(data, c, left)
    }
    cursor = right
  }
  signal.throwIfAborted()
  if (!sound || limit - cursor > hole * sound.sampleRate) discontinuity()
  if (encode && !(await aacMode(sound.numberOfChannels))) throw Error(noAAC)
  return sound
}

export async function soundForRecognition(item, signal) {
  return readSound(item.blob, signal, async input => {
    const visual = item.kind === 'video' ? await input.getPrimaryVideoTrack() : null
    const range = await soundRange(input, signal, visual ? null : item.blob)
    const origin = visual ? await visual.getFirstTimestamp() : range.start
    const length = (visual ? await visual.computeDuration() : range.end) - origin
    if (!Number.isFinite(length) || length < 1 || length > 180.001)
      throw Error('提取文案支持 1 秒至 3 分钟的素材。太长时，请先在手机相册里截短再导入。')
    return decodeSound(input, origin, length, signal, false, undefined, range)
  })
}

async function voiceTrack(blob, seconds, signal) {
  await checkWave(blob, signal)
  const mix = new OfflineAudioContext(2, Math.round(48000 * seconds), 48000)
  const src = mix.createBufferSource()
  const data = await blob.arrayBuffer()
  signal.throwIfAborted()
  src.buffer = await mix.decodeAudioData(data)
  signal.throwIfAborted()
  if (src.buffer.duration > seconds + 0.001)
    throw Error('配音比成片长，请修改时长或重新配音。')
  const gain = mix.createGain()
  let peak = 0
  for (let i = 0; i < src.buffer.numberOfChannels; i++) {
    for (const v of src.buffer.getChannelData(i)) {
      if (!Number.isFinite(v)) throw Error('配音含有无效采样，未保存。')
      peak = Math.max(peak, Math.abs(v))
    }
  }
  gain.gain.value = Math.min(6, 0.85 / Math.max(peak, 0.001))
  src.connect(gain)
  gain.connect(mix.destination)
  src.start()
  return mix.startRendering()
}

// Check the complete mix, not each individual cut. A selected pause or one
// silent channel is valid. Do not stop scanning after finding the first signal.
function hasSound(buffer, start = 0, end = buffer.length) {
  let heard = false
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel)
    for (let i = start; i < end; i++) {
      if (!Number.isFinite(samples[i])) throw Error('音轨含有无效采样，未保存。')
      if (samples[i] !== 0) heard = true
    }
  }
  return heard
}

// The delivery track is AAC-LC on a 48 kHz clock. Keep the original WAV
// unchanged, even when the platform's implicit resampler would flush fewer
// than the needed samples.
const aacRate = 48000, aacPacket = 1024
const noAAC = '此浏览器不支持所需的 AAC 编码。请换用支持的设备，或自行选择无声。'
// Ask about the configuration the encoder will really receive. Prefer a
// constant rate. Either way encodeAAC() judges what the encoder delivers.
async function aacMode(channels) {
  for (const bitrateMode of ['constant', 'variable'])
    if (await canEncodeAudio('aac', {
      sampleRate: aacRate, numberOfChannels: channels, bitrate: audioRate, bitrateMode,
    })) return bitrateMode
}

async function encodeAAC(sound, frames, signal) {
  const length = frames * (aacRate / fps)
  const bitrateMode = await aacMode(sound.numberOfChannels)
  signal.throwIfAborted()
  if (!bitrateMode) throw Error(noAAC)
  if (sound.sampleRate !== aacRate) {
    const mix = new OfflineAudioContext(sound.numberOfChannels, length, aacRate)
    const source = mix.createBufferSource()
    source.buffer = sound
    source.connect(mix.destination)
    source.start()
    sound = await mix.startRendering()
    signal.throwIfAborted()
  }
  if (sound.length !== length || sound.sampleRate !== aacRate)
    throw Error('音轨采样时长不符，未保存。')

  const channels = sound.numberOfChannels
  const audio = aacTimeline(await aacPackets(sound, bitrateMode, signal), length, channels)
  // Platform encoders need not hold a constant rate. They spend fewer bits
  // on quiet or simple sound and more on dense sound, so the mean of one
  // film also depends on its content. A film that reaches the rate shows
  // that the encoder honours it. Otherwise measure the same configuration
  // on noise, which no encoder can describe in few bits.
  if (!aacReaches(audio) && !aacReaches(aacTimeline(
    await aacPackets(aacProbe(channels), bitrateMode, signal), aacRate, channels)))
    throw Error('本机音频编码未达到 192 kbps，未保存。')
  return audio
}

// One second of independent noise in every channel, the same on every run.
function aacProbe(channels) {
  const sound = new AudioBuffer({ length: aacRate, sampleRate: aacRate, numberOfChannels: channels })
  let seed = 1
  for (let c = 0; c < channels; c++) {
    const data = sound.getChannelData(c)
    for (let i = 0, y = 0; i < data.length; i++) {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0
      data[i] = y += .2 * (seed / 2 ** 31 - y)
    }
  }
  return sound
}

// Capture one sound through the device encoder, including the encoder
// flush. The discard target stores no media. At 192 kbps a minute of
// encoded data is about 1.44 MB.
async function aacPackets(sound, bitrateMode, signal) {
  const packets = []
  const encoder = new AudioBufferSource({
    codec: 'aac', bitrate: audioRate, bitrateMode,
    onEncodedPacket(packet, meta) { packets.push({ packet, meta }) },
  })
  const stage = new Output({
    format: new Mp4OutputFormat({ fastStart: false }), target: new NullTarget(),
  })
  stage.addAudioTrack(encoder)
  let cancellation
  const cancel = () => { cancellation ??= stage.cancel().catch(() => {}) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await stage.start()
    signal.throwIfAborted()
    await encoder.add(sound)
    signal.throwIfAborted()
    encoder.close()
    await stage.finalize()
    signal.throwIfAborted()
  } catch (err) {
    cancel()
    await cancellation
    signal.throwIfAborted()
    throw err
  } finally {
    signal.removeEventListener('abort', cancel)
  }
  return packets
}

// Never assume a fixed AAC encoder delay across devices. The encoder
// wrapper measures it and starts the first packet that far before zero, so
// the MP4 edit list presents the first source sample at time zero. A start
// at zero means the delay could not be measured.
function aacTimeline(packets, length, channels) {
  const config = packets[0]?.meta?.decoderConfig
  const desc = config?.description
  const head = ArrayBuffer.isView(desc)
    ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength) : new Uint8Array(desc)
  // AudioSpecificConfig: AAC-LC, 48 kHz, this channel layout, 1024 samples
  // in every access unit and no dependence on a core coder.
  if (config?.codec !== 'mp4a.40.2' || config.sampleRate !== aacRate ||
      config.numberOfChannels !== channels || head.length < 2 ||
      head[0] !== 0x11 || head[1] >> 7 !== 1 ||
      [0, 1, 2, 3, 4, 5, 6, 8][(head[1] >> 3) & 15] !== channels || head[1] & 6)
    throw Error('AAC 音频起始信息异常，未保存。')
  const skip = -Math.round(packets[0].packet.timestamp * aacRate)
  if (!Number.isSafeInteger(skip) || skip < aacPacket || skip > 4 * aacPacket)
    throw Error('无法确认本机 AAC 编码的起始延迟，未保存。')
  const kept = []
  let pos = -skip, sourceBytes = 0, sourcePackets = 0
  for (const [i, entry] of packets.entries()) {
    const p = entry.packet, off = Math.round(p.timestamp * aacRate) - pos
    // Safari counts anew from each block of sound that it is given, which puts its times off by
    // less than one packet. The packets follow each other all the same, so they are counted.
    // One raw_data_block holds at most 6144 bits for each channel.
    if (Math.abs(off) >= aacPacket ||
        Math.round(p.duration * aacRate) !== aacPacket ||
        !p.byteLength || p.byteLength > 768 * channels ||
        (i && entry.meta?.decoderConfig))
      throw Error('AAC 音轨时间或格式不连续，未保存。')
    // Packets from the encoder flush that begin at or after the end hold
    // nothing of the source.
    if (pos < length) {
      // Shorten only the last packet's presentation. Keep its encoded
      // payload and the negative start that signals the encoder delay.
      const last = pos + aacPacket > length
      kept.push(off || last ? { ...entry, packet: p.clone({ ...(off ? { timestamp: pos / aacRate } : {}),
        ...(last ? { duration: (length - pos) / aacRate } : {}) }) } : entry)
      // A packet that ends by time zero holds only the encoder's priming.
      if (pos + aacPacket > 0) {
        sourceBytes += p.byteLength
        sourcePackets++
      }
    }
    pos += aacPacket
  }
  if (pos < length) throw Error('AAC 音轨未覆盖成片结尾，未保存。')
  if (packets.length - kept.length > 16)
    throw Error('AAC 音轨结尾多出过多数据，未保存。')
  return {
    packets: kept, length, skip, padding: kept.length * aacPacket - skip - length,
    sourceBytes, sourcePackets,
  }
}

// Judge the packets that carry source sound. An encoder may fill its
// priming packets or leave them nearly empty, and neither says what it
// spends on sound. The mean may fall five percent short of 192 kbps, the
// lower bound of the delivery check. The size limit of a packet bounds it
// from above.
const aacReaches = ({ sourceBytes, sourcePackets }) =>
  sourceBytes * 8 * aacRate * 20 >= audioRate * sourcePackets * aacPacket * 19

async function writeAAC(track, audio, signal) {
  for (const { packet, meta } of audio.packets) {
    signal.throwIfAborted()
    await track.add(packet, meta)
  }
  track.close()
}

async function verifyAudio(track, audio, signal) {
  if (!track || await track.getCodec() !== 'aac')
    throw Error('成片缺少所选的 AAC 音轨，未保存。')
  const { packets, length, skip, padding } = audio
  let index = 0
  for await (const packet of new EncodedPacketSink(track).packets()) {
    signal.throwIfAborted()
    const expected = packets[index++]?.packet
    if (!expected || Math.round(packet.timestamp * aacRate) !== Math.round(expected.timestamp * aacRate) ||
        Math.round(packet.duration * aacRate) !== Math.round(expected.duration * aacRate) ||
        packet.byteLength !== expected.byteLength ||
        !packet.data.every((value, i) => value === expected.data[i]))
      throw Error('成片音频包或时间信息不一致，未保存。')
  }
  if (index !== packets.length || Math.round(await track.computeDuration() * aacRate) !== length)
    throw Error('成片音轨时长不符，未保存。')
  if (!(await track.canDecode()))
    throw Error('此设备无法解码并回读成片的 AAC 音轨，未保存。')
  signal.throwIfAborted()
  // Some decoders expose the encoder delay and the whole last packet. Only
  // credit sound inside the requested presentation, and allow just the
  // known codec padding.
  let covered = 0, heard = false
  for await (const { timestamp, buffer } of new AudioBufferSink(track).buffers()) {
    signal.throwIfAborted()
    const start = Math.round(timestamp * aacRate), end = start + buffer.length
    if (buffer.sampleRate !== aacRate || !Number.isSafeInteger(start) ||
        (covered ? start !== covered : start < -skip || start > 0) || end > length + padding)
      throw Error('成片音轨时间不连续或长度异常，未保存。')
    if (hasSound(buffer, Math.max(0, -start), Math.min(buffer.length, length - start))) heard = true
    covered = end
  }
  if (covered < length) throw Error('成片音轨不完整，未保存。')
  if (!heard) throw Error('成片回读时未检测到声音，未保存。')
}

function interleave(pcm, signal) {
  const channels = pcm.numberOfChannels
  if (channels === 1) return pcm.getChannelData(0)
  const samples = new Float32Array(pcm.length * channels)
  for (let i = 0; i < channels; i++) {
    signal?.throwIfAborted()
    const data = pcm.getChannelData(i)
    for (let j = 0; j < pcm.length; j++) samples[j * channels + i] = data[j]
  }
  return samples
}
// The samples of a sound of any form that the browser can read.
export async function samplesOf(blob) {
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer()).catch(() => { throw Error('这段声音无法读取，没有保存。') })
  return { samples: interleave(sound), rate: sound.sampleRate, channels: sound.numberOfChannels }
}

// With fit the range ends where the sound does: in a short film it may stop a little
// before the last picture.
// fit takes what is there when the sound is shorter than asked for. invented is a film of somebody
// whom AI has drawn on purpose, so that its mark is no surprise.
export async function extractWave(file, begin, length, signal, wave, fit = false, invented = false) {
  return readSound(file, signal, async input => {
    if (!invented && await markedMovie(input)) throw Error(markedTrack)
    signal.throwIfAborted()
    const video = await input.getPrimaryVideoTrack()
    if (!video) throw Error('缺少视频轨道')
    const range = await soundRange(input, signal)
    const offset = (await video.getFirstTimestamp()) + begin
    if (offset + length > range.end + 0.05) {
      if (!fit || range.end - offset < .1) throw Error('声音比选择的范围短，请调整起点或时长')
      length = range.end - offset
    }
    const pcm = await decodeSound(input, offset, length, signal, false, undefined, range)
    signal.throwIfAborted()
    return wave(interleave(pcm, signal), pcm.sampleRate, pcm.numberOfChannels)
  })
}
function segments(cuts, script, count, font) {
  if (!cuts) return null
  const rows = script.split('\n')
  if (
    !Array.isArray(cuts) ||
    cuts.length !== rows.length ||
    !cuts.length ||
    cuts.length > 150
  )
    throw Error(uneven)
  let last = 0,
    total = 0
  const items = cuts.map(({ start, end }, i) => {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < last ||
      end <= start ||
      (!rows[i].trim() && !(font === 'off' && cuts.length === 1))
    )
      throw Error('请核对字幕时间范围和内容')
    last = end
    const from = total
    total += end - start
    return { start, end, from, to: total, text: rows[i].trim() }
  })
  if (total !== count || count < 30 || count > 1800)
    throw Error('片段与成片长度不一致，请重新导入字幕')
  return items
}
async function cutAudio(movie, origin, timeline, count, signal) {
  const range = await soundRange(movie, signal)
  let result
  for (const c of timeline) {
    const audio = await decodeSound(
      movie,
      origin + c.start / fps,
      (c.end - c.start) / fps,
      signal,
      true,
      c,
      range,
    )
    const { sampleRate, numberOfChannels } = audio
    if (!result) {
      const length = Math.round(count * sampleRate / fps)
      checkMix(length, sampleRate, numberOfChannels)
      result = new AudioBuffer({ length, sampleRate, numberOfChannels })
    }
    if (sampleRate !== result.sampleRate || numberOfChannels !== result.numberOfChannels)
      throw Error('片段的音轨采样率或声道数不一致，未保存。')
    for (let i = 0; i < numberOfChannels; i++)
      result.copyToChannel(
        audio.getChannelData(i),
        i,
        Math.round((c.from * sampleRate) / fps),
      )
  }
  return result
}
function makeCaptions(script, ctx, width, seconds, sound, font, place, cuts, visual) {
  // In a speaking clip from before December 27, 2026, of somebody who sits, the lower place is on
  // the chest: below it lie the hands. Newer ones say their posture and leave room below the hands.
  if (visual?.talk && !visual.pose && !(visual.created > Date.UTC(2026, 11, 27, 14)) && !['high', 'middle'].includes(place)) place = 'chest'
  // It also knows when each part of its line is heard, for as many rows as it has parts.
  const rows = script.split('\n').filter((x) => x.trim()), parts = !cuts && visual?.talk && visual.parts
  if (parts?.length === rows.length) {
    const painters = rows.map((row, i) =>
      captions(row, ctx, width, Math.max(.5, (parts[i + 1]?.start ?? seconds) - parts[i].start), null, font, place))
    return (t) => {
      const i = Math.max(0, parts.findLastIndex((part) => t >= part.start))
      painters[i](Math.max(0, t - parts[i].start))
    }
  }
  if (!cuts) return captions(script, ctx, width, seconds, sound, font, place)
  const painters = cuts.map((c) =>
    captions(c.text, ctx, width, (c.to - c.from) / fps, null, font, place),
  )
  return (t) => {
    const i = cuts.findIndex((c) => Math.round(t * fps) < c.to)
    painters[i](t - cuts[i].from / fps)
  }
}
// A single clock: users play the verified WAV. The MP4 supplies pictures
// only. Read a small window, never decoded canvases for the whole movie.
export async function reviewFrames(job, canvas, player, signal, fail) {
  signal.throwIfAborted()
  const count = Math.round(Number(job.recipe?.seconds) * fps)
  const check = (ok) => {
    if (!ok) throw Error('画面与母带不匹配，已停止回看。')
  }
  check(Number.isInteger(count) && count >= fps && count <= 60 * fps)
  const input = open(job.blob)
  const ahead = 3
  let current, animation
  const stop = () => {
    cancelAnimationFrame(animation)
    const old = current
    current = null
    input.dispose()
    old?.frames.return().catch(() => {})
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    const video = await input.getPrimaryVideoTrack()
    check(video)
    const width = await video.getDisplayWidth(), height = await video.getDisplayHeight()
    check((width === 1920 && height === 1080) || (width === 1080 && height === 1920))
    const stats = await video.computePacketStats()
    check(stats.packetCount === count && Math.abs(stats.averagePacketRate - fps) <= .01 &&
      Math.abs(await video.getFirstTimestamp()) <= .00001 &&
      Math.abs(await video.computeDuration() - count / fps) <= .00001)
    const tag = await movieTag(input)
    check(tag === undefined || (typeof tag === 'string' && await markedMovie(input)))
    const data = new DataView(await job.master.slice(0, 44).arrayBuffer())
    await verifyMasterTag(job.master, data.getUint32(40, true), tag).catch(() => check(false))
    signal.throwIfAborted()
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { alpha: false })
    check(ctx)
    const target = () => Math.min(count - 1, Math.floor(player.currentTime * fps))
    const paint = (index, picture) => {
      ctx.drawImage(picture, 0, 0)
      canvas.dataset.frame = String(index)
    }
    const fill = async (run) => {
      if (run.reading) return
      run.reading = true
      try {
        while (run === current && run.queue.length < ahead && run.next < count) {
          const { value } = await run.frames.next()
          if (run !== current) return
          check(value && value.canvas.width === width && value.canvas.height === height &&
            Math.abs(value.timestamp - run.next / fps) <= .00001)
          run.queue.push({ index: run.next++, picture: value.canvas })
        }
        if (run === current && run.next === count) await run.frames.return()
      } catch (err) {
        if (run === current) throw err
      } finally {
        run.reading = false
      }
    }
    const tick = () => {
      cancelAnimationFrame(animation)
      const run = current
      if (!run || player.seeking) return
      const wanted = target()
      // Seeking may start while another seek is still decoding.
      if (wanted < run.shown) return seek()
      while (run.queue.length && run.queue[0].index <= wanted) {
        const { index, picture } = run.queue.shift()
        paint(index, picture)
        run.shown = index
      }
      if (wanted - run.shown > 1)
        return fail(Error('画面解码跟不上声音，已停止同步回看。'))
      if (run.next < count) fill(run).catch(fail)
      if (!player.paused || wanted > run.shown) animation = requestAnimationFrame(tick)
    }
    const reset = async () => {
      const next = target()
      const times = Array.from({ length: count - next }, (_, i) => (next + i + .5) / fps)
      const run = {
        frames: new CanvasSink(video, { poolSize: ahead }).canvasesAtTimestamps(times),
        next, shown: next - 1, queue: [],
      }
      current = run
      await fill(run)
      if (current === run) tick()
    }
    const discard = () => {
      cancelAnimationFrame(animation)
      const old = current
      current = null
      old?.frames.return().catch(() => {})
    }
    const seek = () => {
      discard()
      if (!signal.aborted) reset().catch(fail)
    }
    await reset()
    signal.throwIfAborted()
    player.addEventListener('seeking', discard, { signal })
    player.addEventListener('seeked', seek, { signal })
    for (const event of ['playing', 'pause', 'ended'])
      player.addEventListener(event, tick, { signal })
  } catch (err) {
    if (!signal.aborted) {
      signal.removeEventListener('abort', stop)
      stop()
    }
    throw err
  }
}

// The times of the pictures that a film takes from its source.
const moments = (timeline, count, origin) => (timeline || [{ start: 0, end: count }]).flatMap(({ start, end }) =>
  Array.from({ length: end - start }, (_, i) => origin + (start + i + 0.5) / fps))
// What a scene behind a person has to see before it begins: pictures from all over the film, and
// the first ones backwards, so that it is sure of the person when the film starts. Single pictures need no start.
async function prepare(scene, track, times, single) {
  const size = { width: await track.getDisplayWidth(), height: await track.getDisplayHeight() }, small = size.width > size.height ? { width: 960 } : { height: 960 }
  await scene.start(size, () => new CanvasSink(track, { ...small, poolSize: 1 }).canvasesAtTimestamps(
    Array.from({ length: 12 }, (_, i) => times[Math.floor((i + .5) * times.length / 12)])), single ? undefined : async () => {
    const first = []
    for await (const picture of new CanvasSink(track, small).canvasesAtTimestamps(times.slice(0, 9))) first.unshift(picture)
    return first
  })
}
// A film's first picture before anything is written on it. The page keeps it while looks are tried.
// d holds the settings of a draft and, as scene, the room behind the person.
export async function opening(visual, d) {
  const { scene } = d, portrait = d.orientation === 'portrait'
  const canvas = document.createElement('canvas')
  const w = (canvas.width = portrait ? 1080 : 1920),
    h = (canvas.height = portrait ? 1920 : 1080)
  const ctx = canvas.getContext('2d')
  let input, picture
  try {
    if (visual.kind === 'video') {
      input = open(visual.blob)
      const video = await input.getPrimaryVideoTrack()
      if (scene) await prepare(scene, video, moments(d.cuts, Math.round(+d.seconds * fps), await video.getFirstTimestamp()))
      const frame = await new CanvasSink(video).getCanvas(
        (await video.getFirstTimestamp()) +
          ((d.cuts?.[0]?.start || 0) + 0.5) / fps,
      )
      picture = frame?.canvas
    } else picture = await createImageBitmap(visual.blob)
    if (!picture) throw Error('无法读取首帧')
    if (scene) {
      const own = picture
      if (!input) await scene.start(own, () => [{ canvas: own }])
      picture = await scene.compose(own) // as large as the film
      own.close?.()
    }
    const scale = Math.min(w / picture.width, h / picture.height),
      pw = scale * picture.width,
      ph = scale * picture.height
    ctx.fillStyle = '#171522'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(picture, (w - pw) / 2, (h - ph) / 2, pw, ph)
    return { canvas, picture: { width: picture.width, height: picture.height }, marked: await (input ? markedMovie(input) : markedPicture(visual.blob)) }
  } finally {
    input?.dispose()
    picture?.close?.()
  }
}
// d holds the settings of a draft, as audio and song the records of the sounds that are chosen, and as scene the room.
export async function preview(visual, d, first) {
  const { canvas, picture, marked } = first || await opening(visual, d), { width, height } = canvas
  const ctx = canvas.getContext('2d')
  if (d.font !== 'off' || looked(d)) { // otherwise nothing is written, and the text need not fit the cuts
    const script = d.script.trim(), cuts = segments(d.cuts, script, Math.round(+d.seconds * fps), d.font)
    ctx.font = 'bold 56px sans-serif'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 10
    ctx.strokeStyle = '#090914'
    makeCaptions(script, ctx, width, +d.seconds, null, plainly(d.font), d.place, cuts, visual)(0)
    if (looked(d)) (await dressed(ctx, { ...d, script, cuts, visual, source: d.scene ? undefined : visual, seconds: +d.seconds }))(0, picture, true)
  }
  const made = marked || visual.design || await soundByAI(d.audio, visual) || await soundByAI(d.song)
  if (made || d.ai || d.scene) drawMark(ctx, width, height, markWords(made, d.ai, d.scene))
  return canvas
}
// The looks and the title are drawn by look.js. A film without them never loads it.
const looked = ({ font, title }) => !!title?.trim() || (!!font && !['white', 'yellow', 'panel', 'off'].includes(font))
const plainly = (font) => looked({ font }) ? 'off' : font
const dressed = async (ctx, film) => (await import('./look.js')).dress(ctx, film)
// The words in the corner name what AI has made: picture or voice, only the room, or only the text.
export const markWords = (made, text, scene) => made || (text && scene) ? 'AI 生成合成' : scene ? 'AI 合成背景' : '文案由 AI 生成'
// A sound that was imported by an earlier version may carry a mark that this version did not know.
const soundByAI = async (sound, visual) => !!sound && sound !== visual && !!(sound.synthetic || sound.design || await markedSound(sound.blob))

// Weight subtitle boundaries by voiced 20 ms windows. This is an estimate, not speech recognition.
function captions(text, ctx, width, seconds, sound, font, place) {
  if (font === 'off') return () => {}

  const lines = []
  let line = ''
  for (const char of text) {
    if (char === '\n' || ctx.measureText(line + char).width > width * 0.87) {
      if (line.trim()) lines.push(line.trim())
      line = ''
    }
    if (char !== '\n') line += char
  }
  if (line.trim()) lines.push(line.trim())
  const pages = []
  for (let i = 0; i < lines.length; i += 2) pages.push(lines.slice(i, i + 2))
  if (pages.length > Math.max(1, seconds * 2))
    throw Error('文案过长，请增加时长或精简字幕。')
  const ticks = Math.ceil(seconds * 50),
    weights = new Float64Array(ticks)
  let total = 0
  for (let i = 0; i < ticks; i++) {
    let voiced = !sound
    if (sound) {
      const samples = sound.getChannelData(0),
        step = sound.sampleRate / 50
      for (let j = Math.floor(i * step); j < (i + 1) * step; j += 4)
        if (Math.abs(samples[j]) > 0.012) {
          voiced = true
          break
        }
    }
    if (voiced) total++
    weights[i] = total
  }
  return (t) => {
    const k = Math.min(ticks - 1, Math.floor(t * 50))
    const ratio = total ? Math.max(0, weights[k] - 0.5) / total : t / seconds
    const page =
      pages[Math.min(pages.length - 1, Math.floor(ratio * pages.length))]
    page.forEach((s, i) => {
      const y =
        ctx.canvas.height *
          (place === 'high' ? 0.24 : place === 'middle' ? 0.54 : place === 'chest' ? 0.63 : place === 'auto' ? (width > ctx.canvas.height ? 0.92 : 0.745) : 0.82) -
        (page.length - i - 1) * 75
      if (font === 'panel') {
        ctx.fillStyle = '#111018cb'
        const w = ctx.measureText(s).width + 40
        ctx.fillRect(width / 2 - w / 2, y - 56, w, 74)
      }
      ctx.fillStyle = font === 'yellow' ? '#ffdc43' : 'white'
      ctx.strokeText(s, width / 2, y)
      ctx.fillText(s, width / 2, y)
    })
  }
}
// Whether this browser can write the films of this app, with and without sound.
export async function canExport() {
  const size = { width: 1080, height: 1920, frameRate: fps, bitrate: videoRate }
  return { video: await canEncodeVideo('avc', size), sound: !!(await aacMode(1)) }
}
export async function render({
  generated = false,
  visual,
  audio,
  wave,
  portrait,
  seconds,
  script,
  font,
  place,
  cuts,
  signal,
  update,
  scene, // a room behind the person, from cutout.js
  title,
  titleTime,
  tune, // music, as music.js takes it
  listen, // only the sound is wanted
}) {
  signal.throwIfAborted()
  const count = Math.round(seconds * fps)
  const timeline = segments(cuts, script, count, font)
  if (!Number.isSafeInteger(count) || count < fps || count > fps * 60)
    throw Error('成片时长应为 1 至 60 秒。')
  // Imported cut durations are rounded to four decimal places in the editor.
  seconds = count / fps
  // Whether picture, voice or music come from AI. Otherwise it was the text or the room.
  const text = generated
  let made = !!visual.design || await soundByAI(audio, visual) || await soundByAI(tune)
  generated ||= made || !!scene
  const width = portrait ? 1080 : 1920,
    height = portrait ? 1920 : 1080
  const avc = { bitrate: videoRate }
  if (window.ArtIPSpeech) avc.fullCodecString = 'avc1.4d0028'
  if (!(await canEncodeVideo('avc', { width, height, frameRate: fps, ...avc })))
    throw Error('此浏览器无法编码 1080p H.264，请换用支持的设备。')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.font = 'bold 56px sans-serif'
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 10
  ctx.strokeStyle = '#090914'
  ctx.imageSmoothingQuality = 'high'
  let movie,
    source,
    still,
    frames,
    output,
    cancellation,
    finished = false,
    native = '',
    delivered,
    origin = 0
  const cancelOutput = () => {
    if (output && !finished) cancellation ??= output.cancel().catch(() => {})
  }
  const disposeInputs = () => {
    movie?.dispose()
    if (source && source !== movie) source.dispose()
    movie = source = null
  }
  const abort = () => {
    cancelOutput()
    // Wake packet iterators even if decoding has not yielded its first buffer.
    disposeInputs()
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    signal.throwIfAborted()
    if (visual.kind === 'video') {
      movie = open(visual.blob)
      // A speaking clip was made to its voice. No other generated clip has sound of its own.
      if (audio === visual && visual.design && !visual.talk) throw Error(markedTrack)
      if (await markedMovie(movie)) made = generated = true
      signal.throwIfAborted()
      const track = await movie.getPrimaryVideoTrack()
      if (!track) throw Error('无法读取原视频画面')
      // What the model delivered is named beside the size of the export.
      if (visual.design) {
        const size = (await track.getDisplayWidth()) + ' × ' + (await track.getDisplayHeight())
        delivered = visual.native || size
        native = ' · 模型画面 ' + (/^\d+ × \d+(?: · [\d.]+ fps)?/.exec(delivered)?.[0] || size)
      }
      origin = await track.getFirstTimestamp()
      const duration = (await track.computeDuration()) - origin
      if (duration + 0.001 < (timeline ? timeline.at(-1).end / fps : seconds))
        throw Error(
          '画面长 ' + duration.toFixed(2) + ' 秒，请缩短生成时长或更换画面。',
        )
      // Phones often record 25 to 29 pictures a second. The film shows the one that is due
      // at each of its own times, some of them twice, and says so.
      const { averagePacketRate: rate } = await track.computePacketStats(180)
      if (!visual.design && rate < 29.5) native = ' · 原片 ' + +rate.toFixed(1) + ' fps'
      const times = moments(timeline, count, origin)
      if (scene) await prepare(scene, track, times)
      signal.throwIfAborted()
      frames = new CanvasSink(track, { poolSize: 3 }).canvasesAtTimestamps(
        times,
      )
    } else {
      if (await markedPicture(visual.blob)) made = generated = true
      signal.throwIfAborted()
      still = await createImageBitmap(visual.blob)
      await scene?.start(still, () => [{ canvas: still }])
    }
    signal.throwIfAborted()
    let recording
    if (audio && audio !== visual && !audio.synthetic) {
      await checkWave(audio.blob, signal)
      signal.throwIfAborted()
      source = open(audio.blob)
      recording = await soundRange(source, signal, audio.blob)
    }
    signal.throwIfAborted()
    const speech =
      timeline && audio === visual
        ? await cutAudio(movie, origin, timeline, count, signal)
        : audio?.synthetic
          ? await voiceTrack(audio.blob, seconds, signal)
          : audio
            ? await decodeSound(
                audio === visual ? movie : source,
                audio === visual ? origin : null,
                seconds,
                signal,
                true,
                undefined,
                recording,
              )
            : null
    signal.throwIfAborted()
    const tag = generated ? provenance() : undefined
    let master = null
    if (audio && !speech) throw Error('无法取得所选音轨，未保存。')
    const sound = tune ? await (await import('./music.js')).mix({ ...tune, speech, seconds, signal }) : speech
    if (sound) {
      const { sampleRate, numberOfChannels, length } = sound
      checkMix(length, sampleRate, numberOfChannels)
      if (length !== Math.round(count * sampleRate / fps))
        throw Error('音轨与成片时长不一致，未保存。')
      if (!hasSound(sound))
        throw Error('所选范围内没有声音，请调整时长、另选音轨或明确选择无声。')
      // Snapshot the exact post-cut, post-gain PCM before handing it to AAC.
      // Return the pair only after the complete video has passed readback.
      if (typeof wave !== 'function') throw Error('无法生成无损母带，未保存。')
      master = wave(interleave(sound, signal), sampleRate, numberOfChannels, generated, tag)
      signal.throwIfAborted()
      await verifyMasterTag(master, length * numberOfChannels * 4, tag)
      signal.throwIfAborted()
    }
    if (listen) return { master }
    // Another voice has other times. Without one the subtitles go with the lips.
    const lips = audio && audio !== visual ? { talk: visual.talk, pose: visual.pose, created: visual.created } : visual
    const drawText = makeCaptions(
      script,
      ctx,
      width,
      seconds,
      speech,
      plainly(font),
      place,
      timeline,
      lips,
    )
    const dress = looked({ font, title }) && await dressed(ctx, { font, title, titleTime, place, script, cuts: timeline, visual: lips, source: scene ? undefined : visual, seconds, sound: speech })
    signal.throwIfAborted()
    output = new Output({
      format: new Mp4OutputFormat(generated ? { metadataFormat: 'mdta' } : {}),
      target: new BufferTarget(),
    })
    // A film of a generated picture must not come back as own footage either.
    if (visual.design) delivered ||= still.width + ' × ' + still.height
    if (generated) output.setMetadataTags({ raw: { AIGC: tag, ...(delivered ? { 'ArtIP.generated': delivered } : {}) } })
    const vid = new CanvasSource(canvas, { codec: 'avc', ...avc, onEncodedPacket: nameRange })
    output.addVideoTrack(vid, { frameRate: fps })
    let music
    if (sound) {
      music = new EncodedAudioPacketSource('aac')
      output.addAudioTrack(music)
    }
    const encoded = sound && await encodeAAC(sound, count, signal)
    signal.throwIfAborted()
    await output.start()
    signal.throwIfAborted()
    // A scene puts the next picture together while the present one is encoded.
    const fixed = scene && still ? await scene.compose(still) : still
    const take = async () => {
      const picture = fixed || (await frames.next()).value?.canvas
      return scene && !fixed && picture ? scene.compose(picture) : picture
    }
    const ahead = () => {
      const next = take()
      next.catch(() => {}) // said when it is its turn
      return next
    }
    // Both tracks must advance together to respect muxer backpressure.
    async function writeVideo() {
      let coming = scene && ahead()
      for (let i = 0; i < count; i++) {
        signal.throwIfAborted()
        const picture = await (coming || take())
        signal.throwIfAborted()
        if (!picture) throw Error('解码失败，请检查视频文件是否完整')
        const scale = Math.min(width / picture.width, height / picture.height)
        const w = picture.width * scale,
          h = picture.height * scale
        ctx.fillStyle = '#171522'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h)
        coming = scene && i + 1 < count && ahead()
        ctx.fillStyle = 'white'
        drawText(i / fps)
        if (dress) dress(i / fps, picture)
        if (generated) drawMark(ctx, width, height, markWords(made, text, scene))
        await vid.add(i / fps, 1 / fps)
        signal.throwIfAborted()
        update((i + 1) / count)
      }
      vid.close()
    }
    await Promise.all([
      writeVideo(),
      music && writeAAC(music, encoded, signal),
    ])
    signal.throwIfAborted()
    await output.finalize()
    finished = true
    signal.throwIfAborted()

    const blob = new Blob([output.target.buffer], { type: 'video/mp4' })
    const check = open(blob)
    const stopRead = () => check.dispose()
    signal.addEventListener('abort', stopRead, { once: true })
    try {
      // Input detection tolerates third-party labels. Our own output must
      // carry this export's exact tag, or omit it entirely for plain edits.
      if (await movieTag(check) !== tag)
        throw Error('成片的生成合成标识与本次导出不符，未保存。')
      signal.throwIfAborted()
      const video = await check.getPrimaryVideoTrack()
      if (!video) throw Error('成片缺少画面，未保存。')
      const stats = await video.computePacketStats()
      if (
        (await video.getDisplayWidth()) !== width ||
        (await video.getDisplayHeight()) !== height ||
        stats.packetCount !== count ||
        !Number.isFinite(stats.averagePacketRate) ||
        Math.abs(stats.averagePacketRate - fps) > 0.01
      )
        throw Error('成片尺寸或帧率异常，未保存。')
      let metrics =
        width +
        ' × ' +
        height +
        ' · ' +
        fps +
        ' fps · ' +
        Number(seconds.toFixed(2)) +
        ' 秒' +
        native
      signal.throwIfAborted()
      const track = await check.getPrimaryAudioTrack()
      if (sound) {
        await verifyAudio(track, encoded, signal)
        metrics += ' · AAC ' + audioRate / 1000 + ' kbps'
      } else if (track) throw Error('无声作品出现了音轨，未保存。')
      signal.throwIfAborted()
      return { blob, metrics, master, generated }
    } catch (err) {
      signal.throwIfAborted()
      throw Error('成片回读未通过。' + trouble(err))
    } finally {
      signal.removeEventListener('abort', stopRead)
      if (!signal.aborted) stopRead()
    }
  } catch (err) {
    signal.throwIfAborted()
    throw err
  } finally {
    signal.removeEventListener('abort', abort)
    cancelOutput()
    await cancellation
    try {
      await frames?.return()
    } finally {
      still?.close()
      disposeInputs()
    }
  }
}

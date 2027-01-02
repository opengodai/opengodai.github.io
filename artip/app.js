import { review, severe, adopted, provenance, keptMark, textMark, markText, unmarked, another } from './policy.js'
import { keep, follow, agree, keepPlace, lastPlace } from './keep.js'
import { trouble, unreadable, uneven } from './trouble.js'
const $ = (id) => document.getElementById(id),
  version = '0.11.3',
  email = 'OpenGodAI@gmail.com'
const icons = {
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  ip: 'M7 3H5q-2 0-2 2v3m14-5h2q2 0 2 2v3M3 16v3q0 2 2 2h2m14-5v3q0 2-2 2h-2M9 9v2m6-2v2m-7 4q4 4 8 0',
  spark: 'M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3M19 2v6m-3-3h6',
  works: 'M6 3h12M4 7h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V9q0-2 2-2M10 11v6l5-3Z',
  plus: 'M5 12h14M12 5v14',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6 6 18',
  mail: 'M3 5h18v14H3ZM3 6l9 7 9-7',
  flag: 'M5 21V4m0 0h13l-3 4 3 4H5',
  refresh: 'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
  link: 'M9 15l6-6M7 11l-2 2a4 4 0 0 0 6 6l2-2m-2-10 2-2a4 4 0 0 1 6 6l-2 2',
  image:
    'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M4 17l5-5 4 4 3-3 5 5M16 8a1 1 0 1 0 .1 0',
  voice: 'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
  video: 'M5 5h9q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M16 10l6-4v12l-6-4',
  save: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  music: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
}
function el(tag, cls = '', ...children) {
  const e = document.createElement(tag)
  e.className = cls
  e.append(...children)
  return e
}
function icon(name) {
  const i = el('i')
  i.setAttribute('aria-hidden', 'true')
  i.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + icons[name] + '"/></svg>'
  return i
}
globalThis.artipReady = true // see start.js
$('offline').hidden = true
document
  .querySelectorAll('i[data-icon]')
  .forEach((i) => i.replaceWith(icon(i.dataset.icon)))
function on(e, fn) {
  e.onclick = async () => {
    e.disabled = true
    if (body.contains(e)) body.querySelector('.error')?.remove() // it was about the press before
    try {
      await fn()
    } catch (err) {
      // Whoever closes a sheet, or goes on to another, has stopped its work and needs no message.
      if (e.isConnected || err?.name !== 'AbortError') error(err)
    } finally {
      e.disabled = false
    }
  }
  return e
}
const button = (label, fn, cls = 'accent') => on(el('button', cls, label), fn)
const body = $('sheetBody'),
  sheet = $('sheet')
let cleanup, cancelSpeech,
  token = 0,
  timer
// It stands above an open sheet as well, and stays as long as it takes to read it.
function toast(t) {
  clearTimeout(timer)
  $('toast').textContent = t
  $('toast').hidden = false
  lift()
  timer = setTimeout(() => ($('toast').hidden = true), Math.max(3500, 1500 + 160 * t.length))
}
const lift = () => ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append($('toast'))
function error(e) {
  if (e.name === 'StaleDataError') hear() // the page shows what is true now
  const msg = trouble(e)
  if (!sheet.open) return toast(msg)
  body.querySelector('.error')?.remove()
  const p = el('p', 'error', msg), bar = body.querySelector('.do')
  // The bar of a long sheet lies over its lower edge. While it is there, it carries the message.
  ;(bar?.getBoundingClientRect().bottom > innerHeight / 2 ? bar : body).append(p)
  p.scrollIntoView({ block: 'nearest' })
}
function clearSheet() {
  token++
  document.querySelectorAll('video,audio').forEach((m) => m.pause())
  body.querySelectorAll('video,audio').forEach((m) => {
    m.removeAttribute('src')
    m.load()
  })
  cleanup?.()
  cleanup = null
  body.replaceChildren()
}
function close() {
  clearSheet()
  sheet.close()
  lift()
  settle()
  if (news) catchUp()
}
function show(title, ...items) {
  clearSheet()
  $('sheetTitle').textContent = title
  body.append(...items)
  if (!sheet.open) sheet.showModal()
  lift()
  sheet.scrollTop = 0
  settle()
  return token
}
sheet.oncancel = (e) => {
  if (e.target !== sheet) return
  e.preventDefault()
  close()
}
// A phone may close it without asking, when its button back is pressed twice.
sheet.onclose = () => { if (!sheet.open && body.firstChild) close() }
$('close').onclick = close
const ask = (title, text, fn) =>
  show(title, el('p', '', text), el('div', 'split', button('取消', close, 'cancel'), button('确认删除', fn, 'primary danger')))
const uid = () => crypto.randomUUID()
let db,
  records = [],
  active,
  tab = 'ip',
  urls = new Map(),
  drafts = new Map(),
  others = toneChannel('artip-records'),
  news = false, // from another tab
  blocked = false
const all = (kind) => records.filter((x) => x.kind === kind && !localToneRow(x)),
  get = (id) => records.find((x) => x.id === id),
  current = () => get(active),
  assets = (kind) => all(kind).filter((x) => x.role === active && !x.backdrop && !x.goods)
const types = {
  image: ['形象', '拍照'],
  voice: ['声音', '录音'],
  video: ['视频', '拍摄'],
  music: ['配乐'], // added where a film is finished
}
// What the page has cut out or taken itself is called 原声 1 or 形象 2. Earlier versions wrote the
// second and a time stamp into the name, and what AI makes has the model in it.
function freshName(what, role, n = 1) {
  while (records.some((x) => x.role === role && x.name === what + ' ' + n)) n++
  return what + ' ' + n
}
const ownName = (file, role) => { const [, what] = /^(形象|录音|跟拍)-\d{13}\.\w+$/.exec(file) || []; return what ? freshName(what, role) : file }
const nameOf = (x) => x.name.replace(/^(AI)?(形象|原声|录音|跟拍|生成|场景|视频|口播|配音)-.*?(\d{13})\.\w+$/, (_, ai, what, at) =>
  (ai ? 'AI ' : '') + (what === '生成' ? '形象' : what) + ' ' + new Date(+at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))
// A name that somebody gave needs an ending when the file is saved.
const fileName = (x) => /\.[a-z]\w{1,4}$/i.test(x.name) ? x.name : x.name + '.' + (/\/(?:x-)?(\w+)/.exec(x.blob.type)?.[1].replace(/^quicktime$/, 'mov').replace(/^mpeg$/, 'mp3').replace(/^wave$/, 'wav') || 'mp4')
// The rooms that can be put behind a person. The card for them is in backdrop.js.
const rooms = { studio: '创作工作室', tea: '茶室', garden: '庭院月窗', ink: '水墨屏风', plain: '素雅白墙' }
const roomName = (d) => rooms[d.backdrop] || (get(d.backdrop)?.backdrop ? '自己的图片' : '')
function dbOpen() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open('ArtIP', 1)
    q.onupgradeneeded = () =>
      q.result.createObjectStore('local', { keyPath: 'id' })
    q.onsuccess = () => {
      db = q.result
      db.onversionchange = () => db.close()
      resolve()
    }
    q.onerror = () => reject(q.error.name === 'VersionError' ? Error('ArtIP 已在别的页面更新，请刷新这个页面。') : q.error)
  })
}
// A guarded mutation runs synchronously in the read's success callback, while
// the same IndexedDB transaction still excludes writes from other windows.
function tx(mode, fn, mutate, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    let t
    try { t = db.transaction('local', mode) } catch (err) {
      // The browser has closed the library: Safari in the background, any browser when data were cleared.
      if (err.name !== 'InvalidStateError') throw err
      return dbOpen().then(() => tx(mode, fn, mutate, signal)).then(resolve, reject)
    }
    const store = t.objectStore('local')
    let result, failure
    const abort = (err) => {
      failure ??= err
      try { t.abort() } catch (err) {
        // A finished transaction may still have its completion event queued.
        if (err.name !== 'InvalidStateError') throw err
      }
    }
    const cancel = () => abort(signal.reason)
    const guard = (run) => () => {
      if (signal?.aborted) return
      try { run() } catch (err) { abort(err) }
    }
    signal?.addEventListener('abort', cancel)
    t.onabort = () => {
      signal?.removeEventListener('abort', cancel)
      reject(failure || t.error || Error('本机保存失败'))
    }
    t.oncomplete = () => {
      signal?.removeEventListener('abort', cancel)
      if (mode === 'readwrite') others?.postMessage('changed')
      resolve(mutate ? result : result?.result)
    }
    try {
      const request = fn(store)
      if (!mutate) result = request
      else request.onsuccess = guard(() => {
        result = mutate(store, request.result, guard)
      })
    } catch (err) {
      abort(err)
    }
  })
}
function retainedRecords(local) {
  // Suppress only the three seeded records. Keep users' own additions and jobs.
  const withdrawn = 'e21b798e-4761-41d2-b972-37dabb3e4460'
  const ids = new Set(['1', '2', '3'].map((n) => withdrawn.slice(0, -1) + n))
  const retained = local.filter(
    (x) => !(ids.has(x.id) && x.role === withdrawn && x.created === 1),
  )
  const hasWork = retained.some((x) => x.role === withdrawn)
  return retained.filter(
    (x) =>
      x.id !== withdrawn ||
      x.created !== 1 ||
      hasWork ||
      x.name !== '胡老板' ||
      x.notes?.length,
  )
}
async function load() {
  const local = await tx('readonly', (s) => s.getAll())
  records = retainedRecords(local).sort((a, b) => b.created - a.created)
  if (!current()) active = all('role')[0]?.id
  for (const [id, { url, version }] of urls)
    if (version !== mediaVersion(get(id))) {
      URL.revokeObjectURL(url)
      urls.delete(id)
    }
}
function staleData() {
  throw Object.assign(Error('这里的内容刚刚有变化，已经重新载入。请核对后再试一次。'), { name: 'StaleDataError' })
}
function addMedia(role, batch, approval) {
  const prior = get(role)
  // New recordings have no library inputs. Check the owner in the write
  // transaction without loading every saved video into the preview.
  const withInputs = approval?.inputs.length
  return tx('readwrite', (s) => withInputs ? s.getAll() : s.get(role), (s, result, guard) => {
    const rows = withInputs ? result : result ? [result] : []
    const owner = approval ? checkApproval(rows, approval) : result
    // A restore in another window can reuse a deleted role's key.
    if (owner && prior && (owner.id !== role || owner.created !== prior.created ||
        owner.restored !== prior.restored)) staleData()
    if (owner?.kind !== 'role' && !batch.some((x) => x.kind === 'role' && x.id === role))
      staleData()
    for (const row of batch) {
      const request = s.add(row)
      // The transaction still owns the storage snapshot. Recheck just the
      // live editor and consent while the add success callback can still abort.
      if (approval?.signal) request.onsuccess = guard(() => {
        if (!approval.valid()) staleData()
      })
    }
  }, approval?.signal)
}
async function save(x, previous, approval) {
  if (x.kind === 'role' || x.kind === 'account') {
    await tx('readwrite', (s) => s.get(x.id), (s, stored) => {
      if (JSON.stringify(stored) !== JSON.stringify(previous)) staleData()
      if (previous) s.put(x)
      else s.add(x)
    })
  } else {
    if (x.kind === 'voice' && x.synthetic && x.origin) {
      if (x.origin.reference) {
        if (!approval?.inputs?.length) staleData()
        approval = { ...approval, reference: x.origin.reference }
      }
      x.binding = await voiceBinding(x)
    }
    approval?.signal?.throwIfAborted()
    if (approval?.reference) await verifyApproval(approval)
    await addMedia(x.role, [x], approval)
  }
  await load()
}
// Media are append-only. IndexedDB returns new objects on every library reload.
function recordMetadata(x) {
  return JSON.stringify(x, (key, value) =>
    (key === 'blob' || key === 'master') && value ? [value.type, value.size, value.lastModified] : value)
}
// A local decision applies to identical file bytes, even if another role
// reimports them. No user-supplied media ID or backup row can name this key.
function localToneRow(row) {
  return row.kind === 'tonePolicy' || (typeof row.id === 'string' && row.id.startsWith('tone:'))
}
function toneKey(hash) {
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) staleData()
  return 'tone:' + hash
}
function toneVersion(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
}
function validTonePolicy(row, id) {
  return row?.id === id && row.kind === 'tonePolicy' && typeof row.disabled === 'boolean' &&
    toneVersion(row.version) && Number.isSafeInteger(row.created)
}
function toneIssue(reference, row) {
  if (row !== undefined) {
    if (!validTonePolicy(row, toneKey(reference.sha256))) return '音色授权记录异常，无法继续使用。'
    if (row.disabled) return '这段录音的音色已在本机停用。请改用普通话女声或选择其他录音。'
  }
  if (reference.policyVersion !== row?.version)
    return '音色授权已变化。请刷新后重新选择录音并确认授权，旧配音不能再用于生成。'
  return ''
}
function checkTone(reference, row) {
  const issue = toneIssue(reference, row)
  if (issue) throw Object.assign(Error(issue), { name: 'StaleDataError' })
}
async function setTonePolicy(source, hash, previous, disabled, valid) {
  const id = toneKey(hash)
  if (!valid() || !recorded(source) || typeof disabled !== 'boolean' ||
      (previous !== undefined && !validTonePolicy(previous, id)) ||
      disabled === (previous?.disabled ?? false)) staleData()
  // Media rows are append-only. Check the stored bytes, then compare the
  // source generation and old policy again in the write transaction.
  const row = await tx('readonly', (s) => s.get(source.id))
  if (recordMetadata(row) !== recordMetadata(source) ||
      await recordingDigest(row.blob) !== hash || !valid()) staleData()
  const next = { id, kind: 'tonePolicy', disabled, version: uid(), created: Date.now() }
  if (!validTonePolicy(next, id)) staleData()
  await tx('readwrite', (s) => s.getAll(), (s, rows, guard) => {
    if (!valid() || recordMetadata(rows.find(x => x.id === id)) !== recordMetadata(previous) ||
        recordMetadata(rows.find(x => x.id === source.id)) !== recordMetadata(source)) staleData()
    s.put(next).onsuccess = guard(() => { if (!valid()) staleData() })
  })
  // No identifier or voice data crosses the channel. A missing notification
  // cannot grant use: all subsequent checks read the database directly.
  const channel = toneChannel()
  if (channel) {
    try { channel.postMessage('changed') } catch { /* notification only */ } finally { channel.close() }
  }
  return next
}
function toneChannel(name = 'artip-tone-policy') {
  try { return new window.BroadcastChannel(name) } catch { return null }
}
async function verifyToneUse(reference) {
  checkTone(reference, await tx('readonly', (s) => s.get(toneKey(reference.sha256))))
}
function watchTone(reference, signal, stop, player) {
  if (!reference || signal.aborted) return
  const channel = toneChannel()
  let active = true
  const check = async () => {
    if (!active) return
    try {
      await verifyToneUse(reference)
    } catch {
      if (active) stop()
    }
  }
  if (channel) channel.onmessage = check
  // Background tabs may miss messages. Recheck an unsaved preview on
  // playback, on return and while it remains open, even without a channel.
  if (player) {
    player.onplay = check
    window.addEventListener('focus', check)
  }
  const timer = player && window.setInterval?.(check, 1500)
  const release = () => {
    active = false
    signal.removeEventListener('abort', release)
    channel?.close()
    if (player) {
      player.onplay = null
      window.removeEventListener('focus', check)
      window.clearInterval?.(timer)
    }
  }
  signal.addEventListener('abort', release, { once: true })
  return release
}

// A frame can wait in the import dialog after capture. Recheck the source
// bytes before saving, then guard its record generation in the write.
async function verifyVideoSource(source, valid) {
  const row = await tx('readonly', (s) => s.get(source.id))
  if (!valid() || recordMetadata(row) !== recordMetadata(source)) staleData()
  const file = source.blob, block = 2 * 1024 * 1024
  for (let i = 0; i < file.size; i += block) {
    if (!valid()) staleData()
    if (await sha256(file.slice(i, i + block)) !==
        await sha256(row.blob.slice(i, i + block))) staleData()
  }
  if (!valid()) staleData()
}
// Recheck inside the write transaction too. A library refresh after saving is
// too late to catch a reference removed by another window.
function checkApproval(rows, { owner, inputs, reference, valid }) {
  if (owner?.kind !== 'role') staleData()
  const found = rows.find((x) => x.id === owner.id)
  if (found?.kind !== 'role' || found.created !== owner.created ||
      found.name !== owner.name || found.restored !== owner.restored || !valid()) staleData()
  if (reference) {
    if (!inputs.some((x) => x?.id === reference.id)) staleData()
    const id = toneKey(reference.sha256)
    checkTone(reference, rows.find(x => x.id === id))
  }
  for (const input of inputs) {
    if (!input) staleData()
    const row = rows.find((x) => x.id === input.id)
    if (input.role !== owner.id || recordMetadata(row) !== recordMetadata(input)) staleData()
  }
  return found
}
async function verifyApproval(approval) {
  const ref = approval.reference
  if (ref) {
    // Digest outside the IndexedDB transaction. The final check below and
    // the write transaction both recheck the append-only record generation.
    const source = await tx('readonly', (s) => s.get(ref.id))
    if (!isRecording(source, approval.owner.id, ref) ||
        recordMetadata(source) !== recordMetadata(approval.inputs.find((x) => x?.id === ref.id)) ||
        await recordingDigest(source.blob) !== ref.sha256) staleData()
  }
  return tx('readonly', (s) => s.getAll(), (_, rows) => checkApproval(rows, approval))
}
// Whether a sound says of itself that it comes from AI, whatever the name or the type of its file.
async function markedVoice(blob) {
  if (!blob) staleData()
  return (await import('/artip/render.js')).markedSound(blob)
}
// What a record keeps of a generated clip: the model's own numbers, and the
// length and size of the file itself.
function clipFacts(clip) {
  return { native: clip.native, clipSeconds: clip.seconds, frame: clip.width + ' × ' + clip.height }
}
// What the file of a film says about itself: its size, its pictures a second, and whether it has sound.
const facts = new Map()
async function factsOf({ id, blob }) {
  if (!facts.has(id)) facts.set(id, await import('/artip/render.js').then((x) => x.filmFacts(blob)).catch(() => ({})))
  return facts.get(id)
}
// A film has 30 pictures a second, footage from a phone often fewer. Told before the export.
async function slowNote(film) {
  const { fps: rate } = await factsOf(film), { design } = film
  return rate && rate < 29.5 ? (design ? '这段 AI 画面' : '原片') + '是 ' + +rate.toFixed(1) + ' 帧/秒，成片是 30 帧/秒，会重复一部分画面补足，动作不会比原来更流畅。' : ''
}
// Whether a file shows a generated picture. For a clip the answer holds what the
// model delivered. A picture is told by its name: the tag alone may come from a
// frame of recorded footage with an AI voice.
async function generatedMedia({ kind, name, blob }) {
  if (kind !== 'video') return /^AI(生成|场景)-/.test(name)
  return (await reader()).generatedClip(blob).catch(() => null) // left to the checks that every video passes
}
const reader = () => import('/artip/render.js').catch(() => { throw Error('处理组件没有载入。请确认网络或本机工作室正常后重试，仍不行请刷新页面。') })
// Earlier versions kept generated pictures without a mark in the record, in the
// file or in both. Each is marked once.
async function markOldPictures() {
  const old = []
  for (const x of all('image').filter((x) => /^AI(生成|场景)-/.test(x.name))) {
    // The app's own mark stands right behind the header of a PNG file. Earlier versions named it AIGC.
    const open = x.blob.type === 'image/png' && !/^iTXt(XML:|AIGC)$/.test(await x.blob.slice(37, 45).text().catch(() => ''))
    if (!x.design || open) old.push(x)
  }
  if (!old.length) return
  const { markPicture } = await import('/artip/render.js')
  for (const x of old) {
    let blob = x.blob
    try {
      const marked = await markPicture(blob)
      if (marked !== blob) blob = new File([marked], x.name, { type: marked.type })
    } catch { /* It cannot be read: only the record can be marked. */ }
    if (x.design && blob === x.blob) continue
    const marked = await tx('readwrite', (s) => s.get(x.id), (s, row) => {
      if (!row || recordMetadata(row) !== recordMetadata(x)) return
      const next = { ...row, design: true, blob }
      s.put(next)
      return next
    }).catch(() => null) // tried again at the next start
    // An export compares the row on the page with the stored one.
    if (marked) records = records.map((r) => r.id === marked.id ? marked : r)
  }
  if (!sheet.open) draw() // an open sheet may still show or offer an old file
}
async function requireRecording(blob) {
  if (await markedVoice(blob))
    throw Error('文件带有生成合成标识。请从原角色的声音库选用，或按当前文案重新配音。')
}
// A real voice, and none that was made by AI here or elsewhere.
const recorded = (x) => x?.kind === 'voice' && !x.synthetic && !x.design
function isRecording(source, role, ref) {
  return recorded(source) && source.role === role &&
    source.created === ref.created && source.id === ref.id
}
async function recordingDigest(blob) {
  if (!blob?.size) staleData()
  if (blob.size > 24 * 1024 * 1024) throw Error('参考录音过大，请选用 24 MB 以内的片段。')
  return sha256(blob)
}
async function sha256(blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
// An integrity check for backup mix-ups. It cannot authenticate an external
// author or turn a recording into proof of permission.
async function voiceBinding(item) {
  if (item.blob.size > 24 * 1024 * 1024) throw Error('配音文件过大。')
  const fields = JSON.stringify([item.role, item.script, item.origin])
  return sha256(new Blob([fields, item.blob]))
}
// Hash the pair in fixed blocks so verifying a minute-long movie never
// requires loading the entire file into a WebView ArrayBuffer.
async function masterBinding(item, valid = () => true) {
  const { blob, master, recipe } = item
  const frames = Math.round(Number(recipe?.seconds) * 30)
  const check = (ok) => {
    if (!valid()) staleData()
    if (!ok) throw Error('视频与 WAV 母带不完整或不匹配。')
  }
  check(item.kind === 'job' && blob?.size && blob.type === 'video/mp4' &&
    master?.type === 'audio/wav' && master.size >= 44 && master.size <= 96 * 1024 * 1024 &&
    frames >= 30 && frames <= 1800 && recipe.speaker && (recipe.speaker !== 'mute' || recipe.music) &&
    recipe.script === item.script && recipe.visual === item.visual)
  const header = await master.slice(0, 44).arrayBuffer()
  const data = new DataView(header), magic = new TextDecoder('latin1').decode(header)
  const channels = data.getUint16(22, true), rate = data.getUint32(24, true)
  const bytes = data.getUint32(40, true), end = 44 + bytes
  check(magic.startsWith('RIFF') && magic.startsWith('WAVEfmt ', 8) && magic.startsWith('data', 36) &&
    data.getUint32(4, true) + 8 === master.size && data.getUint32(16, true) === 16 &&
    data.getUint16(20, true) === 3 && data.getUint16(34, true) === 32 &&
    channels >= 1 && channels <= 32 && rate >= 3000 && rate <= 384000 &&
    data.getUint16(32, true) === channels * 4 && data.getUint32(28, true) === rate * channels * 4 &&
    bytes === Math.round(frames * rate / 30) * channels * 4 && end <= master.size &&
    master.size - end <= 4096)
  if (end !== master.size) check(await markedVoice(master))
  const hashes = ['ArtIP-pair-1', item.id, item.role, item.created, item.visual, item.script,
    editSettings(recipe), blob.size, master.size]
  const block = 2 * 1024 * 1024
  for (const file of [blob, master]) {
    for (let i = 0; i < file.size; i += block) {
      check(true)
      hashes.push(await sha256(file.slice(i, i + block)))
    }
  }
  const seal = await sha256(new Blob([JSON.stringify(hashes)]))
  check(true)
  return seal
}

async function verifyPair(item, valid) {
  if (!/^[a-f0-9]{64}$/.test(item.masterSeal) ||
      await masterBinding(item, valid) !== item.masterSeal)
    throw Error('视频与 WAV 母带校验失败，未使用这份记录。')
}

function deleteSnapshot(confirmed, matches) {
  // Compare role metadata so a newly saved draft or rename cannot be lost.
  const expected = new Map(confirmed.map((x) => [x.id, recordMetadata(x)]))
  return tx('readwrite', (s) => s.getAll(), (s, rows) => {
    const visible = retainedRecords(rows)
    const found = matches ? visible.filter(matches) : visible
    if (found.length !== expected.size ||
        found.some((x) => expected.get(x.id) !== recordMetadata(x))) staleData()
    if (matches) {
      for (const id of expected.keys()) s.delete(id)
    } else s.clear()
  })
}
function remove(item) {
  const matches = (x) => !localToneRow(x) && (x.id === item.id || x.role === item.id)
  const confirmed = records.filter(matches)
  const films = pendingFilms().filter((j) => j.role === item.id)
  const goes = (id) => confirmed.some((x) => x.id === id), makes = videoTasks().filter((x) => x.role === item.id || goes(x.saved)), open = makes.filter((x) => !x.saved)
  const number = (kind) => confirmed.filter((x) => x.kind === kind).length, used = all('job').filter((j) => [j.visual, ...['speaker', 'music', 'backdrop'].map((k) => j.recipe?.[k])].includes(item.id)).length
  const gone = [[number('job'), ' 条成片'], [saved(item).length, ' 份草稿'], [+!!drafts.get(item.id)?.script.trim(), ' 份没写完的文案'], [number('video'), ' 段视频'],
    [number('image'), ' 张图片'], [number('voice'), ' 段声音'], [number('music'), ' 首配乐'], [open.length, ' 段还没取回的 AI 视频'], [films.length, ' 条旧任务记录']].filter(([n]) => n).map((x) => x.join('')).join('、')
  askVoices(
    '删除' + (item.kind === 'role' ? '角色「' + item.name + '」' : item.kind === 'job' ? '成片' : '素材'),
    (item.kind === 'role' ? gone ? '一起删除的有 ' + gone + '。' : '这个角色下面还没有内容。'
      : '只删除“' + nameOf(item) + '”。' + (item.kind === 'job' ? '它的素材和草稿会留下。' : used ? '用它做的 ' + used + ' 条成片会留下，改稿再做时要另选素材。' : '')) +
      '删除后不能恢复，需要的文件请先保存。' + (open.length ? '还没取回的视频以后也取不回来' + (open.some((x) => x.own === 'bailian') ? '，已经扣的费用不退。' : '。') : ''),
    goes,
    async () => {
      // Loaded before anything is gone. What AI 口播 has made from these films shows the same person.
      const [talk, orders] = androidApp ? [] : await Promise.all([import('/artip/talk.js'), import('/artip/orders.js')])
      if (open.some((x) => orders?.busy(x.id))) throw Error('这个角色有一段视频正在提交，请等提交完再删除。')
      await deleteSnapshot(confirmed, matches)
      drafts.delete(item.id)
      await talk?.forget(goes)
      for (const task of makes) {
        if (madeHere(task.model) && !task.saved) dropClip(task).catch(() => {}) // it lies on the Mac
        await orders?.drop(kit, task.id)
      }
      if (films.length)
        localStorage.setItem(
          'artip-film',
          JSON.stringify(pendingFilms().filter((j) =>
            !films.some((old) => JSON.stringify(old) === JSON.stringify(j)))),
        )
      await load()
      close()
      draw()
      toast('已删除')
    },
  )
}
// As ask(). The voices that 百炼 has made from the films that go, see filmVoice() in talk.js, are
// deleted there first while their account is connected. If that fails, the next press goes on without it.
function askVoices(title, text, gone, run) {
  const kept = () => { try { return JSON.parse(localStorage.getItem('artip-voices')) || {} } catch { return {} } }
  const made = Object.entries(kept()).filter(([id]) => gone(id.split(' ')[0])), here = made.filter(([, x]) => x.root === own?.root)
  let told = false
  const key = ask(title, text + (here.length ? '从视频里提取的声音也会从百炼删除。' : '') +
    (made.length > here.length ? (here.length ? '另一个账号里的' : '从视频里提取的声音') + '还留在百炼，连接当时用的账号后，可以在“AI 服务”里删除。' : ''), async () => {
    if (here.length) {
      try {
        const { dropVoice } = await import('/artip/services.js')
        for (const [id, { voice }] of here) {
          await dropVoice(own, voice)
          const { [id]: _, ...rest } = kept()
          localStorage.setItem('artip-voices', JSON.stringify(rest))
        }
      } catch (err) {
        if (key === token && !told) {
          told = true
          throw Error(trouble(err) + '这里还没有删除。再按一次“确认删除”，百炼没有回应也会删除这里的，以后连接百炼时，可以在“AI 服务”里删除声音。')
        }
      }
      if (key !== token) return // the question was closed meanwhile
    }
    return run()
  })
}
function mediaVersion(x) {
  // A newly loaded same-size recording can have identical display metadata.
  return x?.kind === 'voice' ? x.blob : recordMetadata(x)
}
function src(x) {
  const cached = urls.get(x.id), version = mediaVersion(x)
  if (cached && cached.version === version) return cached.url
  if (cached) URL.revokeObjectURL(cached.url)
  const url = URL.createObjectURL(x.blob)
  urls.set(x.id, { url, version })
  return url
}
function media(kind, url, name = '', visual) {
  const m = el(kind === 'image' ? 'img' : ['voice', 'music'].includes(kind) ? 'audio' : 'video')
  if (kind === 'image') m.alt = name
  else {
    m.controls = true
    m.controlsList?.add('nodownload') // the buttons of the page write the marks into what they save
    m.preload = 'metadata'
    m.playsInline = true
    const cover = kind === 'job' && get(visual)
    if (cover?.kind === 'image') m.poster = src(cover)
    // Safari shows a black field before the first play, unless it is asked for a moment of the film.
    else if (m.tagName === 'VIDEO') url += '#t=0.001'
  }
  m.src = url
  return m
}
// A picture by AI is shown large as the copy that says so: every browser lets people save what they see.
function stamped(blob, name) {
  const m = Object.assign(el('img'), { alt: name })
  import('/artip/render.js').then((x) => x.stampPicture(blob)).then((copy) => {
    m.src = URL.createObjectURL(copy)
    urls.set(uid(), { url: m.src, version: null }) // given back by the next load()
  }).catch(() => { if (m.isConnected) error(Error('这张图片无法读取，请换一张。')) })
  return m
}
const mediaOf = (x) => x.kind === 'image' && x.design ? stamped(x.blob, x.name) : media(x.kind, src(x), x.name, x.visual || x.recipe?.visual)
function download(url, name, text = '保存到文件') {
  const a = el('a', 'primary', text)
  a.href = url
  a.download = name
  return a
}
// What AI has made leaves the page with a mark that can be seen or heard, not only with the one
// in its data.
async function takeOut(file, kind, name, signal, note) {
  let copy = file
  if (['voice', 'music'].includes(kind)) copy = await toneMark(file)
  else {
    const { stampPicture, stampClip } = await import('/artip/render.js')
    copy = kind === 'image' ? await stampPicture(file) : await stampClip(file, signal, note)
  }
  const url = URL.createObjectURL(copy), link = download(url, name.replace(/\.\w+$/, { image: '.png', voice: '.wav', music: '.wav' }[kind] || '$&'))
  body.append(link)
  try { link.click() } finally { link.remove() }
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function takeButton(file, kind, name, label = '保存到文件') {
  const control = new AbortController(), key = token
  const take = button(label, async () => {
    take.textContent = '正在写入 AI 标识…'
    try {
      await takeOut(file, kind, name, control.signal, (x) => {
        if (key !== token) control.abort()
        take.textContent = '正在写入 AI 标识 ' + Math.floor(x * 100) + '%'
      })
    } finally { take.textContent = label }
  }, 'primary')
  return take
}
// AI in the rhythm of short and long tones, behind the voice: GB 45438-2025, 5.3. The files of
// wave() keep their samples as they are, 32 bit float. Another file is read first.
async function toneMark(file) {
  const { soundTag, samplesOf } = await import('/artip/render.js'), head = new DataView(await file.slice(0, 44).arrayBuffer())
  const { samples: old, rate, channels } = head.getUint32(36) === 0x64617461 && head.getUint16(20, true) === 3
    ? { samples: new Float32Array(await file.slice(44, 44 + head.getUint32(40, true)).arrayBuffer()), rate: head.getUint32(24, true), channels: head.getUint16(22, true) } : await samplesOf(file)
  const tones = [[.35, 0], [.12, 1], [.12, 0], [.36, 1], [.36, 0], [.12, 1], [.12, 0], [.12, 1], [.2, 0]], more = []
  for (const [seconds, loud] of tones) for (let i = 0, n = Math.round(seconds * rate); i < n; i++)
    for (let c = 0; c < channels; c++) more.push(loud * .16 * Math.min(1, i / 200, (n - i) / 200) * Math.sin(2 * Math.PI * 880 * i / rate))
  const all = new Float32Array(old.length + more.length)
  all.set(old)
  all.set(more, old.length)
  return wave(all, rate, channels, true, keptMark(await soundTag(file)))
}
// Whether what is heard in a finished film comes from AI. The mark of the film may also stand for its
// picture or its text. Of material that is gone nobody can tell, so the mark counts.
async function heardFromAI({ recipe, visual, master }) {
  if (!(await markedVoice(master))) return false
  for (const id of [recipe.speaker === 'original' ? visual : recipe.speaker, recipe.music]) {
    const x = id && get(id)
    if (x ? x.synthetic || x.design || await markedVoice(x.blob) : id && id !== 'mute' && !id.startsWith('loop:')) return true
  }
  return false
}
async function listenMaster(x, withPicture = false) {
  const key = show(withPicture ? '母带同步回看' : '无损母带',
    el('p', 'tip', '正在核对视频和 WAV 母带…'))
  const controller = new AbortController()
  const { signal } = controller
  const valid = () => key === token && !signal.aborted
  let player, url, copy
  const leave = () => { if (valid()) close() }
  const release = () => {
    controller.abort()
    player?.pause()
    for (const x of [url, copy]) if (x) URL.revokeObjectURL(x)
    url = undefined
  }
  cleanup = release
  window.addEventListener('pagehide', leave, { signal })
  const back = () => button('返回作品', () => details(x))
  const fail = (err) => {
    if (!valid()) return
    release()
    body.replaceChildren(back())
    error(err)
  }
  const snapshot = async () => {
    const row = await tx('readonly', (s) => s.get(x.id))
    if (!valid() || recordMetadata(row) !== recordMetadata(x)) staleData()
    return row
  }
  // Play the verified immutable Blob. Picker and write callbacks also
  // check the generation, without rereading a whole movie per chunk.
  const verify = async () => {
    const row = await snapshot()
    await verifyPair(row, valid)
    await snapshot()
    return row
  }
  try {
    const job = await verify()
    const marked = await markedVoice(job.master), toned = await heardFromAI(job)
    if (!valid()) return
    url = URL.createObjectURL(job.master)
    player = media('voice', url)
    player.addEventListener('error', () => fail(Error('本机无法播放这份 WAV 母带。')), { signal })
    const note = marked ? '本作品带有 AI 生成合成标识，画面、声音或文案中至少一项使用了 AI。' : ''
    if (withPicture) {
      const { reviewFrames } = await import('/artip/render.js')
      if (!valid()) return
      const screen = el('canvas')
      screen.setAttribute('aria-label', '作品画面')
      await reviewFrames(job, screen, player, signal, fail)
      await snapshot()
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) player.pause()
      }, { signal })
      body.replaceChildren(screen, player,
        el('p', 'tip', note + '画面跟随无损母带播放。下载的 MP4 使用压缩音轨，播放效果可能不同。'),
        back())
      return
    }
    body.replaceChildren(
      el('strong', '', x.name),
      el('p', 'tip', note +
        '这是成片压缩前的混音，保留了剪辑、音量调整和尾部留白。'),
      player,
      el('p', 'tip', 'WAV · 32 位浮点 · ' + (x.master.size / 1048576).toFixed(2) + ' MB' + (toned ? '。保存的文件结尾有一段提示音，表示声音由 AI 合成。' : '')),
      button('保存 WAV 母带', async () => {
        await verify()
        if (!valid()) return
        copy ||= toned && URL.createObjectURL(await toneMark(job.master))
        if (!valid()) return URL.revokeObjectURL(copy)
        const link = download(copy || url, 'ArtIP-' + x.created + '.wav')
        link.verifyExport = snapshot
        body.append(link)
        try { link.click() } finally { link.remove() }
      }, 'primary'),
      back(),
    )
  } catch (e) {
    fail(e)
  }
}

function reviewButton(job) {
  return button('母带同步回看', () => listenMaster(job, true), 'master-action')
}

async function toneSettings(source) {
  const key = show('音色使用设置', el('p', 'meta', '正在核对本机录音…'))
  const valid = () => key === token && recordMetadata(get(source.id)) === recordMetadata(source)
  const leave = () => { if (key === token) close() }
  window.addEventListener('pagehide', leave)
  cleanup = () => window.removeEventListener('pagehide', leave)
  try {
    const hash = await recordingDigest(source.blob)
    const id = toneKey(hash)
    const previous = await tx('readonly', (s) => s.get(id))
    if (!valid()) {
      if (key === token) staleData()
      return
    }
    if (previous !== undefined && !validTonePolicy(previous, id)) staleData()
    const suspended = previous?.disabled === true
    body.replaceChildren(
      el('p', 'copy', source.name),
      el('p', suspended ? 'riskNote' : 'tip', suspended
        ? '本机已停用这段音色。重新允许后，之前用它合成的配音仍不能再用于生成。'
        : '停用后，不能再用这段录音合成音色，之前用它合成的配音也不能再生成作品。'),
      el('p', 'meta', '适用于本机所有角色中内容完全相同的录音。改名、删除或从备份恢复不会重置。重新录制或转码的文件无法识别。'),
      el('p', 'meta', '原声剪辑、已存文件和作品仍保留。设置仅存于当前应用或网站，不随备份迁移，清空全部数据后失效。'),
    )
    const renewal = suspended && consent('已重新取得本人或相关成年人的明确授权，允许本机再次使用这段录音合成音色。')
    if (renewal) body.append(renewal.node)
    body.append(
      button(suspended ? '重新允许使用' : '停用这段音色', async () => {
        if (!valid()) {
          if (key === token) staleData()
          return
        }
        if (renewal && !renewal.box.checked) throw Error('请先确认已重新取得授权。')
        const confirmed = () => valid() && (!renewal || renewal.box.checked)
        try {
          await setTonePolicy(source, hash, previous, !suspended, confirmed)
          await load()
          if (key !== token) return
          close()
          draw()
          toast(suspended ? '已允许重新配音' : '这段音色已在本机停用')
        } catch (err) {
          if (key === token) throw err
        }
      }, suspended ? 'primary' : 'danger'),
      button('返回', () => { if (valid()) details(source) }),
    )
  } catch (err) {
    if (key === token) body.replaceChildren(el('p', 'error', trouble(err)))
  }
}

function details(x) {
  const m = mediaOf(x)
  show(x.kind === 'job' ? '我的作品' : x.backdrop ? '背景' : x.goods ? '商品' : types[x.kind][0], el('p', '', nameOf(x)), m)
  if (recorded(x) && x.blob.size <= 24 * 1024 * 1024)
    body.append(button('音色使用设置', () => toneSettings(x)))
  if (x.kind === 'job')
    body.append(el('p', 'tip', x.metrics || ''), el('p', 'tip', x.script))
  if (x.kind === 'job' && x.master)
    body.append(reviewButton(x), button('回听与保存 WAV 母带', () => listenMaster(x), 'master-action'))
  if (x.kind === 'video')
    body.append(
      ...(x.design ? [] : [button('提取形象和原声 · 改稿', () => movieForm(x.blob, x), 'primary')]),
      button('暂停并提取当前帧为形象', () => frame(m, x)),
    )
  if (x.design)
    body.append(el('p', 'tip', x.kind === 'voice' || x.kind === 'music' ? (x.kind === 'voice' ? 'AI 合成的声音，不是录音。' : 'AI 生成的音乐。') + '保存到文件时，结尾会加一段提示音。' : 'AI 生成画面，不是真实拍摄。保存到文件时，画面左上角会写上“AI 生成”。'),
      ...(x.native ? [el('p', 'meta', '模型原始输出 · ' + x.native)] : []))
  body.append(
    x.design || x.synthetic ? takeButton(x.blob, x.kind, fileName(x)) : download(src(x), x.kind === 'job' ? 'ArtIP-' + x.created + '.mp4' : fileName(x)),
    ...(x.kind === 'job' ? [] : [button('改名', () => renameSheet(x))]),
    button('删除', () => remove(x), 'danger'),
  )
}
function renameSheet(x) {
  const f = textField(nameOf(x), '输入名称')
  show('改名', f, button('保存', async () => {
    const name = f.value.trim()
    if (!name) throw Error('请输入名称。')
    await tx('readwrite', (s) => s.get(x.id), (s, row) => {
      if (recordMetadata(row) !== recordMetadata(x)) staleData()
      s.put({ ...row, name })
    })
    await load()
    draw()
    details(get(x.id))
  }, 'primary'))
  f.focus()
}
async function frame(m, source) {
  m.pause()
  if (m.readyState < 2) throw Error('请先播放视频')
  if (source?.kind !== 'video' || !source.blob?.size) staleData()
  source = { ...source }
  const task = captureScope()
  const valid = () => task.valid() && m.isConnected && source.role === active &&
    recordMetadata(get(source.id)) === recordMetadata(source)
  let blob
  try {
    if (!valid()) return
    blob = await captureFrame(m, source.blob)
    if (!valid()) return
  } catch (err) {
    if (valid()) throw err
    return
  } finally {
    task.finish()
  }
  add(
    'image',
    new File([blob], '形象-' + Date.now() + '.png', { type: 'image/png' }),
    source,
  )
}
function textField(value, placeholder) {
  const f = el('input')
  f.value = value
  f.placeholder = placeholder
  f.maxLength = 28
  return f
}
function roleForm(edit = false, after) {
  const role = edit ? current() : null,
    f = textField(role?.name || '', '输入角色名称')
  show(
    edit ? '编辑角色' : '新建角色',
    f,
    button(
      '保存角色',
      async () => {
        const name = f.value.trim()
        if (
          !name ||
          all('role').some((x) => x.name === name && x.id !== role?.id)
        )
          throw Error('请输入未使用的角色名称')
        const now = role && all('role').find((x) => x.id === role.id) // another tab may have changed it
        if (role && !now) staleData()
        const item = {
          id: uid(),
          kind: 'role',
          created: Date.now(),
          ...now,
          name,
        }
        const pending = !current() ? drafts.get(undefined) : null
        await tx('readwrite', (s) => s.getAll(), (s, rows) => {
          if (rows.some((x) => x.kind === 'role' && x.name === name && x.id !== item.id))
            staleData()
          if (role) {
            if (JSON.stringify(rows.find((x) => x.id === item.id)) !== JSON.stringify(now)) staleData()
            s.put(item)
          } else s.add(item)
        })
        await load()
        active = item.id
        if (pending) {
          drafts.set(active, pending)
          drafts.delete(undefined)
        }
        close()
        draw()
        return after?.()
      },
      'primary',
    ),
  )
  if (edit) body.append(button('删除角色', () => remove(role), 'danger'))
  f.focus()
}
function withRole(fn) {
  if (current()) return fn()
  roleForm(false, fn)
}
function picker(label, accept, capture, fn) {
  if (capture && androidApp) {
    if (accept === 'image/*')
      return button(label, () => photoCapture(fn), 'small dark')
    if (accept === 'video/*')
      return button(
        label,
        () => withRole(() => shoot().catch(error)),
        'small dark',
      )
  }
  const f = el('input')
  f.type = 'file'
  f.accept = accept
  if (capture) f.setAttribute('capture', 'user')
  let selection
  f.onclick = f.ondrop = () => {
    if (f.disabled || !f.isConnected || selection?.valid()) return false
    selection?.finish()
    selection = captureScope()
  }
  f.oncancel = () => selection?.finish()
  f.onchange = async () => {
    if (f.disabled) return
    const task = selection, file = f.files[0]
    selection = null
    f.value = ''
    if (!file || !task?.valid() || !f.isConnected) return task?.finish()
    f.disabled = true
    try {
      await fn(file)
    } catch (e) {
      if (task.valid()) error(e)
    } finally {
      task.finish()
      f.disabled = false
    }
  }
  return el('label', 'small dark', label, f)
}
// A picker can open on top of a local preview. Canceling only the picker
// restores the preview's cleanup, while leaving the page releases both.
function captureScope(dispose) {
  const key = token, role = active, page = tab
  const owner = { ...current() }, original = drafts.get(role)
  const { script, visual, speaker, cuts, seconds, reference } = original || {}
  const previous = cleanup
  let done = false
  const valid = () => {
    if (done || token !== key || active !== role || tab !== page) return false
    const row = current()
    return row?.id === owner.id && row?.kind === owner.kind && row?.name === owner.name &&
      row?.created === owner.created && row?.restored === owner.restored &&
      drafts.get(role) === original && original?.script === script &&
      original?.visual === visual && original?.speaker === speaker && original?.cuts === cuts &&
      original?.seconds === seconds && original?.reference === reference
  }
  const leave = () => {
    if (token === key) close()
  }
  const finish = () => {
    if (done) return
    done = true
    window.removeEventListener('pagehide', leave)
    if (cleanup === clear) cleanup = previous
    dispose?.()
  }
  const clear = () => {
    finish()
    previous?.()
  }
  window.addEventListener('pagehide', leave)
  cleanup = clear
  return { valid, finish, owner }
}
function stopTracks(stream) {
  stream?.getTracks().forEach((t) => t.stop())
}
// The one question about a picture or a film that is brought in. A file that carries the mark has answered it.
const byItself = '文件里带有 AI 生成标识。'
function madeTick(change) {
  const box = Object.assign(el('input'), { type: 'checkbox', onchange: change }), node = el('div', 'choice', el('label', '', box, '这是 AI 生成的'))
  return { box, node, say(why) { box.checked = true; node.append(el('small', '', why)) } }
}
function add(kind, file, source, design) {
  if (kind === 'video' && file && !source) return importMovie(file)
  const [name, action] = types[kind],
    accept = (kind === 'voice' ? 'audio' : kind) + '/*'
  const row = el(
    'div',
    'split',
    picker('本机选择', accept, false, (f) => add(kind, f)),
  )
  if (
    kind === 'voice' &&
    navigator.mediaDevices?.getUserMedia &&
    window.AudioContext
  )
    row.append(button('开始录音', record, 'small dark'))
  else row.append(picker(action, accept, true, (f) => add(kind, f)))
  if (file && (!file.size || !file.type.startsWith(accept.slice(0, -1)) || file.type.includes('svg')))
    throw Error(unreadable(kind, file.name))
  show(
    design ? '核对 AI 图片' : '添加' + name,
    ...(design ? [] : [row, el('p', 'tip', '导入时只保存到本机。请选择已获授权的素材。')]),
  )
  if (!file) return
  const role = active, d = draft()
  const url = URL.createObjectURL(file)
  const controller = source ? new AbortController() : null
  const preview = captureScope(() => {
    controller?.abort()
    URL.revokeObjectURL(url)
  })
  // Check the exact previewed draft, including edits within a cut. A new
  // sheet or role cannot claim a recording while the save is queued.
  const snapshot = JSON.stringify(d)
  const approval = {
    owner: preview.owner, inputs: source ? [source] : [], signal: controller?.signal,
    valid: () => preview.valid() && JSON.stringify(d) === snapshot,
  }
  const m = design ? stamped(file, file.name) : media(kind, url, file.name)
  m.onerror = () => {
    if (!body.contains(m)) return
    // What cannot be shown or heard here cannot be used either, so it is not kept.
    add(kind)
    error(Error(unreadable(kind, file.name)))
  }
  if (design) body.append(el('p', 'tip', design.note))
  const made = kind === 'image' && !source && !design && madeTick()
  const known = made && reader().then(async (x) => {
    if (await x.markedPicture(file).catch(() => false)) made.say(byItself)
    else if (await generatedMedia({ kind, name: file.name })) made.say('文件名是 ArtIP 给 AI 图片起的。')
  })
  if (made) known.catch(() => {}) // said when it is saved
  body.append(
    m,
    el('p', 'meta', ownName(file.name, role)),
    ...(made ? [made.node] : []),
    button(
      '保存到「' + current().name + '」',
      async () => {
        if (!approval.valid()) return
        const item = {
          id: uid(),
          role,
          name: ownName(file.name, role),
          kind,
          created: Date.now(),
          blob: file,
          ...(design || source?.design ? { design: true } : {}),
          ...(source ? { originalId: source.id } : {}),
        }
        try {
          if (design) {
            const marked = await (await import('/artip/render.js')).markPicture(file)
            item.blob = new File([marked], file.name, { type: marked.type })
            if (!approval.valid()) return
          } else if (made) {
            await known
            if (made.box.checked) item.design = true
          }
          if (kind === 'voice') {
            if (await markedVoice(file)) item.design = true
            if (!approval.valid()) return
          }
          if (source) await verifyVideoSource(source, approval.valid)
          await save(item, undefined, approval)
        } catch (e) {
          if (approval.valid()) throw e
          return
        }
        if (!approval.valid() || get(item.id)?.role !== role) return
        close()
        if (kind === 'voice') d.speaker = item.id
        else {
          if (d.cuts) {
            delete d.cuts
            d.seconds = '10'
          }
          startShape(d, item)
          d.visual = item.id
          if (design && 'voice' in design) {
            const voice = get(design.voice)
            d.speaker = voice?.kind === 'voice' && voice.role === role ? voice.id : 'mute'
            if (d.speaker !== 'mute' && voice.clipSeconds)
              d.seconds = String(Math.ceil(voice.clipSeconds))
          }
        }
        if (kind === 'video') {
          d.reference = item.id
          if (!get(d.speaker)) d.speaker = 'original'
        }
        draw()
        toast(kind === 'voice' && item.design ? '已保存。这是 AI 合成的声音，用它导出的成片会写明' : '已保存到本机')
      },
      'primary',
    ),
  )
}
function wave(samples, rate, channels = 1, synthetic = false, tag) {
  const buf = new ArrayBuffer(44),
    v = new DataView(buf)
  const str = (at, s) =>
    [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.byteLength, true)
  str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 3, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 4 * channels, true)
  v.setUint16(32, 4 * channels, true)
  v.setUint16(34, 32, true)
  str(36, 'data')
  v.setUint32(40, samples.byteLength, true)
  const parts = [buf, samples]
  if (synthetic) {
    // WAV has a chunk of its own for the hidden mark: TC260-PG-202510A, 6.1.1.
    const data = new TextEncoder().encode(tag ?? provenance()), mark = new Uint8Array(8 + data.length + data.length % 2)
    mark.set(new TextEncoder().encode('AIGC'))
    new DataView(mark.buffer).setUint32(4, data.length, true)
    mark.set(data, 8)
    parts.push(mark)
    v.setUint32(4, 36 + samples.byteLength + mark.length, true)
  }
  return new File(parts, '录音-' + Date.now() + '.wav', { type: 'audio/wav' })
}
async function record() {
  const context = new AudioContext(),
    chunks = [],
    info = el('p', 'tip', '请允许使用麦克风…')
  show(
    '录制声音',
    el('p', '', draft().script || '请朗读口播文案。'),
    info,
  )
  let stream, input, node, clock, samples = 0
  const limit = Math.round(context.sampleRate * 60)
  const task = captureScope(() => {
    clearInterval(clock)
    if (node) node.onaudioprocess = null
    node?.disconnect()
    input?.disconnect()
    stopTracks(stream)
    context.close().catch(() => {})
    chunks.length = 0
  })
  try {
    await context.resume()
    if (!task.valid()) return task.finish()
    const granted = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    })
    if (!task.valid()) {
      stopTracks(granted)
      return task.finish()
    }
    stream = granted
    input = context.createMediaStreamSource(stream)
    node = context.createScriptProcessor(2048, 1, 1)
    const stop = button(
      '停止并试听',
      () => {
        if (!task.valid()) return task.finish()
        try {
          if (!samples) throw Error('没有录到声音')
          const data = new Float32Array(samples)
          let offset = 0
          for (const chunk of chunks) {
            data.set(chunk, offset)
            offset += chunk.length
          }
          add('voice', wave(data, context.sampleRate))
        } finally {
          task.finish()
        }
      },
      'primary',
    )
    node.onaudioprocess = (e) => {
      if (!task.valid()) return task.finish()
      // The UI timer can lag. Stop on the actual 60-second sample boundary.
      const chunk = e.inputBuffer.getChannelData(0).slice(0, limit - samples)
      chunks.push(chunk)
      samples += chunk.length
      if (samples === limit) stop.click()
    }
    input.connect(node)
    node.connect(context.destination)
    body.append(stop)
    clock = setInterval(() => {
      if (!task.valid()) return task.finish()
      const t = samples / context.sampleRate
      info.textContent = '录音中 · ' + t.toFixed(1) + ' 秒 / 60 秒'
    }, 150)
  } catch {
    if (task.valid()) {
      add('voice')
      error(Error('无法访问麦克风，请授权或选择录音文件。'))
    } else task.finish()
  }
}
function ipPage() {
  const r = current()
  $('roles').replaceChildren(
    ...all('role').map((x) => {
      const b = button(
        x.name,
        () => {
          active = x.id
          draw()
          $('roles')
            .querySelector('[aria-pressed=true]')
            ?.scrollIntoView({ block: 'nearest', inline: 'center' })
        },
        '',
      )
      b.setAttribute('aria-pressed', x === r)
      return b
    }),
  )
  $('rename').hidden = !r
  $('cover').querySelector('img')?.remove()
  // Without a picture of one's own the card shows what can come out.
  const face = assets('image')[0], speaks = !androidApp && !!worker('talk') && (!face || assets('video').some((x) => !x.design || x.example))
  $('cover').prepend(media('image', face ? src(face) : '/artip/samples/hero.jpg', face ? r.name : 'AI 示例人物'))
  $('coverTitle').replaceChildren(
    ...(r ? [r.name] : androidApp ? ['创建你的', el('br'), 'IP 角色'] : ['让人物', el('br'), '说出新台词']),
  )
  $('coverText').replaceChildren(
    ...(r
      ? [
          '形象 ' +
            assets('image').length +
            ' · 声音 ' +
            assets('voice').length +
            ' · 视频 ' +
            assets('video').length,
        ]
      : [androidApp ? '用照片、声音和视频建立专属素材库' : '从一段视频提取形象和声音，换场景、换衣服']),
  )
  $('start').replaceChildren(speaks || (!r && !androidApp) ? '让人物说话' : r ? '去创作' : '创建 IP', icon('arrow'))
  $('start').onclick = () => speaks || (!r && !androidApp) ? start('talk').catch(error) : r ? go('create') : roleForm()
  $('lesson').hidden = androidApp || !!r
  $('sample').hidden = !!face && !face.design
  $('tiles').replaceChildren(
    ...Object.entries(types).filter(([, x]) => x[1]).map(([kind, [title, verb]]) => {
      const b = button(icon(kind), () => withRole(() => add(kind)), 'tile')
      b.append(title, el('small', '', '导入 / ' + verb))
      return b
    }),
  )
  const library = records.filter((x) => x.role === active && types[x.kind] && !localToneRow(x))
  $('library').replaceChildren()
  if (library.length)
    $('library').append(
      el(
        'div',
        'card',
        ...library.map((x) => {
          const b = button(
            x.kind === 'image' ? media(x.kind, src(x), x.name) : icon(x.kind),
            () => details(x),
            'entry ' + x.kind,
          )
          b.append(
            el(
              'span',
              '',
              nameOf(x),
              el(
                'small',
                '',
                (x.design ? 'AI ' : '') +
                  (x.backdrop ? '背景' : x.goods ? '商品' : types[x.kind][0]) +
                  ' · ' +
                  (x.blob.size / 1048576).toFixed(2) +
                  ' MB',
              ),
            ),
            icon('next'),
          )
          return b
        }),
      ),
    )
}

const fields = [
  'script',
  'director',
  'scene',
  'camera',
  'tone',
  'light',
  'props',
  'place',
  'font',
  'outfit',
  'motion',
  'expression',
  'orientation',
  'seconds',
  'speaker',
  'reference',
  'title',
  'titleTime',
  'music',
  'loudness',
]
function draft() {
  if (!drafts.has(active)) drafts.set(active, blank())
  return drafts.get(active)
}
const blank = (kept) => ({
  script: '',
  visual: undefined,
  director: '',
  scene: '',
  camera: '',
  tone: '',
  light: '',
  props: '',
  font: 'clean',
  place: 'auto',
  outfit: '',
  motion: '',
  expression: '',
  orientation: 'portrait',
  seconds: '10',
  speaker: '',
  reference: '',
  title: '',
  titleTime: 'all',
  music: '',
  loudness: 'mid',
  ...(kept && keptRow(kept)),
})
// All of a draft that is worth keeping.
const keptRow = ({ undo, shapes, ...d }) => ({ ...editSettings(d), undo, shapes })
function select(id, items, value) {
  const f = $(id)
  f.replaceChildren(...items.map(([key, label]) => new Option(label, key)))
  if (items.some(([k]) => k === value)) f.value = value
  return f.value
}
// Undefined is a fresh draft. An explicit empty selection must survive redraws
// and draft recovery so a removed clip never silently becomes another one.
function reconcileMedia(d, list, voices) {
  let notice = ''
  if (d.visual === undefined && !d.cuts) d.visual = list[0]?.id
  const visual = list.find((x) => x.id === d.visual)
  if ((!visual && d.visual) || (d.cuts && visual?.kind !== 'video')) {
    d.visual = ''
    d.reference = ''
    delete d.cuts
    d.seconds = '10'
    d.speaker = 'mute'
    notice = '原画面不可用，已清除剪辑时间。请重新选择画面和声音。'
  } else if (d.speaker && d.speaker !== 'mute' &&
    !(d.speaker === 'original' && visual?.kind === 'video' && (!visual.design || visual.talk)) &&
    !voices.some((x) => x.id === d.speaker)) {
    notice = d.speaker === 'original' && visual?.kind === 'video'
      ? 'AI 生成的画面没有可核对的原声，已切换为无声。可另选录音或配音。'
      : '原音轨不可用，已切换为无声。请重新选择声音。'
    d.speaker = 'mute'
  }
  return notice
}
// A generated clip starts at its own length, other media at the default.
function startLength(x) {
  return x?.kind === 'video' && x.design && x.clipSeconds
    ? String(Math.max(1, Math.floor(x.clipSeconds + .001))) : '10'
}
// Its shape is chosen with it, or a wide clip would shrink into a tall film. Called
// before x becomes the picture: other media get the draft's own shape back, unless
// it was changed since or another picture was chosen with its own shape.
function startShape(d, x) {
  const { own, clip, of } = d.shapes || {}
  if (d.orientation === clip && (!d.visual || d.visual === of)) d.orientation = own
  delete d.shapes
  // A film that was imported again can have another shape than the clip in it.
  const [width, height] = x?.kind === 'video' && x.design ? (x.frame || x.native || '').split(' × ').map(parseFloat) : []
  if (!width || !height) return
  const shape = width > height ? 'landscape' : 'portrait'
  d.shapes = { own: d.orientation, clip: shape, of: x.id }
  d.orientation = shape
}
// A film shows one of its pictures where it is chosen. It is drawn once, one film after the other.
const posters = new Map()
let drawing = Promise.resolve()
function poster(x) {
  if (posters.has(x.id)) return posters.get(x.id)
  const small = Object.assign(el('canvas'), { width: 150, height: 176 })
  posters.set(x.id, small)
  drawing = drawing.then(async () => {
    const { stills } = await import('/artip/render.js')
    for await (const { canvas: big } of stills(x.blob, [.1])) {
      const share = Math.max(150 / big.width, 176 / big.height), w = big.width * share, h = big.height * share
      small.getContext('2d').drawImage(big, (150 - w) / 2, (176 - h) * .2, w, h)
    }
  }).catch(() => {}) // it keeps its name
  return small
}
// A film without sound becomes 无声 by itself, so that it does not stop the export in the end.
async function hush(d) {
  const film = get(d.visual), { sound } = await factsOf(film)
  if (sound !== false || draft() !== d || d.visual !== film.id || d.speaker !== 'original') return
  d.speaker = 'mute'
  draw()
  toast('这段视频没有声音，已改成无声。要有人说话，请在“角色”里录音或导入声音。')
}
function creation() {
  const d = draft(),
    images = assets('image'),
    videos = assets('video').filter((x) => !x.design),
    clips = assets('video').filter((x) => x.design),
    voices = assets('voice')
  // Generated clips come last, so a new draft starts with the role's own media.
  const list = [...videos, ...images, ...clips]
  const fresh = d.visual === undefined && !d.cuts
  const notice = reconcileMedia(d, list, voices)
  if (fresh && get(d.visual)?.kind === 'video') {
    if (get(d.visual).design) {
      d.seconds = startLength(get(d.visual))
      startShape(d, get(d.visual))
    } else d.speaker = 'original'
    d.reference = d.visual
  }
  if (notice) toast(notice)
  if (d.backdrop && (!roomName(d) || (get(d.visual)?.design && get(d.visual).kind === 'video'))) {
    if (!roomName(d)) toast('背景图片已不在素材库里，已恢复原背景。')
    delete d.backdrop
  }
  select(
    'rolePicker',
    all('role').map((x) => [x.id, x.name]),
    active,
  )
  $('rolePicker').hidden = !current()
  $('rolePicker').parentElement.hidden = !current()
  $('portraitList').replaceChildren(
    ...list.map((x) => {
      const b = button(
        x.kind === 'image' ? media(x.kind, src(x), x.name) : poster(x),
        () => {
          if (d.visual !== x.id) {
            delete d.cuts
            d.seconds = startLength(x)
            startShape(d, x)
          }
          d.visual = x.id
          if (x.kind === 'video' && (!x.design || x.talk)) d.speaker = 'original'
          else if (x.kind === 'video' && d.speaker === 'original') d.speaker = 'mute'
          d.reference = x.kind === 'video' ? x.id : ''
          creation()
        },
        'pic',
      )
      // The name of a file says little. One that somebody gave says what it is.
      if (x.kind === 'video') b.append(el('small', '', !/\.\w{2,4}$/.test(x.name) ? x.name : x.design ? 'AI 视频 ' + (clips.indexOf(x) + 1) : '视频 ' + (videos.indexOf(x) + 1)))
      b.setAttribute('aria-label', nameOf(x))
      b.setAttribute('aria-pressed', d.visual === x.id)
      return b
    }),
    button(current() ? '+ 形象' : '新建角色', () =>
      withRole(() => add('image')),
    ),
    button('+ 视频', () => withRole(() => add('video'))),
  )
  const isMovie = get(d.visual)?.kind === 'video'
  const isOriginal = isMovie && !get(d.visual).design
  if (isOriginal && d.speaker === 'original') hush(d)
  const originalFile = $('originalFile')
  originalFile.replaceChildren()
  if (isMovie) {
    const source = get(d.visual)
    originalFile.append(isOriginal ? download(src(source), fileName(source), '保存原始视频和同期声 · 不应用剪辑')
      : takeButton(source.blob, 'video', fileName(source), '保存 AI 生成的视频 · 不应用剪辑'))
  }
  $('editMode').textContent = !d.visual
    ? '请在角色页选择已授权的画面。'
    : isMovie && !isOriginal
      ? get(d.visual).talk ? 'AI 口播视频，成片会带生成标识。' + (d.speaker === 'original' ? '声音和嘴形已经对好，修改文案只会改变字幕，导演提示不生效。'
          : d.speaker === 'mute' ? '现在选的是无声，成片里听不到台词。' : '现在选的是另一条音轨，和嘴形对不上。')
        : 'AI 生成的画面，成片会带生成标识。不使用视频自带的声音，人物不会按文案说话，导演提示也不生效。'
    : isMovie
      ? d.speaker === 'original' ? '保留同期声和原片动作，修改文案只会改变字幕。'
        : d.speaker === 'mute' ? '导出无声原片，保留画面中的口型和动作。'
          : '已选替换音轨。画面仍按原片说话，口型与新声音可能不一致。'
      : '静态图文 · 照片不会开口说话。'
  if (d.backdrop) $('editMode').textContent += '背景会换成' + roomName(d) + '，成片会带生成标识。'
  $('generate').textContent = !d.visual ? '导出作品' : isOriginal ? d.backdrop ? '导出换背景视频' : '导出原片剪辑'
    : isMovie ? '导出 AI 画面' : '导出静态图文'
  d.speaker = select(
    'speaker',
    [
      ...(isOriginal ? [['original', '使用原视频声音']] : isMovie && get(d.visual).talk ? [['original', '使用口播视频的声音']] : []),
      ...voices.map((x) => [x.id, nameOf(x)]),
      ['mute', '无声 · 仅字幕'],
    ],
    d.speaker,
  )
  $('listen').replaceChildren(
    button('+ 导入或录制口播', () => withRole(() => add('voice'))),
  )
  d.reference = select(
    'reference',
    [['', '选择参考视频（可选）'], ...[...videos, ...clips].map((x) => [x.id, nameOf(x)])],
    d.reference,
  )
  const v = get(d.reference),
    clip = $('clip')
  clip.replaceChildren()
  if (v) {
    const m = media('video', src(v))
    clip.append(
      m,
      button('提取当前帧', () => frame(m, v)),
      button(d.visual === v.id ? '已用作画面' : '用作画面', () => {
        if (d.visual !== v.id) {
          delete d.cuts
          d.seconds = startLength(v)
          startShape(d, v)
          if (v.talk) d.speaker = 'original'
        }
        d.visual = v.id
        creation()
      }),
    )
  }
  $('visualPreview')?.remove()
  if (isMovie && d.visual !== d.reference) {
    const m = media('video', src(get(d.visual)))
    m.id = 'visualPreview'
    $('portraitList').after(m)
  }
  fields.forEach((k) => ($(k).value = d[k]))
  checkpoints(d)
  $('count').textContent = d.script.length + ' / 2000'
  backdropCard()
}
const backdropCard = () => { import('/artip/backdrop.js').then((x) => x.open(kit)).catch(() => {}) }
for (const k of fields)
  $(k).oninput = () => {
    if (k === 'script') typed(draft(), $(k).value)
    if (k === 'orientation') delete draft().shapes // chosen by hand, so it stays
    draft()[k] = $(k).value
    checkpoints(draft())
    if (k === 'reference' || k === 'speaker') creation()
  }
$('rolePicker').onchange = async () => {
  const to = $('rolePicker').value
  if (active !== to) cancelSpeech?.()
  try {
    await takeText(active, to)
    active = to
  } catch (err) { error(err) }
  draw()
}
async function shoot() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error('请使用 IP 中的拍摄或导入视频')
  const d = draft(),
    p = el(
      'p',
      '',
      [...instructions.map((k) => d[k]), d.script].filter(Boolean).join('\n'),
    ),
    v = el('video')
  v.muted = true
  v.playsInline = true
  const status = el('p', 'tip', '请求摄像头和麦克风权限…')
  show('提词跟拍', el('div', 'viewfinder', v, p), status)
  const chunks = []
  let stream, rec, clock, stopping = false
  const task = captureScope(() => {
    clearInterval(clock)
    if (rec) {
      rec.ondataavailable = rec.onstop = rec.onerror = null
      if (rec.state !== 'inactive') {
        try { rec.stop() } catch {}
      }
    }
    chunks.length = 0
    stopTracks(stream)
    v.srcObject = null
  })
  function failed() {
    const visible = task.valid()
    task.finish()
    if (visible) error(Error('录制失败，请检查本机权限和空间'))
  }
  try {
    const landscape = d.orientation === 'landscape'
    const granted = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: {
        facingMode: 'user',
        width: { ideal: landscape ? 1920 : 1080 },
        height: { ideal: landscape ? 1080 : 1920 },
        frameRate: { ideal: 30 },
      },
    })
    if (!task.valid()) {
      stopTracks(granted)
      return task.finish()
    }
    stream = granted
    v.srcObject = stream
    await v.play()
    if (!task.valid()) return task.finish()
    const options = { videoBitsPerSecond: 12000000, audioBitsPerSecond: 192000 }
    if (MediaRecorder.isTypeSupported('video/mp4'))
      options.mimeType = 'video/mp4'
    rec = new MediaRecorder(stream, options)
    rec.ondataavailable = (e) => {
      if (task.valid() && e.data.size) chunks.push(e.data)
    }
    rec.onstop = () => {
      if (!task.valid()) return task.finish()
      if (!stopping || !chunks.length) return failed()
      const mime = chunks[0]?.type || rec.mimeType
      try {
        const name = '跟拍-' + Date.now() + (mime.includes('mp4') ? '.mp4' : '.webm')
        movieForm(new File(chunks, name, { type: mime }))
      } catch {
        failed()
      }
    }
    rec.onerror = failed
    const settings = stream.getVideoTracks()[0].getSettings()
    status.textContent =
      '相机原片 ' +
      v.videoWidth +
      ' × ' +
      v.videoHeight +
      ' · ' +
      (settings.frameRate || '未知') +
      ' fps。提示可滚动，最长 60 秒。'
    const b = button(
      '开始拍摄',
      () => {
        if (!task.valid()) return task.finish()
        if (stopping) return
        if (rec.state === 'recording') {
          clearInterval(clock)
          stopping = true
          b.hidden = true
          try { rec.stop() } catch { failed() }
          return
        }
        try { rec.start() } catch { return failed() }
        if (!task.valid()) return task.finish()
        const start = Date.now()
        b.textContent = '结束拍摄'
        clock = setInterval(() => {
          if (!task.valid()) return task.finish()
          const t = (Date.now() - start) / 1000
          b.textContent = '结束拍摄 · ' + t.toFixed(1) + ' 秒'
          if (t >= 60) b.click()
        }, 150)
      },
      'primary',
    )
    body.append(b)
  } catch {
    const visible = task.valid()
    task.finish()
    if (visible) error(Error('无法跟拍，请检查权限，或导入本机原片。'))
  }
}
async function generate() {
  const previewFirst = typeof document !== 'undefined' && document.getElementById?.('previewFirst')?.checked === true
  const original = draft(),
    d = { ...original, cuts: original.cuts?.map((cut) => ({ ...cut })) },
    visual = get(d.visual),
    audio = d.speaker === 'mute' ? null : d.speaker === 'original' ? visual : get(d.speaker)
  if (!visual || visual.role !== active || !['image', 'video'].includes(visual.kind))
    throw Error('请先选择形象或视频')
  if (d.speaker !== 'mute' && (!audio || audio.role !== active ||
      audio.kind !== (d.speaker === 'original' ? 'video' : 'voice')))
    throw Error('所选音轨不可用，请重新选择或明确选择无声。')
  const clip = visual.kind === 'video' && visual.design, dumb = clip && !visual.talk
  if (!d.script.trim() && !(d.font === 'off' && visual.kind === 'video' && (d.speaker === (dumb ? 'mute' : 'original') || (d.speaker === 'mute' && d.music))))
    throw Error('请填写文案。没有文案时，请关闭字幕，并' + (dumb ? '选择无声。' : '保留原声或加上配乐。'))
  if (
    (!d.cuts && !Number.isInteger(+d.seconds)) ||
    +d.seconds < 1 ||
    +d.seconds > 60
  )
    throw Error('时长应为 1 至 60 秒的整数')
  const issue = voiceIssue(d, audio)
  if (issue) throw Error(issue)
  if (d.title && (severe(d.title) || review(d.title).some((x) => x.blocked))) throw Error('标题包含高风险内容，请先修改。')
  const progress = el('progress'),
    status = el('p', 'tip', '准备本机编码器…'),
    hint = el('p', 'meta', '请保持页面在前台。关闭此窗口将取消生成。')
  if (audio || d.music) hint.textContent += ' 成片和无损 WAV 母带会一起保存在本机。'
  const key = show(
    '导出剪辑',
    status,
    progress,
    hint,
  )
  const role = active, page = tab,
    signal = new AbortController()
  const reference = audio?.origin?.reference, song = get(d.music)
  const inputs = [visual, get(d.backdrop)].filter(Boolean)
  if (audio && audio !== visual) inputs.push(audio)
  if (reference) inputs.push(get(reference.id))
  if (song) inputs.push(song)
  const approved = renderSnapshot(original)
  const ownsEditor = () => key === token && !signal.signal.aborted && tab === page &&
    active === role && drafts.get(role) === original
  const approval = {
    owner: current(),
    inputs, reference, signal: signal.signal,
    valid: () => ownsEditor() && renderSnapshot(original) === approved,
  }
  const verify = async () => {
    await verifyApproval(approval)
    if (!approval.valid()) staleData()
  }
  watchTone(reference, signal.signal, () => {
    if (ownsEditor()) {
      close()
      toast('音色使用设置已变化，本次生成已停止。')
    }
  })
  const fallbacks = new Map()
  const leave = () => { if (key === token) close() }
  window.addEventListener('pagehide', leave)
  cleanup = () => {
    window.removeEventListener('pagehide', leave)
    signal.abort()
    for (const url of fallbacks.values()) URL.revokeObjectURL(url)
  }
  try {
    const { render } = await import('/artip/render.js')
    const tune = d.music && await (await import('/artip/music.js')).tuneOf(song || d.music, d.loudness)
    if (key !== token) return
    if (audio?.synthetic) {
      if (await voiceBinding(audio) !== audio.binding) staleData()
      if (reference) {
        const blob = get(reference.id)?.blob
        await requireRecording(blob)
        if (await recordingDigest(blob) !== reference.sha256) staleData()
      }
    }
    await verify()
    if (key !== token) return
    const scene = d.backdrop ? await (await import('/artip/backdrop.js')).scene(kit, d, signal.signal, (text) => { status.textContent = text }) : undefined
    const { blob: result, metrics, master, generated } = await render({
      wave,
      visual,
      audio,
      seconds: +d.seconds,
      portrait: d.orientation === 'portrait',
      generated: !!d.ai || !!visual.design || !!audio?.synthetic,
      scene,
      script: d.script.trim(),
      font: d.font,
      place: d.place,
      cuts: d.cuts,
      title: d.title,
      titleTime: d.titleTime,
      tune,
      signal: signal.signal,
      update: (p) => {
        progress.value = p
        status.textContent = '本机合成 ' + Math.floor(p * 100) + '%'
      },
    }).finally(() => scene?.close())
    if (key !== token) return
    if (!approval.valid()) staleData()
    const x = {
      id: uid(),
      role,
      kind: 'job',
      visual: visual.id,
      metrics,
      name: d.script.trim().slice(0, 40) || (clip ? 'AI 视频剪辑' : scene ? '换背景视频' : '原片剪辑'),
      script: d.script,
      recipe: editSettings(d),
      created: Date.now(),
      blob: result,
    }
    if (!!master !== !!(audio || tune)) throw Error('成片声音与母带不一致，未保存。')
    if (master) {
      status.textContent = '正在核对成片与无损母带…'
      x.master = master
      x.masterSeal = await masterBinding(x, approval.valid)
      if (generated && !(await markedVoice(master)))
        throw Error('母带缺少生成合成标识，未保存。')
      if (!approval.valid()) staleData()
    }
    if (previewFirst) {
      await verify()
      const url = URL.createObjectURL(result), large = await framed()
      const clip = media('video', url)
      clip.className = 'extract'
      clip.controlsList?.add('nodownload', 'noremoteplayback')
      $('sheetTitle').textContent = '成片试映'
      status.textContent = '尚未保存。请回放核对画面、声音和字幕。'
      hint.textContent = visual.kind === 'image' ? '静态图文，人物没有口型动作。'
        : audio === visual ? (visual.talk ? '使用口播视频自己的声音。' : '保留原片同期声。') : audio ? '替换声音不会改变画面中的口型。' : tune ? '本次只有配乐，没有人声。' : '本次导出无声。'
      progress.remove()
      const keep = await new Promise((resolve) => {
        const savePreview = button('保存这版', () => resolve(true), 'primary')
        savePreview.disabled = true
        clip.onloadeddata = () => { savePreview.disabled = false }
        clip.onerror = () => {
          savePreview.disabled = true
          status.textContent = '此设备无法播放试映，请返回检查。'
        }
        signal.signal.addEventListener('abort', () => resolve(false), { once: true })
        body.replaceChildren(status, ...large(clip, d.orientation === 'portrait'), hint, button('返回修改', close), savePreview)
        clip.preload = 'auto'
        clip.load()
      })
      clip.pause()
      clip.removeAttribute('src')
      URL.revokeObjectURL(url)
      if (!keep || !ownsEditor()) return
      body.replaceChildren(status, hint)
      await verify()
    }
    status.textContent = '正在保存到本机…'
    hint.textContent = '本次约需 ' + ((result.size + (master?.size || 0)) / 1048576).toFixed(2) +
      ' MB，请保持窗口打开。完成后可在作品页查看。'
    try {
      await save(x, undefined, approval)
    } catch (err) {
      if (!ownsEditor()) return
      if (err.name === 'StaleDataError') throw err
      // What is finished is offered also when the library cannot even be read.
      const still = () => verify().catch((no) => { if (no.name === 'StaleDataError') throw no })
      await still()
      if (key !== token) return
      // The source may be withdrawn after the storage error, while waiting
      // for the user's click, or while Android is choosing a destination.
      const rescue = (label, file, name) => button(label, async () => {
        if (key !== token) return
        try {
          await still()
          if (key !== token) return
          if (!fallbacks.has(file)) fallbacks.set(file, URL.createObjectURL(file === master && await heardFromAI(x) ? await toneMark(file) : file))
          if (key !== token) return URL.revokeObjectURL(fallbacks.get(file))
          const link = download(fallbacks.get(file), name)
          link.verifyExport = still
          if (reference) link.verifyPart = () => verifyToneUse(reference)
          body.append(link)
          try { link.click() } finally { link.remove() }
        } catch (failure) {
          if (key === token) throw failure
        }
      })
      if (err.name === 'QuotaExceededError')
        hint.textContent = '本机空间不足。请先保存下方文件，关闭后未保存的内容会丢失。'
      body.append(rescue('立即下载未保存的作品', result, 'ArtIP.mp4'))
      if (master) body.append(rescue('另存未保存的 WAV 母带', master, 'ArtIP.wav'))
      throw err
    }
    filmDone(visual.id)
    // A completed commit survives dismissal. Its reload does not authorize
    // changing the current page, selection or a draft edited in the meantime.
    if (!approval.valid()) {
      if (key === token) close()
      return
    }
    $('filter').value = ''
    close()
    go('works')
    toast(generated ? '成片已保存。发布时请勾选“内容由 AI 生成”'
      : master ? '视频和 WAV 母带已保存在本机' : '视频已保存在本机')
  } catch (err) {
    if (ownsEditor()) {
      status.textContent = '生成未完成'
      progress.remove()
      if (err.name !== 'QuotaExceededError') hint.remove() // it speaks of what is being made
      error(err)
    }
  }
}
// A reload can replace objects without changing the approved records.
// A restore, even under the same key, assigns a new local generation.
function renderSnapshot(d) {
  const owner = current(), voice = get(d.speaker)
  const reference = voice?.origin?.reference
  return JSON.stringify([
    active, tab, owner?.id, owner?.kind, owner?.name, owner?.created, owner?.restored,
    recordMetadata(get(d.visual)), recordMetadata(voice), recordMetadata(get(d.music)),
    reference && recordMetadata(get(reference.id)), editSettings(d),
  ])
}
function voiceIssue(d, audio) {
  if (!audio?.synthetic) return ''
  if (audio.script !== d.script.trim())
    return '文案和配音不一致。请在文案页重新生成配音，或另选音轨。'
  const owner = current(), origin = audio.origin
  if (!owner || !origin || !audio.binding || owner.id !== audio.role ||
      owner.name !== origin.name || owner.created !== origin.created)
    return '无法确认这段配音的角色和来源。请重新配音或另选音轨。'
  if (origin.reference !== null) {
    const source = get(origin.reference?.id)
    if (source?.kind !== 'voice' || source.role !== owner.id || source.synthetic ||
        source.created !== origin.reference.created ||
        typeof origin.reference.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(origin.reference.sha256))
      return '参考录音已移除、变更或缺少来源校验，请重新配音或另选音轨。'
    return toneIssue(origin.reference, get(toneKey(origin.reference.sha256)))
  }
  return ''
}
// A player holds its film in memory, about 20 MB for each. Only those near the screen have one, and
// none is left when the page 作品 is left.
const shelf = globalThis.IntersectionObserver && new IntersectionObserver((list) => {
  for (const { target: m, isIntersecting: near } of list)
    if (near && !m.hasAttribute('src')) m.src = m.film
    else if (!near && m.paused) empty(m)
}, { rootMargin: '100% 0px' })
const empty = (m) => {
  m.removeAttribute('src')
  m.load()
}
function works() {
  const roles = all('role'),
    filter = select(
      'filter',
      [['', '全部角色'], ...roles.map((r) => [r.id, r.name])],
      $('filter').value,
    )
  const names = new Map(roles.map((r) => [r.id, r.name]))
  const roleName = (job) => names.get(job.role) || '原角色已移除'
  const order = $('order').value
  const jobs = all('job').filter((j) => !filter || j.role === filter)
  sortDirection()
  if (order === 'role')
    jobs.sort(
      (a, b) =>
        (ascending ? 1 : -1) *
          (roleName(a).localeCompare(roleName(b), 'zh-Hans') ||
            a.visual.localeCompare(b.visual)) || b.created - a.created,
    )
  if (order === 'time' && ascending) jobs.reverse()
  const root = $('jobs')
  shelf?.disconnect()
  root.querySelectorAll('video').forEach(empty)
  root.replaceChildren()
  if (!jobs.length)
    root.append(
      el(
        'div',
        'empty',
        icon('works'),
        el('h2', '', '还没有作品'),
        el('p', 'meta', '在本机生成的视频会显示在这里'),
        button('去创作', () => go('create'), 'small dark'),
      ),
    )
  for (const j of jobs) {
    const line = el(
      'div',
      'line',
      el('b', '', roleName(j)),
      el('small', '', new Date(j.created).toLocaleString('zh-CN')),
    )
    const a = download(src(j), 'ArtIP-' + j.created + '.mp4', '下载')
    a.className = 'accent'
    const player = media('job', src(j), j.name, j.visual || j.recipe?.visual)
    if (shelf) {
      player.film = player.src
      player.removeAttribute('src')
      shelf.observe(player)
    }
    root.append(
      el(
        'article',
        'job',
        line,
        el('small', '', j.name),
        player,
        ...(j.master ? [reviewButton(j)] : []),
        el(
          'div',
          'line',
          button('查看作品', () => details(j)),
          ...(names.has(j.role) ? [button('改稿再做', () => reopen(j))] : []),
          ...(androidApp ? [] : [button('封面和发布', async () => (await import('/artip/publish.js')).open(kit, j))]),
          ...(names.has(j.role) && get(j.visual)?.made ? [button('换台词再说一条', () => talkAgain(get(j.visual)))] : []),
          a,
        ),
      ),
    )
  }
}
function settings() {
  const account = get('account')
  const f = textField(account?.name || '', '本机昵称')
  show(
    '账号设置',
    el('p', 'meta', '仅用于本机显示，不创建云端账号。'),
    f,
    button(
      '保存昵称',
      async () => {
        if (!f.value.trim()) throw Error('请输入昵称')
        await save({
          id: 'account',
          kind: 'account',
          name: f.value.trim(),
          created: Date.now(),
        }, account)
        close()
        draw()
      },
      'primary',
    ),
    button(
      '清空本机数据',
      () => {
        const confirmed = records
        const films = localStorage.getItem('artip-film')
        const clips = localStorage.getItem('artip-agnes-videos'), waiting = videoTasks().length + (videoPending ? 1 : 0)
        const made = videoTasks().filter((task) => madeHere(task.model))
        askVoices(
          '清空 ArtIP 数据',
          '这里的全部角色、素材、作品、草稿和没写完的文案都会删除，' + ['设置', ...(own ? ['AI 服务的密钥'] : []), ...(remoteStudio ? ['Mac 的连接'] : []), '同意过的事项', ...(androidApp ? [] : ['下载的处理组件']), '音色停用记录'].join('、') +
            '也一起清除，不能恢复。请先导出备份。' + (remoteStudio ? '要再连接 Mac，请用专属链接再打开一次。' : '') +
            (waiting ? '还有 ' + waiting + ' 个 AI 视频任务没有取回，清空后不能再从这里取回，备份也不包含它们。' : ''),
          () => true,
          async () => {
            const orders = !androidApp && await import('/artip/orders.js') // before anything is gone
            await deleteSnapshot(confirmed)
            // Clips that this Mac made lie outside of the browser until they are saved.
            await Promise.all(made.map((task) => dropClip(task).catch(() => {})))
            if (studio?.talk) await import('/artip/talk.js').then((x) => x.forget()).catch(() => {})
            // What was ordered while the question was open stays. The name of all that the page keeps begins with artip-.
            const stays = [['artip-film', films], ['artip-agnes-videos', clips]].filter(([name, was]) => localStorage.getItem(name) !== was).map(([name]) => name)
            for (const store of [localStorage, sessionStorage])
              for (const name of Object.keys(store)) if (name.startsWith('artip-') && !stays.includes(name)) store.removeItem(name)
            if (orders && !stays.includes('artip-agnes-videos')) await orders.stock.clear()
            await globalThis.caches?.delete('artip-models').catch(() => {}) // see load.js
            drafts.clear()
            active = null
            await load()
            close()
            location.reload()
          },
        )
      },
      'danger',
    ),
    ...(studio?.provider === 'agnes' ? [button('Agnes 模型', () => agnesModelSheet())] : []),
  )
}

async function agnesModelSheet() {
  const key = show('Agnes 模型', el('p', 'meta', '正在读取 Agnes 当前可用的模型…'))
  try {
    const res = await fetch('/artip/api/agnes/models', {
      credentials: 'omit', redirect: 'error', cache: 'no-store',
    })
    const data = await res.json().catch(() => ({}))
    if (key !== token) return
    if (!res.ok) throw Error(data.error || (res.status === 404 ? '本机工作室现在使用 OpenAI，没有 Agnes 模型可选。'
      : '本机工作室没有返回模型名单，请稍后再试。'))
    // Claude may have taken over the text and this Mac the videos. Another model
    // for them would change nothing.
    const taken = [studio?.claude && 'text', studio?.localVideo && 'video']
    const kinds = ['text', 'image', 'video'].filter((kind) => !taken.includes(kind))
    const models = (Array.isArray(data.models) ? data.models : []).filter((m) => !taken.includes(m.kind))
    const names = { text: '文本', decision: '决策', image: '图像', video: '视频', other: '其他' }
    const pick = (kind) => { try { return localStorage.getItem('artip-agnes-' + kind + '-model') || '' } catch { return '' } }
    const choose = (kind, id) => { try { localStorage.setItem('artip-agnes-' + kind + '-model', id) } catch {} ; labelStudio(); return agnesModelSheet() }
    const chosen = kinds.filter((kind) => pick(kind)).map((kind) => names[kind] + '：' + pick(kind)).join(' · ')
    body.replaceChildren(
      el('p', 'meta', '名单来自 Agnes 当前可用的模型。新出现的模型未经 ArtIP 测试。'),
      el('p', 'meta', chosen ? '当前选择：' + chosen + '。非默认模型可能扣除账户余额，以 Agnes 账单为准。' : '当前未另选，使用默认模型：' + kinds.map(agnesModel).join(' / ') + '。'),
      ...models.map((m) => {
        const row = el('p', '', (names[m.kind] || m.kind || '其他') + ' · ' + m.id)
        if (kinds.includes(m.kind))
          row.append(button(pick(m.kind) === m.id ? '已选' : '设为' + names[m.kind] + '模型', () => choose(m.kind, m.id)))
        return row
      }),
      el('p', 'meta', '选择会保存在这个浏览器，只改变本机 Agnes 请求的模型；' + (studio?.claude ? '文案和剪辑要求由 Claude 处理，' : '文本模型仅用于剪辑要求解析，') + '图像模型用于生成形象/静态设计，' + (studio?.localVideo ? '视频由这台 Mac 上的 LTX-2.5 生成。' : '视频模型用于“AI 生成视频”。')),
      button('清除模型选择', () => { for (const kind of ['text', 'image', 'video']) { try { localStorage.removeItem('artip-agnes-' + kind + '-model') } catch {} } labelStudio(); return agnesModelSheet() }),
      button('刷新', agnesModelSheet),
      button('返回账号设置', settings),
    )
  } catch (e) {
    if (key !== token) return
    show('Agnes 模型', el('p', 'error', e instanceof TypeError ? '本机工作室没有回应，请检查它是否仍在运行。' : trouble(e)),
      button('返回账号设置', settings))
  }
}

const backupHeaderLimit = 16 * 1024 * 1024
async function prepareBackup() {
  const key = show('本机备份与恢复', el('p', 'tip', '正在核对本机资料与母带…'))
  const valid = () => token === key
  const read = async () => retainedRecords(await tx('readonly', (s) => s.getAll()))
  try {
    // Another window may have committed a save or deletion since load().
    const snapshot = await read(), broken = []
    for (const x of snapshot) {
      if (!valid()) return
      // One damaged record must not keep the others from being saved.
      try {
        if (x.master || x.masterSeal) await verifyPair(x, valid)
        else await x.blob?.slice(-1).arrayBuffer()
      } catch { broken.push(x) }
    }
    const latest = await read()
    if (!valid()) return
    if (latest.length !== snapshot.length ||
        latest.some((x, i) => recordMetadata(x) !== recordMetadata(snapshot[i]))) staleData()
    backup(snapshot.filter((x) => !broken.includes(x)), broken)
  } catch (err) {
    if (valid()) body.replaceChildren(el('p', 'error', trouble(err)),
      el('p', 'tip', '无法完整备份。请保留已有的备份和原件。'),
      picker('从备份恢复', '.artip', false, restore))
  }
}
function backup(snapshot = records, broken = []) {
  // Only this installation can change its decisions. A media backup neither
  // exports the local ledger nor grants access when imported.
  snapshot = snapshot.filter(x => !localToneRow(x))
  // Version 02 adds a second payload only to jobs with a lossless mix.
  // Version 01 archives stay readable and unchanged for older libraries.
  const paired = snapshot.some((x) => !!x.master)
  const items = snapshot.map(({ blob, master, ...item }) => ({
    ...(master ? { masterSize: master.size } : {}),
    ...item,
    size: blob?.size || 0,
    mime: blob?.type || '',
  }))
  const json = new TextEncoder().encode(JSON.stringify(items))
  const recover = picker('从备份恢复', '.artip', false, restore)
  if (20 + json.length > backupHeaderLimit) {
    show('本机备份与恢复',
      el('p', 'tip', '备份目录超过 16 MB，无法完整导出。请先分别保存重要作品和素材。'),
      recover)
    return
  }
  const archive = new Blob(
    [
      paired ? 'ArtIP02:' : 'ArtIP01:',
      String(json.length).padStart(12, '0'),
      json,
      ...snapshot.flatMap((x) => [x.blob, x.master].filter(Boolean)),
    ],
    { type: 'application/octet-stream' },
  )
  const url = URL.createObjectURL(archive)
  show(
    '本机备份与恢复',
    el(
      'p',
      'tip',
      '备份包含角色、原始素材、成片、已保存草稿和昵称。' +
        (paired ? '含 WAV 母带的备份需要支持母带的版本恢复。' : '') +
        '未保存的编辑和本机音色使用设置' + (videoTasks().length ? '，以及未取回的 AI 视频任务' : '') + '不会导出。换设备或清空全部数据后，停用设置不再生效。文件未加密，请妥善保管。恢复会跳过已有记录，已有角色的草稿不会合并。',
    ),
    ...(broken.length ? [el('p', 'riskNote', '有 ' + broken.length + ' 条已经损坏，打不开，不在这份备份里：' + broken.slice(0, 8).map((x) => shortNote(nameOf(x))).join('、') + (broken.length > 8 ? ' 等' : '') + '。可以在作品页或素材库里删除。')] : []),
    download(
      url,
      'ArtIP-' + Date.now() + '.artip',
      '导出全部 · ' + (archive.size / 1048576).toFixed(2) + ' MB',
    ),
    recover,
  )
  cleanup = () => URL.revokeObjectURL(url)
}
// Check both copies before a merge skips a local key. A backup can omit a
// deleted recording. Its detached voice stays playable but cannot be reused.
async function restoredReferences(incoming, invalid, valid) {
  const checked = new Map()
  if (!incoming.some((x) => x.kind === 'voice' || x.master)) return checked
  const imported = new Map(incoming.map((x) => [x.id, x]))
  const rows = await tx('readonly', (s) => s.getAll())
  const local = new Map(rows.map((x) => [x.id, x]))
  const digests = new Map()
  const check = async (voice) => {
    const ref = voice.origin?.reference
    if (!ref?.sha256) return
    const stored = local.get(ref.id)
    checked.set(ref.id, recordMetadata(stored))
    for (const source of [imported.get(ref.id), stored]) {
      if (!source) continue
      if (!isRecording(source, voice.role, ref)) invalid()
      if (!digests.has(source)) digests.set(source, await recordingDigest(source.blob))
      if (digests.get(source) !== ref.sha256) invalid()
    }
  }
  for (const x of incoming) {
    if (!valid()) staleData()
    if (x.origin?.reference) await check(x)
    if (x.master) {
      const prior = local.get(x.id)
      // Even an absent key is part of the checked snapshot. A different
      // concurrent insert must not cause a verified archive to be skipped.
      checked.set(x.id, recordMetadata(prior))
      if (!prior) continue
      if (prior.masterSeal !== x.masterSeal || !prior.master) invalid()
      await verifyPair(prior, valid)
    }
  }
  // Adding a recording can also reconnect an existing detached voice.
  for (const x of rows) {
    const ref = x.origin?.reference
    if (ref?.sha256 && imported.has(ref.id) && !local.has(ref.id)) {
      await check(x)
      checked.set(x.id, recordMetadata(x))
    }
  }
  return checked
}
async function restore(file) {
  const key = token
  const invalid = () => {
    throw Error('备份无效或不完整，未导入。')
  }
  const header = await file.slice(0, 20).text()
  if (!/^ArtIP0[12]:\d{12}$/.test(header)) invalid()
  const paired = header.startsWith('ArtIP02:')
  let pairs = 0
  let offset = 20 + Number(header.slice(8))
  if (offset > file.size || offset > backupHeaderLimit) invalid()
  const items = JSON.parse(await file.slice(20, offset).text())
  if (!Array.isArray(items)) invalid()
  const ids = new Map(),
    pending = []
  for (const row of items) {
    const { id, name, role, kind, size, mime, created, script, visual } = row
    if (
      typeof id !== 'string' ||
      ids.has(id) ||
      typeof name !== 'string' ||
      !name ||
      !Number.isSafeInteger(created) ||
      typeof mime !== 'string' ||
      !Number.isSafeInteger(size) ||
      size < 0
    )
      invalid()
    if (kind === 'account' ? id !== 'account' : !/^[a-f0-9-]{36}$/.test(id))
      invalid()
    if (!['role', 'account', 'voice', 'image', 'video', 'job', 'music'].includes(kind))
      invalid()
    const withMaster = row.masterSize !== undefined || row.masterSeal !== undefined
    if (size > file.size - offset || row.master !== undefined) invalid()
    if (withMaster && (!paired || kind !== 'job' ||
        !Number.isSafeInteger(row.masterSize) || row.masterSize < 44 ||
        row.masterSize > file.size - offset - size ||
        typeof row.masterSeal !== 'string' || !/^[0-9a-f]{64}$/.test(row.masterSeal))) invalid()
    // Never reuse a local record generation supplied by a backup.
    const item = { id, kind, name, created, restored: uid() }
    if (['role', 'account'].includes(kind)) {
      if (size) invalid()
      if (kind === 'role' && Array.isArray(row.notes))
        item.notes = row.notes
          .slice(0, 30)
          .filter(
            (x) =>
              typeof x?.recipe?.script === 'string' &&
              x.recipe.script.length <= 2000 &&
              Number.isSafeInteger(x.created),
          )
          .map((x) => ({
            id: uid(),
            created: x.created,
            recipe: editSettings(x.recipe),
          }))
    } else {
      if (
        !size ||
        !new RegExp(
          '^' +
            { voice: 'audio', image: 'image', video: 'video', job: 'video', music: 'audio' }[
              kind
            ] +
            '/[a-zA-Z0-9.+-]+(?:;[^<>]*)?$',
        ).test(mime) ||
        mime.includes('svg')
      )
        invalid()
      if (kind === 'job') {
        if (typeof script !== 'string' || typeof visual !== 'string') invalid()
        Object.assign(item, {
          script,
          visual,
          recipe: row.recipe ? editSettings(row.recipe) : undefined,
          metrics: typeof row.metrics === 'string' ? row.metrics : '',
        })
      }
      item.role = role
      item.blob = file.slice(offset, offset + size, mime)
      if (row.design === true && kind !== 'job') item.design = true // made by AI here or elsewhere
      if (['image', 'video'].includes(kind)) {
        // Earlier versions drop the flag of a clip but not the mark in its file.
        const clip = await generatedMedia(item)
        if (key !== token) return
        if (clip) item.design = true
        if (kind === 'image') for (const use of ['backdrop', 'goods']) if (row[use] === true) item[use] = true
        if (kind === 'video' && item.design && row.example === true) item.example = true
        if (kind === 'video' && item.design && row.talk === true) Object.assign(item, { talk: true, parts: spokenParts(row.parts), ...(['sit', 'stand'].includes(row.pose) ? { pose: row.pose } : {}), ...askedFor(row.made) })
        if (clip?.native) Object.assign(item, clipFacts(clip))
        else if (kind === 'video' && item.design && typeof row.native === 'string' && row.native.length <= 80)
          item.native = row.native
      }
      if (['image', 'voice'].includes(kind) && typeof row.originalId === 'string' && row.originalId.length <= 64)
        item.originalId = row.originalId
      if ((kind === 'voice' || (kind === 'video' && item.design)) &&
          Number.isFinite(row.clipSeconds) && row.clipSeconds > 0 && row.clipSeconds <= 60)
        item.clipSeconds = row.clipSeconds
      if (kind === 'voice') {
        if (row.synthetic !== undefined && typeof row.synthetic !== 'boolean') invalid()
        const marked = await markedVoice(item.blob)
        if (key !== token) return
        if (row.synthetic === true) {
          if (typeof script !== 'string' || !script.trim() || script.length > 240) invalid()
          item.synthetic = true
          item.script = script
          // Old backups retain the synthetic flag and remain playable. Do not
          // guess whether they used a default voice or a personal recording.
          if (row.origin !== undefined || row.binding !== undefined) {
            const origin = row.origin, ref = origin?.reference
            if (!marked || size > 24 * 1024 * 1024 || typeof origin?.name !== 'string' ||
                !Number.isSafeInteger(origin.created) || (ref !== null &&
                (typeof ref?.id !== 'string' || !Number.isSafeInteger(ref.created) ||
                 (ref.sha256 !== undefined && (typeof ref.sha256 !== 'string' ||
                   !/^[a-f0-9]{64}$/.test(ref.sha256)))))) invalid()
            if (ref && ref.policyVersion !== undefined &&
                (!ref.sha256 || !toneVersion(ref.policyVersion))) invalid()
            item.origin = origin
            item.binding = await voiceBinding(item)
            if (item.binding !== row.binding) invalid()
          }
        } else if (script !== undefined || row.origin !== undefined || row.binding !== undefined) invalid()
        else if (marked) item.design = true
      }
      offset += size
      if (withMaster) {
        item.master = file.slice(offset, offset + row.masterSize, 'audio/wav')
        item.masterSeal = row.masterSeal
        try {
          await verifyPair(item, () => key === token)
        } catch {
          if (key !== token) return
          invalid()
        }
        offset += row.masterSize
        pairs++
      }
    }
    ids.set(id, kind)
    pending.push(item)
  }
  if (offset !== file.size || paired !== (pairs > 0)) invalid()
  for (const x of pending) {
    if (['role', 'account'].includes(x.kind) || ids.get(x.role) === 'role') continue
    // A legacy finished work may have lost its role. Preserve the original
    // ID for download and backup, but never bind it to a different kind.
    if (x.kind !== 'job' || typeof x.role !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(x.role) || ids.has(x.role)) invalid()
  }
  if (key !== token) return
  // Hidden presets still occupy keys in upgraded databases. Skip their
  // media even on fresh installs and never overwrite a local record.
  const incoming = retainedRecords(pending)
  const checked = await restoredReferences(incoming, invalid, () => key === token)
  if (key !== token) return
  const added = await tx('readwrite', (s) => s.getAll(), (s, rows) => {
    if (key !== token) return 0
    const stored = new Map(rows.map((x) => [x.id, x]))
    for (const [id, metadata] of checked)
      if (recordMetadata(stored.get(id)) !== metadata) staleData()
    for (const x of rows) {
      // A detached voice may have arrived while we were hashing its source.
      const ref = x.origin?.reference
      if (ref?.sha256 && ids.get(ref.id) === 'voice' && !stored.has(ref.id) &&
          !checked.has(x.id)) staleData()
      if (x.kind === 'job' && ids.has(x.role) && ids.get(x.role) !== 'role') invalid()
    }
    let count = 0
    for (const x of incoming) {
      if (x.kind === 'job' && stored.has(x.role) && stored.get(x.role).kind !== 'role') invalid()
      const prior = stored.get(x.id)
      if (prior) {
        if (prior.kind !== x.kind || prior.role !== x.role ||
            (x.master && prior.masterSeal !== x.masterSeal)) invalid()
        continue
      }
      s.add(x)
      count++
    }
    return count
  })
  await load()
  await takeText(undefined, active) // typed before there was a role
  if (key !== token) return
  close()
  draw()
  toast('已恢复 ' + added + ' 条记录，跳过 ' + (items.length - added) + ' 条已有或已撤下的记录')
  markOldPictures().catch(() => {})
}

// Select an original once. The video and its derived assets commit as a single transaction.
function pickMovie() {
  const choose = el(
    'div',
    'split',
    picker('导入原片', 'video/*', false, importMovie),
    picker('拍摄视频', 'video/*', true, importMovie),
  )
  show(
    '用视频创建或复用 IP',
    choose,
    el(
      'p',
      'tip',
      '使用本人或获授权的视频。自动选取清晰帧并提取 WAV 原声，可手动调整。全部在本机处理。',
    ),
  )
  for (const x of all('video').filter((v) => !v.design && get(v.role)?.kind === 'role'))
    body.append(
      button(
        get(x.role).name + ' · ' + nameOf(x),
        () => movieForm(x.blob, x),
        'entry',
      ),
    )
}
// Only sample a small central region for exposure and edges. Keep the full
// selected frame untouched. Sharpness alone cannot establish who is speaking.
function frameQuality(pixels, width, height) {
  const gray = new Float32Array(width * height)
  let sum = 0, edge = 0, clipped = 0
  for (let i = 0; i < gray.length; i++) {
    const y = (pixels[i * 4] * 3 + pixels[i * 4 + 1] * 6 + pixels[i * 4 + 2]) / 10
    gray[i] = y
    sum += y
    if (y < 15 || y > 240) clipped++
    if (i >= width && i % width) edge += Math.min(80, Math.abs(2 * y - gray[i - 1] - gray[i - width]))
  }
  return (edge / gray.length) * (1 - clipped / gray.length) - Math.abs(sum / gray.length - 124) / 64
}
async function sampleOriginal(player, signal, choices) {
  const canvas = el('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const size = Math.min(player.videoWidth, player.videoHeight) * .56
  const frames = []
  let best = -Infinity, at = 0
  const seek = time => new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timeout)
      player.removeEventListener('seeked', ready)
      signal.removeEventListener('abort', cancel)
    }
    const ready = () => { done(); resolve() }
    const cancel = () => { done(); reject(Error('自动选帧中止')) }
    const timeout = setTimeout(cancel, 3500)
    if (signal.aborted) return cancel()
    if (!player.seeking && Math.abs(player.currentTime - time) < .001) return ready()
    player.addEventListener('seeked', ready)
    signal.addEventListener('abort', cancel)
    try { player.currentTime = time } catch { cancel() }
  })
  for (const fraction of [.08, .22, .36, .5, .64, .78, .92]) {
    await seek(player.duration * fraction)
    signal.throwIfAborted()
    ctx.drawImage(player, (player.videoWidth - size) / 2, (player.videoHeight - size) * .4,
      size, size, 0, 0, 96, 96)
    const score = frameQuality(ctx.getImageData(0, 0, 96, 96).data, 96, 96)
    const thumb = el('canvas')
    thumb.width = Math.round(160 * Math.min(3, player.videoWidth / player.videoHeight))
    thumb.height = 160
    thumb.getContext('2d').drawImage(player, 0, 0, thumb.width, 160)
    frames.push({ thumb, time: player.currentTime, score })
    if (score > best) { best = score; at = player.currentTime }
  }
  await seek(at)
  signal.throwIfAborted()
  for (const { thumb, time } of frames.sort((a, b) => b.score - a.score).slice(0, 3)) {
    const pick = button(time.toFixed(1) + ' 秒', () => {
      player.pause()
      player.currentTime = time
    })
    pick.prepend(thumb)
    choices.append(pick)
  }
  return at
}
// Relative spectral energy at log-spaced frequencies, held only for preview.
// This describes the mixed source audio, never a speaker ID or a speech model.
async function originalSpectrum(blob) {
  const raw = await blob.slice(0, 44 + 48000 * 4 * 2 * 12).arrayBuffer()
  const header = new DataView(raw)
  const rate = header.getUint32(24, true), channels = header.getUint16(22, true)
  if (!channels || rate < 8000 || header.getUint16(20, true) !== 3) return []
  const samples = new Float32Array(raw, 44)
  const n = Math.round(rate * .03), step = Math.max(n, Math.floor(samples.length / channels / 60))
  const levels = Array.from({ length: 16 }, (_, k) => {
    const c = 2 * Math.cos(2 * Math.PI * 100 * 2 ** (k / 3) / rate)
    let power = 0
    for (let i = 0; (i + n) * channels <= samples.length; i += step) {
      let a = 0, b = 0
      for (let j = 0; j < n; j++) {
        const x = samples[(i + j) * channels] * (.5 - .5 * Math.cos(2 * Math.PI * j / (n - 1)))
        const v = x + c * a - b
        b = a
        a = v
      }
      power += a * a + b * b - c * a * b
    }
    return Math.log1p(Math.max(0, power))
  })
  const peak = Math.max(...levels)
  return peak > 1e-6 ? levels.map(x => x / peak) : []
}
// Rank 100 ms blocks of the original mix. Never identify a speaker from energy.
async function referenceWindow(blob, most = 120) {
  const raw = await blob.arrayBuffer()
  const header = new DataView(raw)
  const rate = header.getUint32(24, true), channels = header.getUint16(22, true)
  if (!channels || rate < 8000 || header.getUint16(20, true) !== 3) return
  const pcm = new Float32Array(raw, 44)
  const index = t => Math.round(t * rate / 10) * channels
  const blocks = []
  for (let t = 0; index(t + 1) <= pcm.length; t++) {
    let sum = 0, clips = 0
    const from = index(t), end = index(t + 1)
    for (let i = from; i < end; i++) {
      sum += pcm[i] ** 2
      if (Math.abs(pcm[i]) >= .995) clips++
    }
    blocks.push({ rms: Math.sqrt(sum / (end - from)), clipped: clips > (end - from) * .001 })
  }
  const peak = Math.max(0, ...blocks.map(x => x.rms))
  const threshold = Math.max(.006, Math.min(.03, peak * .08))
  const active = i => blocks[i]?.rms >= threshold
  let best, score = -Infinity
  for (let a = 0; a + 40 <= blocks.length; a++) {
    let voiced = 0, clipped = 0
    for (let b = a; b < Math.min(a + most, blocks.length); b++) {
      voiced += Number(active(b))
      clipped += Number(blocks[b].clipped)
      const n = b - a + 1
      if (n < 40 || voiced < .45 * n || clipped > .08 * n) continue
      const quality = voiced - .44 * n - 6 * clipped -
        14 * (Number(active(a)) + Number(active(b))) -
        5 * (Number(active(a - 1)) + Number(active(b + 1)))
      if (quality > score) {
        score = quality
        best = { begin: a / 10, len: n / 10 }
      }
    }
  }
  return best
}
function movieForm(file, item, ask) {
  if (!file.size || !file.type.startsWith('video/'))
    throw Error(unreadable('video'))
  const from = active, page = tab
  const selected = item ? get(item.role) : current()
  if (item && (item.kind !== 'video' || item.blob !== file || selected?.kind !== 'role')) staleData()
  const role = selected && { ...selected }
  if (item) item = { ...item }
  const name = textField(role?.name || '', '给角色起个名字')
  const url = URL.createObjectURL(file),
    m = media('video', url)
  m.className = 'extract'
  m.preload = 'auto'
  const [photo, sound] = [true, true].map(() =>
    Object.assign(el('input'), { type: 'checkbox', checked: true }),
  )
  const start = Object.assign(el('input'), {
    type: 'number',
    step: '0.1',
    min: '0',
    value: '0',
  })
  const seconds = Object.assign(el('input'), {
    type: 'number',
    step: '0.1',
    min: '0.1',
    max: '60',
    value: '10',
  })
  const saveAs = el('select')
  if (role) saveAs.add(new Option('保存到「' + role.name + '」', role.id))
  if (!item) saveAs.add(new Option('新建角色', ''))
  const sync = () => {
    name.hidden = !!saveAs.value
  }
  saveAs.onchange = sync
  sync()
  const listen = el('div')
  const choices = el('div', 'frameChoices')
  const audition = button('试听所选范围', () => previewRange())
  audition.disabled = true
  const note = el('small', '', '播放并暂停在合适的画面，或拖动进度条选帧。')
  const opts = el(
    'div',
    'choice',
    el('label', '', photo, '当前帧保存为形象'),
    el('label', '', sound, '提取原声为 WAV'),
    el('small', '', '保留原声道和背景声，不分离人声。'),
  )
  const made = ask && madeTick(() => importMovie(file, true).catch(error))
  const range = el(
    'div',
    'split',
    el('label', '', '起点（秒）', start),
    el('label', '', '音频时长（秒）', seconds),
  )
  sound.onchange = () => {
    range.hidden = !sound.checked
    if (!sound.checked) { revision++; resetSound() }
  }
  const status = el('p', 'meta')
  const submit = button(
    '保存并改稿',
    async () => {
      if (scanning) throw Error('正在提取素材，请稍候。')
      if (!m.videoWidth || m.readyState < 2 || m.seeking)
        throw Error('请先播放原片并等待画面加载')
      m.pause()
      const now = Date.now()
      const isNew = !saveAs.value,
        owner = isNew
          ? { id: uid(), name: name.value.trim(), kind: 'role', created: now }
          : role
      if ((item && isNew) || !owner || (!isNew && saveAs.value !== owner.id)) staleData()
      if (
        isNew &&
        (!owner.name || all('role').some((x) => x.name === owner.name))
      )
        throw Error('请填写未使用的角色名称')
      const video = item || {
        kind: 'video',
        id: uid(),
        role: owner.id,
        name: ownName(file.name, owner.id),
        blob: file,
        created: now,
      }
      const batch = [...(isNew ? [owner] : []), ...(item ? [] : [video])]
      const useAudio = sound.checked,
        useImage = photo.checked
      const begin = +start.value,
        len = +seconds.value
      const previous = drafts.get(owner.id), snapshot = JSON.stringify(previous)
      const valid = () => key === token && !controller.signal.aborted && tab === page &&
        (active === from || (isNew && !from && active === owner.id)) &&
        saveAs.value === (isNew ? '' : owner.id) && (!isNew || name.value.trim() === owner.name) &&
        photo.checked === useImage && sound.checked === useAudio &&
        (!useAudio || (+start.value === begin && +seconds.value === len)) &&
        drafts.get(owner.id) === previous && JSON.stringify(previous) === snapshot
      if (!valid()) staleData()
      if (
        useAudio &&
        (!start.value ||
          !seconds.value ||
          !Number.isFinite(begin + len) ||
          begin < 0 ||
          len < 0.1 ||
          len > 60 ||
          begin + len > m.duration + 0.002)
      )
        throw Error('音频范围需在原片内，单次最多 60 秒')
      status.textContent = '正在本机提取，关闭窗口可取消…'
      const append = (kind, name, blob) =>
        batch.push({
          id: uid(),
          role: owner.id,
          originalId: video.id,
          ...(kind === 'voice' ? { clipSeconds: len } : {}),
          kind,
          name,
          blob,
          created: now + batch.length,
        })
      try {
        if (useImage)
          append(
            'image',
            freshName('形象', owner.id),
            autoImage?.time === m.currentTime ? autoImage.blob : await captureFrame(m, file),
          )
        if (useAudio) {
          const { extractWave } = await import('/artip/render.js')
          controller.signal.throwIfAborted()
          const blob = autoAudio && autoAudio.begin === begin && autoAudio.len === len ? autoAudio.blob : await extractWave(
            file,
            begin,
            len,
            controller.signal,
            wave,
          )
          append('voice', freshName('原声', owner.id), blob)
        }
        if (!valid()) staleData()
        if (item) await verifyVideoSource(item, valid)
        // A restore assigns a fresh generation even under the same key.
        // Check it again while the transaction excludes concurrent writers.
        await tx('readwrite', (s) => s.getAll(), (s, rows) => {
          if (isNew) {
            if (!valid() || retainedRecords(rows).some((x) =>
              x.kind === 'role' && x.name === owner.name)) staleData()
          } else checkApproval(rows, { owner, inputs: item ? [item] : [], valid })
          for (const row of batch) s.add(row)
        }, controller.signal)
        await load()
        if (key !== token) return
        checkApproval(records, { owner, inputs: [video], valid })
        const originalDuration = m.duration
        if (isNew && (!from || page === 'create')) await takeText(from, owner.id)
        active = owner.id
        const d = draft()
        d.visual = video.id
        d.reference = video.id
        d.speaker = 'original'
        delete d.cuts
        if (originalDuration < 10 && originalDuration >= 1)
          d.seconds = String(Math.floor(originalDuration))
        else d.seconds = '10'
        d.orientation = m.videoWidth > m.videoHeight ? 'landscape' : 'portrait'
        close()
        go('create')
        $('script').scrollIntoView({ block: 'center' })
        toast('已选原片。可改字幕、重录口播或导入 SRT 剪辑')
      } catch (err) {
        if (key === token && !controller.signal.aborted) throw err
      } finally {
        status.textContent = ''
      }
    },
    'primary',
  )
  const controller = new AbortController()
  const key = show(
    '提取角色素材',
    saveAs,
    name,
    m,
    note,
    choices,
    ...(made ? [made.node] : []),
    opts,
    range,
    audition,
    listen,
    el('small', '', '自动选帧按清晰度和曝光排序，不识别身份。多人或混合声源请核对当前帧和试听，原声包含环境音。'),
    status,
    submit,
    el(
      'small',
      '',
      '原片完整保留。取消两项提取即可直接改稿，成片时长可在创作页调整。',
    ),
  )
  let autoAudio, audioURL, autoImage, scanning = false
  m.onseeked = () => {
    if (!scanning && m.videoWidth)
      note.textContent = '当前画面 ' + m.currentTime.toFixed(2) + ' 秒。保存时以当前画面为准。'
  }
  const resetSound = () => {
    autoAudio = null
    for (const a of listen.querySelectorAll?.('audio') ?? []) {
      a.pause()
      a.removeAttribute?.('src')
      a.load?.()
    }
    if (audioURL) URL.revokeObjectURL(audioURL)
    audioURL = null
    listen.replaceChildren?.()
  }
  let revision = 0
  start.oninput = seconds.oninput = () => { revision++; resetSound() }
  const previewRange = async (automatic = false) => {
    const id = ++revision, signal = controller.signal
    resetSound()
    body.querySelector('.error')?.remove()
    let begin = +start.value, len = +seconds.value
    if (!start.value || !seconds.value || !Number.isFinite(begin + len) ||
        begin < 0 || len < .1 || len > 60 || begin + len > m.duration + .002)
      throw Error('请检查原声起点和时长')
    const { extractWave } = await import('/artip/render.js')
    const decode = (at, span) => extractWave(file, at, span, signal, wave, automatic)
    let hint = ''
    if (automatic && m.duration >= 4) {
      const span = Math.min(45, Math.floor(m.duration * 10) / 10)
      let selected
      try {
        selected = await referenceWindow(await decode(0, span))
      } catch (e) {
        signal.throwIfAborted()
        if (span <= len) throw e
      }
      if (id !== revision || key !== token) return
      if (selected) {
        begin = selected.begin
        len = selected.len
        start.value = String(begin)
        seconds.value = String(len)
        hint = '按音量和停顿推荐，请核对说话人和句尾。'
      } else {
        hint = '未找到稳定片段，已保留开头，请试听后调整。'
      }
    }
    const blob = await decode(begin, len)
    const levels = await originalSpectrum(blob)
    const head = new DataView(await blob.slice(0, 44).arrayBuffer())
    if (key !== token || signal.aborted || id !== revision) return
    // The sound may have ended before the range did.
    const got = Math.floor(100 * head.getUint32(40, true) / head.getUint32(28, true)) / 100
    if (automatic && got < len - .01) seconds.value = String(len = got)
    autoAudio = { blob, begin, len }
    audioURL = URL.createObjectURL(blob)
    listen.replaceChildren(el('small', '', hint + '原声试听 · ' + begin + ' 秒起 · ' + len + ' 秒' +
      (levels.length ? ' · 低频到高频 ' + levels.map(v => '▁▂▃▄▅▆▇█'[Math.round(v * 7)]).join('') : ' · 未检测到明显声音')),
      media('voice', audioURL))
  }
  const sampling = new AbortController()
  const stopSampling = () => sampling.abort()
  controller.signal.addEventListener('abort', stopSampling, { once: true })
  m.onloadeddata = async () => {
    m.onloadeddata = null
    if (key !== token || !Number.isFinite(m.duration) || m.duration < .1) return
    if (!m.videoWidth) return m.onerror() // only its sound can be played
    const signal = sampling.signal
    scanning = true
    submit.disabled = true
    m.controls = false
    note.textContent = '正在本机比较 7 帧并提取原声…'
    audition.disabled = true
    const audio = () => sound.checked && previewRange(true)
    const image = async () => {
      if (!photo.checked) return
      const time = await sampleOriginal(m, signal, choices)
      signal.throwIfAborted()
      const blob = await captureFrame(m, file)
      if (!signal.aborted && key === token) autoImage = { time, blob }
    }
    const [frameResult, soundResult] = await Promise.allSettled([image(), audio()])
    if (signal.aborted || key !== token) return
    scanning = false
    audition.disabled = false
    submit.disabled = false
    m.controls = true
    if (soundResult.status === 'rejected') {
      sound.checked = false
      sound.onchange()
      sound.disabled = (await factsOf({ id: url, blob: file })).sound === false
      listen.replaceChildren(el('p', 'tip', sound.disabled ? '这段视频没有声音，会做成无声的成片。要有人说话，以后可以在“角色”里录音或导入声音。'
        : '没有提取到原声。' + trouble(soundResult.reason).replace(/。?$/, '。') + '原片会完整保留，可以改起点和时长，再勾选一次。'))
    }
    note.textContent = frameResult.status === 'fulfilled' && autoImage
      ? '已选 ' + autoImage.time.toFixed(2) + ' 秒清晰帧。可拖动改选，保存时以当前画面为准。'
      : frameResult.status === 'rejected'
        ? '自动选帧未完成。请播放视频，暂停在需要的画面。'
        : '请播放并暂停在需要的画面。'
  }
  const leave = () => { if (key === token) close() }
  window.addEventListener('pagehide', leave)
  cleanup = () => {
    window.removeEventListener('pagehide', leave)
    resetSound()
    autoImage = null
    controller.abort()
    URL.revokeObjectURL(url)
  }
  m.onloadedmetadata = () => {
    if (Number.isFinite(m.duration)) {
      seconds.value = String(Math.min(12, Math.floor(m.duration * 1000) / 1000))
      note.textContent =
        '原片 ' + m.duration.toFixed(2) + ' 秒 · 拖动或暂停选取形象'
    }
  }
  // The form is of no use for a film that cannot be seen, so another one is asked for.
  m.onerror = () => {
    if (key !== token) return
    pickMovie()
    error(Error(unreadable('video')))
  }
}
async function captureFrame(m, movie) {
  const canvas = el('canvas')
  canvas.width = m.videoWidth
  canvas.height = m.videoHeight
  const ctx = canvas.getContext('2d')
  if (!movie) ctx.drawImage(m, 0, 0)
  else {
    const notReady = '当前画面尚未就绪，请播放视频并暂停后再提取。'
    if (!ctx || !canvas.width || !canvas.height || m.seeking) throw Error(notReady)
    // A metadata-only preview can still be awaiting its first drawable
    // frame. Snapshot the paused timestamp before any asynchronous work.
    let frame
    try {
      if (typeof VideoFrame === 'function') frame = new VideoFrame(m)
      ctx.drawImage(frame || m, 0, 0, canvas.width, canvas.height)
    } catch {
      throw Error(notReady)
    } finally {
      frame?.close()
    }
    // A no-op draw leaves a valid but completely transparent PNG. Check
    // alpha only, in bounded strips so black scenes are preserved.
    let visible = false
    for (let y = 0; y < canvas.height && !visible; y += 32) {
      const { data } = ctx.getImageData(0, y, canvas.width, Math.min(32, canvas.height - y))
      for (let i = 3; i < data.length; i += 4) {
        if (data[i]) { visible = true; break }
      }
    }
    if (!visible) throw Error(notReady)
  }
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  if (!blob) throw Error('无法提取该帧')
  if (!movie) return blob
  const { framePNG } = await import('/artip/render.js')
  return framePNG(blob, movie)
}
const instructions = [
  'outfit',
  'motion',
  'expression',
  'scene',
  'camera',
  'tone',
  'light',
  'props',
]
// What should be looked at before a film is made: in its title, which has the largest letters, and in its text.
const flaws = (d) => [...review(d.title || '').map((x) => ({ ...x, head: true })), ...review(d.script)]
// What a model has forbidden for exactly these words. check.js remembers it, so until that is loaded there is nothing.
let refusal = () => undefined
const checking = async () => {
  const x = await import('/artip/check.js')
  refusal = x.refusal
  return x
}
function checkpoints(d) {
  keepSoon()
  const hits = flaws(d)
  const blocked = severe(d.script) || hits.some((x) => x.blocked) || !!refusal(d)
  $('warnings').textContent = blocked
    ? '高风险内容 · 请先修改并重新检查'
    : hits.length ? hits.length + ' 处建议复核 · 查看与修改'
      : '检查营销表述、隐私与发布事项'
  $('risk').classList.toggle('warn', blocked || !!hits.length)
  const chars = d.script.replace(/[\s，。？！、…；：,.!?]/gu, '').length
  const length = Math.ceil(chars / 4), cut = d.cuts && String(+(+d.seconds).toFixed(1)) // a film has 30 pictures a second, which gives odd numbers
  $('estimate').textContent = cut ? '已剪好，共 ' + cut + ' 秒' : chars
    ? '约 ' + length + ' 秒' + (length > +d.seconds ? ' · 可能超时' : '')
    : '约 4 字 / 秒'
  $('undo').disabled = !d.undo?.length
  $('count').textContent = d.script.length + ' / 2000'
  const sound = get(d.speaker), issue = voiceIssue(d, sound)
  const player = $('listen').querySelector('audio')
  if (issue) {
    player?.pause()
    player?.remove()
  } else if (sound && !player) $('listen').prepend(media('voice', src(sound)))
  $('soundHint').textContent = issue || (
    d.speaker === 'original'
      ? get(d.visual)?.talk ? '当前使用口播视频的声音。改字只改变字幕，换台词请重新生成 AI 口播。'
        : '当前使用原片声音。改字只改变字幕，换口播请重录或导入新音轨。'
      : d.speaker === 'mute'
        ? '当前为无声作品，只有字幕。需要声音时，请在上面另选或录制。'
        : androidApp
          ? '改稿后点离线配音，按新文案朗读。口型不会自动改变。'
          : '使用所选音轨。修改字幕不会改变声音或嘴形。')
  const film = get(d.visual), clip = film?.kind === 'video' && !!film.design
  $('manualCuts').hidden = film?.kind !== 'video'
  $('manualCuts').textContent = clip ? '按画面手动分句剪辑' : '按原片手动分句剪辑'
  $('sourceTools').hidden = film?.kind !== 'video' || clip
  $('matchSource').hidden = (!androidApp && !imageStudioAvailable) || $('sourceTools').hidden
  $('cutInfo').replaceChildren()
  $('seconds').readOnly = !!d.cuts
  $('fixedLength').hidden = !d.cuts
  if (cut) $('seconds').value = cut
  if (d.cuts) {
    $('cutInfo').append(
      el(
        'small',
        'meta',
        '按行对应 ' +
          d.cuts.length +
          (clip ? ' 段画面，共 ' : ' 段原片，共 ') +
          cut +
          ' 秒。每行一个片段。',
      ),
      button('调整片段', () => cutSheet(d.cuts)),
      button('退出分段', () => {
        delete d.cuts
        d.seconds = startLength(film)
        creation()
      }),
    )
  }
}
// Whether AI has written a text belongs to that text and comes back with it.
function remember(d) {
  d.undo = [...(d.undo || []).slice(-19), { script: d.script, ai: d.ai }]
}
function typed(d, value) {
  remember(d)
  const earlier = d.undo.findLast((x) => x.script === value) // cut out and put in again, or undone by the browser
  d.ai = earlier ? earlier.ai : d.ai && !another(d.script, value)
}
// ai says who has written this text. Without it this is the old text with some changes.
function writeText(value, ai, rememberOld = true) {
  if (value.length > 2000)
    throw Error('文案超过 2000 字，请分批编辑，原稿已保留')
  const d = draft()
  if (rememberOld && value !== d.script) remember(d)
  d.script = value
  d.ai = !!(ai ?? d.ai) && /\S/.test(value)
  $('script').value = value
  checkpoints(d)
}
function checkSheet(after) {
  const d = draft(),
    text = d.script,
    hits = flaws(d),
    snapshot = renderSnapshot(d)
  let blocked = severe(text) || hits.some((x) => x.blocked) || !!refusal(d)
  const key = show(
    '发布前检查',
    el(
      'p',
      'meta',
      '中国大陆 · 常见广告及内容风险提示。仅检查标题和文案，不代表平台审核结论。请同时检查原声音轨和画面。',
    ),
  )
  body.append(
    el(
      'p',
      blocked ? 'riskNote' : 'tip',
      blocked
        ? '包含高风险内容，不能继续生成。请先修改并重新检查。'
        : hits.length ? '发现 ' + hits.length + ' 处待复核表述，可逐项修改。'
          : '未命中本机词表，请继续核对事实和授权。',
    ),
  )
  const valid = () => {
    if (key !== token) return false
    if (drafts.get(active) !== d || text !== d.script || renderSnapshot(d) !== snapshot) staleData()
    return true
  }
  const rewrite = (value, ai, title = d.title || '') => {
    if (!valid()) return
    $('title').value = d.title = title
    writeText(value, ai)
    checkSheet()
  }
  // Whoever understands the whole text says so above the list of words. It takes some seconds.
  const meaning = el('div')
  body.append(meaning)
  if (((d.title || '') + text).trim() && !androidApp) checking().then(({ tell }) => tell(kit, { title: d.title, script: text }, meaning, {
    change(field, value, words) {
      const head = field === 'title', most = $('title').maxLength
      if (head && value.length > most) throw Error('标题最多 ' + most + ' 个字，请写短一些。')
      rewrite(head ? text : value, !!words.trim() || d.ai, head ? value : undefined)
    },
    stop() {
      blocked = true
      checkpoints(draft())
      if (key === token) body.querySelector('.goOn')?.replaceWith(button('返回编辑', close, 'primary'))
    },
  })).catch(() => {})
  const ready = hits.filter((x) => x.replacement).length
  if (ready) body.append(button('全部采用建议（' + ready + ' 处）', () => rewrite(adopted(text), undefined, adopted(d.title || '')), 'primary'))
  function appendHit(hit) {
    const { word, start, title, reason, replacement, head } = hit,
      end = start + word.length, whole = head ? d.title : text
    const edit = el('input')
    edit.value = replacement ?? ''
    edit.placeholder = '填写符合事实的表述，留空将删除'
    edit.maxLength = head ? Math.max(0, $('title').maxLength - whole.length) + word.length : 300
    const row = el(
      'div',
      'review',
      el('b', '', (hit.blocked ? '高风险 · ' : '') + (head ? '标题 · ' : '') + title),
      el(
        'p',
        '',
        whole.slice(Math.max(0, start - 10), start),
        el('mark', '', word),
        whole.slice(end, end + 10),
      ),
      el('small', 'meta', reason),
      edit,
    )
    row.append(
      button('应用修改', () => {
        const value = whole.slice(0, start) + edit.value + whole.slice(end)
        return head ? rewrite(text, undefined, value) : rewrite(value)
      }),
      button('定位原文', () => {
        if (!valid()) return
        close()
        setStage(head ? 3 : 0)
        const field = $(head ? 'title' : 'script')
        field.focus()
        // Textareas normalize CRLF even if a restored draft kept both units.
        const offset = (i) => whole.slice(0, i).replace(/\r\n?/g, '\n').length
        field.setSelectionRange(offset(start), offset(end))
      }),
    )
    body.append(row)
  }
  let shown = 0
  function appendBatch() {
    const end = Math.min(hits.length, shown + 40)
    while (shown < end) appendHit(hits[shown++])
    if (shown < hits.length) {
      const more = button('继续查看（已显示 ' + shown + ' / ' + hits.length + ' 处）', () => {
        if (!valid() || shown !== end) return
        more.remove()
        appendBatch()
      }, 'primary')
      body.append(more)
      return
    }
    body.append(
      el(
        'div',
        'choice',
        el('b', '', '发布前再确认'),
        el(
          'p',
          'meta',
          '核对价格、数据来源、行业资质、肖像及音乐授权。涉及商业推广、AI 合成时核对发布平台的标识要求。',
        ),
        el(
          'small',
          '',
          '参考《中华人民共和国广告法》及《广告绝对化用语执法指南》。需结合具体语境判断。',
        ),
      ),
    )
    if (after && !blocked)
      body.append(button('已人工复核，继续生成', () => {
        if (!valid()) return
        close()
        return after()
      }, 'primary goOn'))
    else body.append(button('返回编辑', close, 'primary'))
  }
  appendBatch()
}
const templates = [
  [
    '好物介绍',
    '你是不是也遇到过【痛点】？\n今天试试【产品】。\n看这里，【演示具体操作】。\n适合【使用场景】，使用时注意【限制】。',
  ],
  [
    '知识科普',
    '【问题】到底是怎么回事？\n先看一个例子，【例子】。\n记住两点，第一，【要点】。第二，【要点】。\n资料来源是【来源】。',
  ],
  [
    '门店探访',
    '今天来到【城市】的【门店】。\n带你看看【真实体验】。\n【项目】的价格是【价格】，适用时间是【日期】。',
  ],
  [
    '经验分享',
    '以前我也常常【困扰】。\n后来我试了【做法】。\n我的实际感受是【感受】，也有【局限】。',
  ],
  [
    '活动预告',
    '【活动】将在【时间】开始。\n面向【人群】，参与方式是【步骤】。\n请留意【截止时间和条件】。',
  ],
]
function templateSheet() {
  show(
    '选择文案模板',
    el('p', 'meta', '在原稿后追加，发布前请用真实信息替换括号内容。'),
  )
  for (const [title, text] of templates)
    body.append(
      el(
        'div',
        'review',
        el('b', '', title),
        el('p', 'meta', text),
        button('使用模板', () => {
          writeText([draft().script, text].filter(Boolean).join('\n'))
          close()
        }),
      ),
    )
}
function findSheet() {
  const a = textField('', '查找内容'),
    b = textField('', '替换为，留空将删除')
  a.maxLength = b.maxLength = 2000
  show(
    '查找替换',
    a,
    b,
    button(
      '全部替换',
      () => {
        if (!a.value || !draft().script.includes(a.value))
          throw Error('未找到内容')
        writeText(draft().script.split(a.value).join(b.value))
        close()
      },
      'primary',
    ),
  )
}
function editSettings(data) {
  const result = { ai: data?.ai === true }
  for (const k of [...fields, 'visual', 'backdrop'])
    if (typeof data?.[k] === 'string' && data[k].length <= 2000)
      result[k] = data[k]
  if (
    Array.isArray(data?.cuts) &&
    data.cuts.length > 0 &&
    data.cuts.length <= 150 &&
    data.cuts.every(
      (c) =>
        Number.isFinite(c.start) &&
        Number.isFinite(c.end) &&
        c.start >= 0 &&
        c.end > c.start &&
        typeof c.text === 'string' &&
        c.text.length <= 2000,
    )
  )
    result.cuts = data.cuts.map(({ start, end, text }) => ({
      start,
      end,
      text,
    }))
  return result
}
async function reopen(job) {
  const d = editSettings(job.recipe || job), before = { font: 'white', place: 'low' } // of works that do not name a style
  d.ai &&= /\S/.test(job.script ?? '') // earlier versions kept it without a text
  const role = get(job.role)
  const original = get(d.visual)
  if (!d.visual && job.recipe) {
    const kept = await putAway(role.id)
    active = role.id
    drafts.delete(active)
    Object.assign(draft(), before, d)
    close()
    go('create')
    if (kept) toast(kept)
    return
  }
  if (
    !original ||
    original.role !== job.role ||
    !['image', 'video'].includes(original.kind)
  ) {
    const prior = drafts.get(job.role), snapshot = JSON.stringify(prior)
    const owner = recordMetadata(role), text = job.script
    const key = show(
      '原素材已移除',
      el('p', 'meta', '无法还原画面，仍可复制文案到角色的创作页。'),
      button(
        '仅复用文案',
        async () => {
          if (key !== token) return
          if (role?.kind !== 'role' || owner !== recordMetadata(get(job.role)) ||
              drafts.get(job.role) !== prior || JSON.stringify(prior) !== snapshot) staleData()
          if (typeof text !== 'string' || text.length > 2000) throw Error('无法复用这份文案，原稿已保留。')
          const kept = await putAway(role.id)
          active = role.id
          close()
          go('create')
          writeText(text, d.ai)
          if (kept) toast(kept)
        },
        'primary',
      ),
    )
    return
  }
  const kept = await putAway(role.id)
  active = role.id
  drafts.delete(active)
  const fresh = draft()
  Object.assign(fresh, before, d, { script: job.script })
  const missing =
    d.speaker &&
    !['original', 'mute'].includes(d.speaker) &&
    get(d.speaker)?.role !== active
  if (missing) fresh.speaker = 'mute'
  close()
  go('create')
  $('script').scrollIntoView({ block: 'center' })
  const words = kept + (missing || !job.recipe ? '原音轨设置不可用，请重新核对声音。' : '')
  if (words) toast(words)
}
function saved(role) {
  return role?.notes || []
}
function notesFull() { return saved(current()).length >= 30 }
function keepNote(d, r = current()) {
  return save({ ...r, notes: [{ id: uid(), created: Date.now(), recipe: editSettings(d) }, ...saved(r)] }, r)
}
// An unfinished text that makes room for another one goes to the drafts of its role, unless it is
// there or in a finished film already. The answer tells the person so.
async function putAway(id) {
  const d = drafts.get(id), role = get(id), text = JSON.stringify(editSettings(d)), before = { font: 'white', place: 'low' } // of works that do not name a style, see reopen()
  const same = (x) => !!x && JSON.stringify(editSettings({ ...blank(), ...before, ...editSettings(x) })) === text // a work of an earlier version has fewer settings
  if (!d?.script.trim() || saved(role).some((x) => same(x.recipe)) || all('job').some((x) => x.role === id && same(x.recipe))) return ''
  if (saved(role).length >= 30) throw Error('「' + role.name + '」的草稿已经存满 30 份，放不下没写完的文案。请先删除几份草稿。')
  await keepNote(d, role)
  return '「' + role.name + '」没写完的文案已放进草稿箱。'
}
// A text goes along to another role with its title, look and music. Picture, sound and cuts are
// those of that role.
async function takeText(from, to) {
  const d = drafts.get(from)
  if (from === to || !d?.script.trim()) return
  const there = drafts.get(to) || blank(), kept = await putAway(to), song = get(d.music), voice = get(there.speaker)
  const cuts = !there.script.trim() && there.cuts?.length === d.script.split('\n').length ? there.cuts : undefined
  const length = (x) => x.cuts ? '10' : x.seconds
  let music = d.music
  if (song) { // it was imported for the other role
    const own = all('music').find((x) => x.role === to && x.name === song.name && x.blob.size === song.blob.size) || { ...song, id: uid(), role: to, created: Date.now() }
    if (!get(own.id)) await save(own)
    music = own.id
  }
  drafts.set(to, { ...d, visual: there.visual, reference: there.reference, shapes: there.shapes, cuts, music,
    speaker: voice?.synthetic && voice.script !== d.script.trim() ? '' : there.speaker,
    seconds: cuts ? there.seconds : length(there.visual ? there : d),
    orientation: there.shapes ? there.orientation : d.shapes?.own || d.orientation,
    backdrop: rooms[d.backdrop] ? d.backdrop : there.backdrop })
  if (get(from)) Object.assign(d, { script: '', title: '', ai: false, undo: [] })
  else drafts.delete(from)
  if (kept) toast(kept)
}
async function saveNote() {
  const d = draft()
  if (!d.script.trim()) throw Error('请先输入文案')
  const r = current()
  if (!r) return roleForm(false, () => saveNote().catch(error))
  if (notesFull())
    throw Error('每个角色最多 30 份草稿，请先删除不需要的草稿')
  const btn = $('draftSave')
  btn.textContent = '保存中…'
  try {
    await keepNote(d)
  } finally {
    btn.textContent = '存草稿'
  }
  toast('文案和创作设置已保存到本机')
}
function notesSheet() {
  const role = current()
  const notes = saved(role)
  show(
    '草稿箱',
    el(
      'p',
      'meta',
      notes.length ? '当前角色 · ' + role.name : '当前角色没有本机草稿',
    ),
  )
  for (const x of notes)
    body.append(
      el(
        'div',
        'review',
        el('small', 'meta', new Date(x.created).toLocaleString('zh-CN')),
        el('p', '', x.recipe.script.slice(0, 90)),
        button('恢复草稿', () =>
          reopen({ ...x, role: role.id, script: x.recipe.script }),
        ),
        button(
          '删除',
          () =>
            ask('删除草稿', '这份本机草稿将被删除。', async () => {
              const now = get(role.id)
              await save({ ...now, notes: saved(now).filter((n) => n.id !== x.id) }, now)
              notesSheet()
            }),
          'danger',
        ),
      ),
    )
}

function parseSrt(input) {
  const parts = input
    .trim()
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
  if (parts.length > 150) throw Error('单次最多 150 句，请先分段')
  const result = []
  function time(t) {
    const [h, m, s, ms] = t.split(/[:,.]/).map(Number)
    if (m >= 60 || s >= 60) throw Error('请检查字幕时间码')
    return Math.round(((h * 60 + m) * 60 + s + ms / 1000) * 30)
  }
  for (const part of parts) {
    const match = part.match(
      /^(?:\d+\s+)?(\d\d:\d\d:\d\d[,.]\d{3})\s*-->\s*(\d\d:\d\d:\d\d[,.]\d{3})[^\n]*\n([\s\S]+)$/,
    )
    if (!match) throw Error('请导入带完整起止时间的 SRT 字幕文件')
    const start = time(match[1]),
      end = time(match[2]),
      text = match[3].replace(/\s+/g, ' ').trim()
    if (end <= start || start < (result.at(-1)?.end || 0) || !text)
      throw Error('字幕存在重叠、空句或无效时间，请检查后重试')
    result.push({ start, end, text })
  }
  return result
}
function cutSheet(cuts, source) {
  const d = draft(),
    video = source || get(d.visual)
  if (video?.kind !== 'video') throw Error('请先选择原视频画面')
  const edits = d.script.split('\n')
  let room = 1800 // a film has 60 seconds at most
  const rows = cuts.map((cut, i) => {
    const chk = Object.assign(el('input'), { type: 'checkbox', checked: (room -= cut.end - cut.start) >= 0 })
    const text =
      cuts === d.cuts && edits.length === cuts.length ? edits[i] : cut.text
    const node = el(
      'label',
      'cutrow',
      chk,
      el(
        'span',
        '',
        text,
        el(
          'small',
          '',
          (cut.start / 30).toFixed(2) +
            ' – ' +
            (cut.end / 30).toFixed(2) +
            ' 秒',
        ),
      ),
    )
    return { chk, node, cut: { ...cut, text } }
  })
  const status = el('p', 'tip')
  const selected = () => rows.filter((r) => r.chk.checked).map((r) => r.cut)
  const frames = () => selected().reduce((n, c) => n + c.end - c.start, 0)
  const sync = () =>
    (status.textContent =
      '保留 ' +
      selected().length +
      ' 句 · ' +
      (frames() / 30).toFixed(2) +
      ' 秒')
  sync()
  for (const r of rows) r.chk.onchange = sync
  show(
    video.design ? '按字幕剪画面' : '按字幕剪原片',
    el(
      'p',
      'meta',
      (video.talk ? '取消勾选会同时移除该句的画面和声音。' : video.design ? '取消勾选会移除该句的画面。' : '取消勾选会同时移除该句的画面和原声。') +
        '只拼接勾选的时间段，句间空白不保留。应用后将替换当前文案，保留原文件。' + (room < 0 ? '成片最长 60 秒，后面的句子先没有勾选，可以改选。' : ''),
    ),
    status,
    ...rows.map((r) => r.node),
    button(
      '应用到创作',
      () => {
        if (review && !review.valid(source)) return
        const spans = selected(),
          count = frames()
        if (count < 30 || count > 1800) throw Error('请保留 1 至 60 秒内容')
        const text = spans.map((x) => x.text).join('\n')
        if (text.length > 2000) throw Error('所选字幕超过 2000 字')
        if (d.visual !== video.id) startShape(d, video)
        d.visual = video.id
        d.cuts = spans
        d.seconds = String(Number((count / 30).toFixed(4)))
        if (!video.design || video.talk) d.speaker = 'original'
        else if (d.speaker === 'original') d.speaker = 'mute'
        writeText(text, spans.every((x) => edits.includes(x.text)) && d.ai)
        close()
        creation()
      },
      'primary',
    ),
  )
  const review = source && watchSpeech(d)
}
async function importText(file) {
  if (file.size > 1048576) throw Error('文本文件不能超过 1 MB')
  const key = token, role = active, d = draft()
  const { script, visual, cuts } = d
  const raw = await file.arrayBuffer()
  if (token !== key || role !== active || draft() !== d ||
      d.script !== script || d.visual !== visual || d.cuts !== cuts) return
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw)
  } catch {
    text = new TextDecoder('gb18030', { fatal: true }).decode(raw)
  }
  if (/\.srt$/i.test(file.name)) return cutSheet(parseSrt(text))
  writeText(unmarked(text.replace(/\r\n?/g, '\n')), text.includes(textMark))
  close()
}

function manualCuts() {
  const d = draft(),
    x = get(d.visual)
  if (x?.kind !== 'video') throw Error('请先选择原片视频')
  const player = media('video', src(x)),
    rows = el('div', 'marks'),
    status = el('p', 'meta'),
    marks = []
  player.preload = 'auto'
  const split = button(
    '在此分句',
    () => {
      if (!Number.isFinite(player.duration)) throw Error('请等待视频加载')
      const f = Math.round(player.currentTime * 30)
      if (
        f <= 0 ||
        f >= Math.floor(player.duration * 30 + 0.001) ||
        marks.includes(f)
      )
        throw Error('请在片段中间选择一个新位置')
      if (marks.length >= 149) throw Error('每次最多 150 段')
      player.pause()
      marks.push(f)
      marks.sort((a, b) => a - b)
      redraw()
    },
    'small dark',
  )
  const clear = button('清除分句', () => {
    marks.length = 0
    redraw()
  })
  function redraw() {
    rows.replaceChildren(
      ...marks.map((f) =>
        button(
          (f / 30).toFixed(2) + ' 秒 ×',
          () => {
            marks.splice(marks.indexOf(f), 1)
            redraw()
          },
          'small',
        ),
      ),
    )
    status.textContent =
      '已分为 ' + (marks.length + 1) + ' 段。点时间可移除分界。'
  }
  redraw()
  const copy = el('textarea')
  copy.rows = 4
  copy.placeholder = '按画面顺序每行写一句，下一步可选择保留的内容。'
  copy.maxLength = 2000
  copy.spellcheck = false
  copy.value = d.script
  show(
    '手动分句',
    player,
    el('div', 'line', split, clear),
    status,
    rows,
    copy,
    button(
      '选择要保留的片段',
      () => {
        player.pause()
        if (!Number.isFinite(player.duration)) throw Error('请等待视频加载')
        const lines = copy.value.trim().split('\n'),
          times = [0, ...marks, Math.floor(player.duration * 30 + 0.001)]
        if (lines.length !== times.length - 1 || lines.some((l) => !l.trim()))
          throw Error(
            '当前有 ' + (times.length - 1) + ' 段，请每段填写一行文案',
          )
        cutSheet(
          lines.map((l, i) => ({
            start: times[i],
            end: times[i + 1],
            text: l.trim(),
          })),
        )
      },
      'primary',
    ),
  )
}

function imports() {
  show(
    '导入文案',
    el(
      'p',
      'tip',
      'TXT 替换当前文案，支持 UTF-8 与 GB18030。SRT 可按时间码剪辑已选视频。',
    ),
    picker('选择 TXT 或 SRT 文件', '.txt,.srt', false, importText),
  )
}
function checkCut(d) {
  if (!d.cuts) return
  const lines = d.script.split('\n')
  if (lines.length !== d.cuts.length || (lines.some((s) => !s.trim()) &&
      !(d.cuts.length === 1 && d.font === 'off' &&
        (d.speaker === (get(d.visual)?.design && !get(d.visual).talk ? 'mute' : 'original') || (d.speaker === 'mute' && d.music)))))
    throw Error(uneven)
  if (get(d.visual)?.kind !== 'video') throw Error('分段剪辑需要原视频')
}
// What is wrong with a text, in one line for the message that stops it.
const worst = (text, drawn) => {
  const hit = review(text, drawn).find((x) => x.blocked)
  return hit ? '：“' + (hit.word.length > 30 ? hit.word.slice(0, 29) + '…' : hit.word) + '”。' + hit.reason : ''
}
// Words that order clothes, a place, a picture or a film stop here when it must not be drawn.
const drawable = (text, what) => { if (severe(text, true)) throw Error(what + '包含高风险内容，请先修改' + worst(text, true)) }
function runRender() {
  const d = draft(), film = get(d.visual)?.kind === 'video', clip = film && get(d.visual).design
  const dumb = clip && !get(d.visual).talk
  if (!d.script.trim() && !(d.font === 'off' && film && (d.speaker === (dumb ? 'mute' : 'original') || (d.speaker === 'mute' && d.music))))
    throw Error('请填写文案。没有文案时，请关闭字幕，并' + (dumb ? '选择无声。' : '保留原声或加上配乐。'))
  if (!get(d.visual)) throw Error('请先选择形象或视频')
  const issue = voiceIssue(d, get(d.speaker))
  if (issue) throw Error(issue)
  checkCut(d)
  if (
    /【(?:痛点|产品|演示具体操作|使用场景|限制|问题|例子|要点|来源|城市|门店|真实体验|项目|价格|日期|困扰|做法|感受|局限|活动|时间|人群|步骤|截止时间和条件)】/.test(
      d.script,
    )
  )
    throw Error('请先补充模板中的【占位内容】')
  for (const [text, where] of [[d.title || '', '标题'], [d.script, '']]) if (severe(text)) throw Error(where + '包含高风险内容，须先修改并重新检查' + worst(text))
  if (refusal(d) || flaws(d).length) {
    const approved = renderSnapshot(d)
    return checkSheet(() => {
      if (draft() !== d || renderSnapshot(d) !== approved) staleData()
      return generate()
    })
  }
  return generate()
}
// The card for subtitles, title and music lives in a file of its own, and so does the switch
// that shows on a large picture what the platforms cover.
const finishing = () => import('/artip/finish.js').then((x) => x.show(kit)).catch(() => toast('页面文件没有载入，请刷新后再试。'))
const framed = async () => { const x = await import('/artip/finish.js'); return (media, tall) => x.framed(kit, media, tall) }
async function previewCaption() {
  const d = draft(),
    visual = get(d.visual)
  if (!visual || !d.script.trim()) throw Error('请选择画面并填写文案')
  checkCut(d)
  // show() runs the active sheet's cleanup. Never let an older preview call
  // it after a new export has started or a different draft has been selected.
  // A new background takes a while when it is used for the first time, so its window opens at once.
  const status = d.backdrop ? el('p', 'tip') : null, stop = new AbortController()
  const key = status ? show('首帧预览', status) : token, role = active, page = tab, step = stage
  if (status) cleanup = () => stop.abort()
  const settings = editSettings(d)
  let left = false
  const leave = () => { left = true }
  const valid = () => !left && key === token && role === active && page === tab &&
    step === stage && draft() === d && get(visual.id) === visual &&
    JSON.stringify(editSettings(d)) === JSON.stringify(settings)
  window.addEventListener('pagehide', leave)
  try {
    const { preview } = await import('/artip/render.js')
    if (!valid()) return
    const scene = status ? await (await import('/artip/backdrop.js')).scene(kit, d, stop.signal, (text) => { status.textContent = text }) : undefined
    const canvas = await preview(visual, { ...settings, scene, audio: d.speaker === 'original' ? visual : get(d.speaker), song: get(d.music) }).finally(() => scene?.close()), large = await framed()
    if (!valid()) return
    show(
      '首帧预览',
      ...large(canvas, settings.orientation === 'portrait'),
      el('p', 'tip', '仅预览构图与首句样式，生成后请完整回放核对。'),
    )
  } catch (err) {
    if (!valid()) return
    status?.remove()
    throw err
  } finally {
    window.removeEventListener('pagehide', leave)
  }
}
let ascending = false
function sortDirection() {
  $('sortDir').textContent = ascending ? '↑' : '↓'
  const sort = $('order').value === 'role' ? '角色形象' : '生成时间'
  $('sortDir').setAttribute(
    'aria-label',
    sort + (ascending ? '升序，点击切换降序' : '降序，点击切换升序'),
  )
}
$('sortDir').onclick = () => {
  ascending = !ascending
  works()
}
$('movieIP').onclick = $('remix').onclick = pickMovie
on($('sourceTools'), () => {
  const x = get(draft().visual)
  movieForm(x.blob, x)
})
on($('manualCuts'), manualCuts)
$('templates').onclick = templateSheet
$('imports').onclick = imports
$('find').onclick = findSheet
$('risk').onclick = () => checkSheet()
on($('breaks'), () => {
  if (draft().cuts) throw Error('分段剪辑中请保留行数')
  writeText(
    draft()
      .script.replace(/[ \t]+/g, ' ')
      .replace(/([。？！!?；])\s*/gu, '$1\n')
      .replace(/\n+/g, '\n')
      .trim(),
  )
})
$('undo').onclick = () => {
  const d = draft()
  if (!d.undo?.length) return
  const last = d.undo.pop()
  writeText(last.script ?? last, !!last.ai, false) // of a text from another tab only the words are known
}
on($('draftSave'), saveNote)
$('draftOpen').onclick = notesSheet
on($('captionPreview'), previewCaption)

let activeExport = null
// A separate modal preserves the editor's active sheet, including unsaved
// downloads whose source URLs and approval are owned by the sheet.
const exportDialog = $('fileExport'), exportAction = $('exportAction')
const incompleteFile = '所选位置可能留有不完整的文件，请核对后再使用。'
function exportStatus(title, note) {
  $('exportTitle').textContent = title
  $('exportNote').textContent = note
}
function exportProgress(total, written) {
  const progress = $('exportProgress')
  const size = (n) => {
    if (n < 1000) return n + ' B'
    if (n < 1000000) return (n / 1000).toFixed(1) + ' KB'
    if (n < 1000000000) return (n / 1000000).toFixed(2) + ' MB'
    return (n / 1000000000).toFixed(2) + ' GB'
  }
  progress.max = total
  progress.value = written
  const percent = written === total ? 100 : Math.min(99, Math.floor(100 * written / total))
  $('exportBytes').textContent = size(written) + ' / ' + size(total)
  $('exportPercent').textContent = '已写入 ' + percent + '%'
  progress.setAttribute('aria-valuetext', '已写入 ' + written + ' 字节，共 ' + total + ' 字节')
}
function endExport(job, title, note, saved = false) {
  if (activeExport !== job) return
  activeExport = null
  if (!saved) {
    job.controller.abort()
    job.pending?.resolve(false)
    job.pending = null
    if (job.requested) {
      try { ArtIPExport.cancel(job.id) } catch { /* The WebView may be gone. */ }
    }
  }
  if (!title) {
    exportDialog.close()
    return
  }
  exportDialog.dataset.state = saved ? 'done' : 'stopped'
  exportAction.textContent = saved ? '完成' : '返回'
  $('exportMeter').hidden = !saved
  exportStatus(title, note + (!saved && job.writing ? incompleteFile : ''))
}
exportAction.onclick = () => {
  if (activeExport) endExport(activeExport, '已取消导出', '已停止发送数据。')
  else exportDialog.close()
}
exportDialog.oncancel = (e) => {
  e.preventDefault()
  exportAction.click()
}
window.addEventListener('pagehide', () => {
  if (activeExport) endExport(activeExport)
  else if (exportDialog.open) exportDialog.close()
})
// Picker acceptance and write completion are separate events. A true return
// from a bridge method only means that the operation was queued.
window.artipSaveReady = (id, ready) => {
  const job = activeExport
  if (!job || job.id !== id || !job.requested || typeof ready !== 'boolean') return false
  if (job.writing) return true
  if (!ready) {
    job.requested = false
    endExport(job)
    return true
  }
  job.writing = true
  exportStatus('正在写入文件', '请保持页面打开。取消后，所选位置可能留有不完整的文件。')
  writeExport(job)
  return true
}
window.artipExportResult = (id, token, ok) => {
  const job = activeExport
  if (!job || job.id !== id || !job.pending || job.pending.token !== token ||
      typeof ok !== 'boolean') return false
  job.pending.resolve(ok)
  job.pending = null
  return true
}
async function exportStep(job, submit) {
  if (activeExport !== job || job.pending) return false
  const token = uid()
  const result = new Promise((resolve) => { job.pending = { token, resolve } })
  try {
    if (!submit(token)) return false
    return await result
  } finally {
    job.pending = null
  }
}
async function writeExport(job) {
  const { id, blob } = job
  const chunk = 192 * 1024
  let reason = '文件读取不完整，请重新导出。'
  try {
    for (let i = 0; i < blob.size; i += chunk) {
      const end = Math.min(i + chunk, blob.size)
      reason = '文件读取不完整，请重新导出。'
      const block = new Uint8Array(await blob.slice(i, end).arrayBuffer())
      if ((i === 0 || end === blob.size) && job.verifyExport && activeExport === job)
        await job.verifyExport()
      else if (job.verifyPart && activeExport === job) await job.verifyPart()
      if (activeExport !== job) return
      if (block.length !== end - i) throw Error()
      let str = ''
      for (let j = 0; j < block.length; j += 8192)
        str += String.fromCharCode(...block.subarray(j, j + 8192))
      reason = '无法写入，请检查保存位置和剩余空间。'
      if (!await exportStep(job, (token) => ArtIPExport.writeAsync(id, token, i, btoa(str))))
        throw Error()
      if (activeExport !== job) return
      exportProgress(blob.size, end)
    }
    exportStatus('正在确认保存', '数据已写入，正在等待文件关闭。')
    if (job.verifyExport) await job.verifyExport()
    if (activeExport !== job) return
    reason = '未能确认文件已保存。'
    if (!await exportStep(job, (token) => ArtIPExport.finishAsync(id, token))) throw Error()
    endExport(job, '已保存到所选位置', '文件已保存，可以返回继续创作。', true)
  } catch (e) {
    endExport(job, '导出未完成', e.name === 'StaleDataError' ? e.message : reason)
  }
}
async function photoCapture(fn) {
  const m = el('video')
  m.playsInline = true
  m.muted = true
  show('拍摄形象', m)
  let stream
  const task = captureScope(() => {
    stopTracks(stream)
    m.srcObject = null
  })
  try {
    const granted = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    })
    if (!task.valid()) {
      stopTracks(granted)
      return task.finish()
    }
    stream = granted
    m.srcObject = stream
    await m.play()
    if (!task.valid()) return task.finish()
  } catch (err) {
    const visible = task.valid()
    task.finish()
    if (visible) throw err
    return
  }
  body.append(
    button(
      '拍照',
      async () => {
        if (!task.valid()) return task.finish()
        let blob
        try {
          blob = await captureFrame(m)
        } catch (err) {
          const visible = task.valid()
          task.finish()
          if (visible) throw err
          return
        }
        if (!task.valid()) return task.finish()
        task.finish()
        fn(new File([blob], '形象-' + Date.now() + '.png', { type: 'image/png' }))
      },
      'primary',
    ),
  )
}
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[download]')
  if (!a || !androidApp || !window.ArtIPExport || !a.href.startsWith('blob:'))
    return
  e.preventDefault()
  if (activeExport || exportDialog.open) return
  const job = {
    id: uid(), name: a.download, verifyExport: a.verifyExport, verifyPart: a.verifyPart, controller: new AbortController(),
  }
  activeExport = job
  try {
    exportDialog.dataset.state = 'running'
    exportAction.textContent = '取消导出'
    $('exportName').textContent = job.name
    $('exportMeter').hidden = true
    exportStatus('正在准备导出', '正在读取本机文件…')
    exportDialog.showModal()
    const response = await fetch(a.href, { signal: job.controller.signal })
    if (!response.ok) throw Error()
    if (activeExport !== job) return
    const blob = await response.blob()
    if (job.verifyExport && activeExport === job) await job.verifyExport()
    if (activeExport !== job) return
    if (!blob.size) throw Error()
    job.blob = blob
    exportProgress(blob.size, 0)
    $('exportMeter').hidden = false
    exportStatus('请选择保存位置', '如需保留在手机上，请选择本机文件夹。')
    job.requested = true
    if (!ArtIPExport.choose(job.id, job.name, blob.type, blob.size)) throw Error()
  } catch (err) {
    endExport(job, '导出失败', err.name === 'StaleDataError' ? err.message : '请重新打开文件后再试。')
  }
})

const androidApp = location.origin === 'https://appassets.androidplatform.net'
const cloudAvailable = false
// The owner's link to the public page carries a ticket for the studio on the owner's
// Mac. It is kept in this browser and leaves the address bar at once.
const remoteStudio = (() => {
  if (location.origin !== 'https://opengodai.github.io') return ''
  const valid = (ticket) => /^[0-9a-f]{32}\.[0-9a-f]{32}$/.test(ticket) ? ticket : ''
  try {
    const given = location.hash.startsWith('#studio=') ? valid(location.hash.slice(8)) : ''
    if (location.hash.startsWith('#studio=')) history.replaceState(null, '', location.pathname)
    if (given && given !== localStorage.getItem('artip-studio') &&
        confirm('这个链接会把此浏览器连到一台 Mac 上的 ArtIP 工作室，之后在 AI 功能里填写的内容会发给它。只在链接来自你自己时确认。'))
      localStorage.setItem('artip-studio', given)
    return valid(localStorage.getItem('artip-studio') || '')
  } catch { return '' }
})()
const remoteCopy = remoteStudio
  ? '你正在通过互联网使用自己 Mac 上的工作室。页面里写“本机工作室”或“这台 Mac”的处理都在那台 Mac 上完成，填写的内容、选用的图片、视频和录音、取回的结果经 Cloudflare 的加密通道传送。'
  : ''
if (remoteStudio) {
  const [note, key] = remoteStudio.split('.'), plain = fetch.bind(globalThis)
  let address
  // The Mac gets a new address whenever its tunnel starts, and leaves it in a note. GitHub hands
  // out an old copy of the note for five minutes, unless it is asked in words of its own.
  const find = () => address ||= plain('https://gist.githubusercontent.com/opengodai/' + note + '/raw/address?' + Date.now(),
    { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((res) => res.ok ? res.text() : '')
    .then((text) => {
      const found = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.exec(text.trim())
      if (!found) throw TypeError('The studio has left no address.')
      return found[0]
    })
  globalThis.artipRemote = true // speech.js asks the same studio
  globalThis.fetch = async (input, init = {}) => {
    if (typeof input !== 'string' || !input.startsWith('/artip/api/')) return plain(input, init)
    try {
      return await plain(await find() + input, { ...init, mode: 'cors', headers: { ...init.headers, 'X-ArtIP-Key': key } })
    } catch (err) {
      if (err.name !== 'AbortError') address = null // the Mac may have a new address by now
      throw err
    }
  }
}
const imageStudioAvailable = location.origin === 'http://127.0.0.1:18299' || !!remoteStudio
// An AI service that somebody has connected with a key of their own, see connect.js. It does
// what the owner's Mac does not do.
const serviceNames = { bailian: '阿里云百炼', agnes: 'Agnes AI' }, serviceDoes = { bailian: ['text', 'picture', 'film', 'talk', 'look', 'voice'], agnes: ['text', 'picture', 'film', 'look'] }
const aiWork = { text: 'AI 写文案', picture: 'AI 生成形象', film: 'AI 生成视频', talk: 'AI 口播', look: '分析视频风格', voice: 'AI 配音' }
// A key that was not to be remembered stays in its own window.
function ownService() {
  if (androidApp) return null
  try {
    const x = JSON.parse(sessionStorage.getItem('artip-service') || localStorage.getItem('artip-service'))
    return serviceDoes[x?.service] && [x.key, x.root].every((v) => v && typeof v === 'string') ? { service: x.service, key: x.key, root: x.root } : null
  } catch { return null }
}
let own = ownService()
const ownCopy = () => own ? '已连接你自己的' + serviceNames[own.service] + '账号。使用 AI 功能时，填写的文字和选用的图片由这个浏览器直接发给它，费用计入你的账户。'
    + '用到视频时，只发送其中的画面' + (serviceDoes[own.service].includes('voice') ? '和一段声音。' : '。') + (imageStudioAvailable ? '工作室在运行时，先用工作室。' : '导出和发布前检查都在这台设备上完成，在检查里让它通读一遍时，才会把标题和文案发给它。')
  : '导入、剪辑、字幕、发布前检查和导出都在这台设备上完成，不会发送任何内容。AI 功能要先连接你自己的 AI 服务。'
// labelStudio() replaces this text with one that names the provider.
let offlineCopy = imageStudioAvailable
  ? remoteCopy + '解析剪辑和生成图片会把填写的内容发给本机工作室配置的外部 AI 服务。服务名称读取后显示在这里。'
  : ''
let stage = 0
const modeNames = {
  write: '灵感成稿',
  polish: '口语润色',
  shorten: '按时长精简',
  storyboard: '分镜设计',
  director: '导演提示',
  title: '标题与摘要',
  review: '语境复核',
}
function setStage(n, scroll = true) {
  stage = n
  document.querySelectorAll('.stage').forEach((s, i) => (s.hidden = n !== i))
  document
    .querySelectorAll('[data-step]')
    .forEach((b, i) => b.setAttribute('aria-pressed', n === i))
  $('backStep').hidden = !n
  $('nextStep').hidden = n === 3
  $('nextStep').textContent = ['选择角色', '设置镜头', '预览与生成', ''][n]
  $('nextStep').append(icon('arrow'))
  document.querySelectorAll('audio,video').forEach((m) => m.pause())
  if (n === 2) backdropCard()
  const d = draft(),
    v = get(d.visual),
    audio = get(d.speaker),
    issue = voiceIssue(d, audio)
  $('recap').replaceChildren(
    el(
      'div',
      'line',
      el('b', '', '导出设置'),
      button('改文案', () => setStage(0)),
    ),
    el('p', 'summary', d.script || (d.font === 'off' && d.speaker === 'original' ? (v?.talk ? 'AI 口播 · 无字幕' : '原片同期声 · 无字幕')
      : d.font === 'off' && d.speaker === 'mute' && v?.kind === 'video' && (v.design || d.music) ? (v.design ? 'AI 生成画面' : '原片画面') + (d.music ? ' · 只有配乐，无字幕' : ' · 无声无字幕')
        : '还没有文案，请返回第一步输入。')),
    el(
      'small',
      '',
      (current()?.name || '未选角色') +
        ' · ' +
        (v ? nameOf(v) : '未选画面') +
        ' · ' +
        (issue ? '配音待更新' : audio ? nameOf(audio) :
          (d.speaker === 'original' ? (v?.talk ? '口播视频的声音' : '原声') : d.music ? '没有人声' : '无声 · 仅字幕')) +
        (d.backdrop ? ' · 背景 ' + roomName(d) : ''),
    ),
  )
  // Notes for shooting change nothing in a film by themselves. On the owner's Mac a film can be cut after them.
  if (n === 3 && imageStudioAvailable && v?.kind === 'video' && !v.design && directionText(d).trim())
    $('recap').append(el('p', 'tip', appliedDirections.get(d) === renderSnapshot(d) ? '已按拍摄提示剪好，并核对过。'
      : '拍摄提示没有用到这条成片上。要照着它剪，请在“镜头”里点“解析要求并核对剪辑”。'))
  if (n === 3 && v) {
    const clip = mediaOf(v)
    if (v.kind === 'video' && d.speaker !== 'original')
      clip.defaultMuted = clip.muted = true
    $('recap').append(el('p', 'meta', (v.design ? 'AI 生成的画面' : '原素材核对') + '，未应用剪辑、字幕' + (d.backdrop ? '、新背景' : '') + '或混音。'), clip)
    if (v.kind === 'video') slowNote(v).then((note) => { if (note && clip.isConnected) clip.after(el('p', 'tip', note)) })
    if (issue) $('recap').append(el('p', 'riskNote', issue))
    else if (audio?.kind === 'voice' && audio.role === active)
      $('recap').append(el('small', 'meta', '所选音轨 · 单独试听'), media('voice', src(audio)))
  }
  if (n === 3) finishing()
  if (scroll) scrollTo(0, 0)
  placed()
}
document
  .querySelectorAll('[data-step]')
  .forEach((b) => (b.onclick = () => setStage(+b.dataset.step)))
$('backStep').onclick = () => setStage(Math.max(0, stage - 1))
$('nextStep').onclick = () => setStage(Math.min(3, stage + 1))
// The numbers are those that Alibaba publishes for its models:
// https://help.aliyun.com/zh/model-studio/model-filing-information-publicity
const filedModels = '连接阿里云百炼时使用通义千问和通义万相的模型，阿里云公布的备案号是：通义千问大模型 ZheJiang-TongYiQianWen-20230901，通义万相大模型 Shanghai-TongYiWanXiang-202410090024。连接 Agnes AI 时使用它自己的模型，没有查到公开的备案号。'
const ownTerms = () => ownCopy() + (androidApp ? '' : '密钥只保存在这个浏览器里，只发给这家服务，可以随时在“我的”里断开。服务商按它自己的协议处理和保留收到的内容，删除这里的内容不会删除它那里的副本。提取出的声音存在你的百炼账户里，连接着这个账户时，删除视频、角色或全部数据会把它一起删除，也可以在“AI 服务”里删除。Agnes AI 可能在境外处理，免费服务的内容可能用于改进它的产品和模型。')
const legalRows = [
  [
    '使用范围',
    'ArtIP 由 OpenGodAI 开发，只面向成年人。本协议从 2027 年 1 月 2 日起生效，取代以前的版本。请只处理你有权使用的素材，素材和作品的权益仍归你。AI 的结果可能有错，请核实后再发布。禁止用来冒充他人、诈骗、侵权、逃避审核，或去掉 AI 生成标识。',
  ],
  [
    '素材和作品保存在哪里',
    () => androidApp
      ? '昵称、角色、选取的文件、草稿和作品保存在本机。安卓版内置语音模型，转写和配音在设备完成，选用参考音色时，在本机内存中提取人声特征用于合成，处理后释放，不上传。音色使用设置只在本机按录音文件摘要匹配，删除录音仍保留设置，备份不含这些设置。清空全部数据会清除设置，不会移除模型文件。导出备份为未加密文件。仅在你选择拍摄、录音或导入时请求权限，可在系统设置中撤回。保存文件时，请选择本机位置，若选择云盘，文件将由对应的服务商处理。'
      : '没有账号。昵称、角色、选取的文件、草稿和作品只保存在这个浏览器里。使用 AI 功能时会发送选用的内容，写在下面的“AI 服务”里。清除网站数据、换浏览器或换设备后就看不到了，浏览器也可能自动清理很久没有打开的网页数据，请在“我的”里定期备份。备份文件没有加密，里面有你的素材，请妥善保管。密钥、没写完的文案、没取回的 AI 视频和音色使用设置不在备份里。拍摄或录音时才会请求相机和麦克风的权限，可以在浏览器或系统设置里撤回。',
  ],
  ...(androidApp ? [] : [[
    '打开网页时',
    () => (imageStudioAvailable && !remoteStudio ? '网页由这台 Mac 上的 ArtIP 提供，打开时不连接别的网站。第一次用换背景时，会从 GitHub 或 Hugging Face 下载组件。' : '网页文件放在 GitHub Pages（GitHub, Inc.，美国）。打开网页时，GitHub 会收到你的 IP 地址、访问时间和浏览器信息，按它自己的隐私政策处理。第一次用换背景或提取文案时，还会从 GitHub、魔搭社区（ModelScope）或 Hugging Face 下载组件。') +
      'ArtIP 没有自己的服务器，不用 Cookie，没有广告，也不统计访问。在“参考视频风格”里点“取封面”或“显示播放器”时，浏览器会直接连接对应的视频平台，平台可能使用 Cookie，按它自己的规则处理。',
  ]]),
  [
    'AI 服务',
    () => cloudAvailable
      ? '仅当你主动选择 DeepSeek 并同意本次请求时，应用才将确认页中的文案、时长和镜头提示经 OpenGodAI 网关发送至 DeepSeek。不传输图片、视频、音轨。拒绝不影响本机编辑。网关不保存请求正文和密钥，为限制滥用，内存中按网络地址摘要记录当日次数。DeepSeek 可能在境外处理，并依其政策保留日志、文本和结果。'
      : imageStudioAvailable
        ? offlineCopy + '本机工作室直接连接 ' + studioName() + (studio?.claude ? ' 和 Claude（Anthropic）' : '') + '，只在内存中记录当日请求次数。对方可能在境外处理，并依其政策保留描述、图片和结果。' +
          (studio?.provider === 'agnes' ? 'Agnes AI 免费服务的内容可能用于改进其产品和模型。' : '') +
          (studio?.claude ? 'Claude 按所登录账户的隐私设置保留和使用文字，可在 claude.ai 的设置中更改。' : '') +
          (studio?.localVideo ? 'AI 视频由这台 Mac 上的 LTX-2.5 生成，生成程序不能联网，没有保存的视频在本机保留 7 天，过期的在下次打开 ArtIP 时清理。' : '') +
          (studio?.talk ? 'AI 口播用到的视频、声音和抠出的人物在工作室保留一天，之后自动清除。' : '') + (own ? ownTerms() : '')
        : ownTerms(),
  ],
  ...(androidApp ? [] : [['使用的模型', filedModels]]),
  ...(androidApp ? [] : [['换背景和提取文案', () => (imageStudioAvailable ? '换背景只在你的设备上处理，画面不会上传。提取文案由你自己 Mac 上的工作室完成' + (remoteStudio ? '，连不上时在你的设备上完成。' : '。') : '画面和声音只在你的设备上处理，不会上传。') + '第一次使用时要下载处理组件，来自 GitHub Pages、魔搭社区（ModelScope，中国）或 Hugging Face（美国），对方会收到你的 IP 地址、访问时间和浏览器信息。组件留在这个浏览器里，清空本机数据时一起删除。']]),
  [
    '人物的形象和声音',
    '使用别人的脸或声音之前，请告诉对方要用 AI 生成新的说话视频，并得到对方对此的单独同意。对方要求停止时，请删除对应的角色、声音和作品。不得使用未成年人的脸、声音或隐私。请不要上传证件、账号密码、住址、病历等敏感信息。',
  ],
  [
    'AI 生成标识',
    '用 AI 生成或合成的内容都会写明。成片从第一帧起，左上角一直显示“AI 生成合成”这类文字。单独保存的图片和片段同样带字，配音文件的结尾有一段短长短短的提示音，文件里还写入 AIGC 标识。请不要删除、遮挡或改动。发布到抖音、小红书、视频号等平台时，请勾选“内容由 AI 生成”这类声明。',
  ],
  [
    '内容规则',
    '不得制作宣扬恐怖暴力、毒品、色情、赌博、诈骗、宗教仇恨或侵害未成年人的内容。政治和公共信息请核实来源。文案检查只是辅助，不代表平台会通过审核。有疑问时请停止传播，先由人核实。',
  ],
  [
    '投诉和举报',
    '有人冒用你的形象或声音，或者你发现侵权、违法的内容，请用“我的”里的“投诉与举报”告诉我们。收到后 3 个工作日内回复，15 个工作日内给出结果。查询、更正、删除等其他问题，请写邮件到 ' + email + '。',
  ],
]
function legal() {
  show(
    '隐私与用户协议',
    ...legalRows.map(([title, copy]) =>
      el('div', 'policy', el('b', '', title), el('p', 'meta', typeof copy === 'string' ? copy : copy())),
    ),
    button('关闭', close, 'primary'),
  )
}
$('legal').onclick = $('privacyLink').onclick = legal
// What was agreed to once is not asked again: the use of the face and voice in a film, a picture or a
// recording, and each service that something is sent to. A new one of these is a new question.
const agreed = (key) => {
  try { return !!key && localStorage.getItem('artip-agreed-' + key) !== null } catch { return false }
}
const keepAnswer = (key, yes = true) => {
  try { yes ? localStorage.setItem('artip-agreed-' + key, '1') : localStorage.removeItem('artip-agreed-' + key) } catch { /* asked again */ }
}
function consent(text, key) {
  const box = el('input')
  box.type = 'checkbox'
  const node = el('label', 'consent', box, text)
  const reset = () => { box.checked = node.hidden = agreed(key) }
  box.onchange = () => { if (key) keepAnswer(key, box.checked) }
  reset()
  return { box, node, reset }
}
// What was taken out of a film is asked for with the film. What AI has made shows nobody.
const likenessKey = (x) => x && !x.design && !x.synthetic ? 'likeness-' + (x.originalId || x.id) : ''
// The one question about a face or a voice. chosen() is what the sheet would use now, reset() looks at it
// again. The tick that was just given stays in sight.
function likeness(chosen) {
  const { box, node } = consent('画面和声音里是我本人，或者我已告诉对方要用 AI 生成新的视频、图片或配音，并得到对方对此的单独同意。不使用未成年人的脸和声音。')
  let key
  const reset = () => {
    if (key === (key = likenessKey(chosen()))) return
    box.checked = node.hidden = !key || agreed(key)
  }
  box.onchange = () => keepAnswer(key, box.checked)
  reset()
  return { box, node, reset }
}
// Earlier versions kept the answer with the role. It counts for what the role holds now.
function answersOfRoles() {
  try {
    for (const name of Object.keys(localStorage)) {
      const [, role, service] = name.match(/^artip-agreed-(?:likeness|still)-([a-f0-9-]{36})-?(.*)/) || []
      if (get(role)?.kind !== 'role') continue
      for (const x of records) if (x.role === role && ['video', 'image', 'voice'].includes(x.kind) && likenessKey(x)) keepAnswer(likenessKey(x))
      if (service) keepAnswer('still-' + service)
      localStorage.removeItem(name)
    }
  } catch { /* asked again */ }
}
async function request(data, signal) {
  const helper = assistant(), local = helper === 'Claude'
  if (!helper) throw Error('AI 服务已经断开，未发送文案。请重新连接后再试。')
  if (data.consent !== true) throw Error('本次请求未获授权，未发送文案。')
  if (worker('text') === 'own') {
    const { consent: _, ...material } = data
    const [{ ask }, rules] = await Promise.all([import('/artip/services.js'), fetch('/artip/editor.txt').then((res) => res.ok ? res.text() : Promise.reject(Error('页面文件没有载入，请刷新后再试。')))])
    return ask(own, { system: rules + '中文使用全角标点。risks 每条不超过 100 字，decision 为 review 或 block 时至少写一条。', user: JSON.stringify(material), think: true, signal,
      schema: { type: 'object', properties: { decision: { type: 'string', enum: ['allow', 'review', 'block'] }, result: { type: 'string' }, risks: { type: 'array', items: { type: 'string' } } },
        required: ['decision', 'result', 'risks'], additionalProperties: false } })
  }
  const headers = {
    'Content-Type': 'application/json',
    'X-ArtIP-Consent': local ? 'claude-editor-v1' : '2026-12-14',
    ...(local ? { 'X-ArtIP-Claude-Model': studio.claude } : {}), // the one that the sheet names
  }

  let res
  try {
    res = await fetch('/artip/api/editor', {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      body: JSON.stringify(data),
      headers,
      signal,
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw Error((local ? '本机工作室没有回应。' : 'DeepSeek 暂时无法连接。') + '文案仍在本机，可以继续编辑。')
  }

  const result = await res
    .json()
    .catch(() => ({ error: '云端响应格式错误，请检查网络。' }))
  if (!res.ok || result?.error) throw Error((local && result?.error || '服务暂不可用，') + '原稿已保留。')
  return result
}
// Who does a kind of AI work: the owner's Mac, the service that somebody has connected, or
// nobody yet.
function worker(kind) {
  const mac = studio && !studioLost && { text: studio.claude, picture: true, film: studio.localVideo || studio.provider === 'agnes', talk: studio.talk, look: studio.look }[kind]
  return mac ? 'mac' : own && serviceDoes[own.service].includes(kind) ? 'own' : ''
}
// Who helps with the text: DeepSeek behind the public gateway, Claude through the
// local studio, the visitor's own service, or nobody.
function assistant() {
  if (cloudAvailable) return 'DeepSeek'
  return { mac: 'Claude', own: { bailian: '通义千问', agnes: 'Agnes' }[own?.service] }[worker('text')] || ''
}
let serviceSheet // the token of the sheet that shows what is connected
async function connectService(kind, then) {
  const { open } = await import('/artip/connect.js')
  serviceSheet = open(kit, { now: kind ? null : own, need: aiWork[kind], then, changed(conn) {
    useService(conn)
    showAssistant()
  }, leave: remoteStudio && !kind && (() => {
    localStorage.removeItem('artip-studio')
    location.reload() // the page was built for the Mac
  }) })
}
// What still has the connection from before at hand, an open sheet for example, must not go on
// with it: call() in services.js looks at gone.
function useService(conn) {
  if (own) own.gone = true
  own = conn
}
// An entry of the page: whoever can do it is asked, and without anybody a service is connected first.
async function start(kind) {
  const who = worker(kind)
  if (who === 'own') return withRole(async () => (await import(kind === 'talk' ? '/artip/talk.js' : '/artip/own.js')).open(kit, own, kind))
  if (who === 'mac' || (imageStudioAvailable && (!studio || studioLost)))
    return withStudio(() => worker(kind) !== 'mac' ? start(kind) : withRole({ picture: studio.pictures ? async () => (await import('/artip/own.js')).open(kit, null, kind) : imageSheet, film: videoSheet, talk: async () => (await import('/artip/talk.js')).open(kit, null) }[kind]))
  return connectService(kind, () => start(kind))
}
function directions(d) {
  return instructions
    .map((k, i) =>
      d[k]
        ? ['服装', '动作', '表情', '场景', '镜头', '语气', '光线', '道具'][i] +
          '：' +
          d[k]
        : '',
    )
    .filter(Boolean)
    .join('\n')
}
function readableText(value) {
  return typeof value === 'string' && /[^\s\u0085\u00ad\u200b-\u200f\u2060\ufeff]/u.test(value)
}
// The user can copy titles and storyboards even when there is no Adopt button.
// Validate the whole response before exposing any of it, including risk notes.
function checkedVerdict(out) {
  if (!out || !['allow', 'review', 'block'].includes(out.decision) ||
      typeof out.result !== 'string' || (out.decision !== 'block' && !readableText(out.result)) ||
      !Array.isArray(out.risks) || out.risks.length > 40 ||
      (out.decision !== 'allow' && !out.risks.length) ||
      out.risks.some((risk) => !readableText(risk) || [...risk].length > 300))
    throw Error('云端结果不完整，未采用。')
  if (severe(out.result) || out.risks.some(severe))
    return { decision: 'block', result: '', risks: ['内容包含高风险信息，未采用。请修改后重新检查。'] }
  return { decision: out.decision, result: out.decision === 'block' ? '' : out.result, risks: out.risks }
}
function aiSheet(mode) {
  const helper = assistant(), mine = worker('text') === 'own' && helper !== 'DeepSeek'
  if (!helper) return connectService('text', () => aiSheet(mode))
  const d = draft()
  const input = el('textarea')
  input.rows = 5
  input.maxLength = 2000
  input.spellcheck = false
  input.placeholder = '输入主题、受众和具体需求…'
  input.value = d.script
  const granted = consent('本人已成年，同意将上方文字、时长和下列镜头提示' + (helper === 'Claude'
    ? '发送给 Claude（Anthropic）处理本次请求，占用本机登录的 Claude 账户用量。'
    : mine ? '发送给' + serviceNames[own.service] + '处理。' : '经 OpenGodAI 网关发送给 DeepSeek 处理本次请求。'), 'text-' + helper)
  if (mine) granted.box.checked = granted.node.hidden = true // it was connected for this
  const notes = directions(d), owner = active, snapshot = renderSnapshot(d)
  const page = tab, step = stage
  const currentView = (id) => id === token && owner === active && tab === page && stage === step
  const validDraft = () => drafts.get(owner) === d && renderSnapshot(d) === snapshot
  // show() retires the previous sheet, including the request when its result opens.
  const watch = (id, controller) => {
    const leave = () => { if (token === id) close() }
    window.addEventListener('pagehide', leave)
    cleanup = () => {
      window.removeEventListener('pagehide', leave)
      controller?.abort()
    }
  }
  const terms = button('查看隐私协议', legal)
  const key = show(
    modeNames[mode],
    el('p', 'model', helper === 'Claude' ? 'Claude · ' + studio.claude : mine ? helper + ' · ' + serviceNames[own.service] : 'DeepSeek · Flash'),
    input,
    el('p', 'meta', notes || '没有附加镜头提示'),
    granted.node,
    terms,
  )
  const abort = new AbortController()
  watch(key, abort)
  const submit = button(
    '确认并请求 ' + helper,
    async () => {
      if (!currentView(key)) return
      if (!validDraft()) staleData()
      if (!granted.box.checked || !readableText(input.value))
        throw Error('请填写内容并确认本次处理')
      if (mode !== 'review' && [input.value, notes, input.value + '\n' + notes].some(severe))
        throw Error('输入包含高风险内容，请先修改' + worst(input.value + '\n' + notes))
      // Another sheet would end the request.
      input.readOnly = granted.box.disabled = terms.disabled = true
      submit.textContent = helper + ' 处理中…'
      try {
        let response
        try {
          response = await request(
            {
              mode,
              text: input.value,
              notes,
              seconds: Math.round(+d.seconds),
              consent: true,
            },
            abort.signal,
          )
        } catch (err) {
          if (currentView(key) && validDraft()) throw err
          return
        }
        if (!currentView(key)) return
        if (!validDraft()) staleData()
        const out = checkedVerdict(response)
        const decision = out.decision === 'allow' && out.risks.length ? 'review' : out.decision
        if (mode === 'review' && decision === 'block') {
          (await checking()).forbid(input.value, out.risks.join(' ') || '语境复核没有通过。')
          checkpoints(d)
        }
        const view = show(
          'AI 生成 · ' + modeNames[mode],
          el(
            'p',
            'model',
            {
              allow: '请核对事实和授权',
              review: '建议人工复核',
              block: '存在高风险，未采用',
            }[decision],
          ),
          ...out.risks.map((t) => el('p', 'riskNote', t)),
        )
        watch(view)
        if (decision === 'block' || !out.result) return
        const result = el('textarea')
        result.value = out.result
        result.rows = 9
        result.spellcheck = false
        body.append(result)
        const reviewed = consent('我已核对上述提示和当前文字。')
        const needsReview = () => decision === 'review' || review(result.value).length > 0
        const refresh = () => {
          reviewed.box.checked = false
          reviewed.node.hidden = !needsReview()
        }
        result.oninput = refresh
        refresh()
        body.append(reviewed.node)
        const ready = () => {
          if (!currentView(view)) return false
          if (!validDraft()) staleData()
          if (!readableText(result.value)) throw Error('当前内容不可采用或复制，请先复核并修改。')
          if (severe(result.value)) throw Error('内容包含高风险信息，请先修改' + worst(result.value))
          if (needsReview() && !reviewed.box.checked) throw Error('请先核对提示和文字。')
          return true
        }
        if (!['review', 'title', 'storyboard'].includes(mode))
          body.append(
            button(
              mode !== 'director' ? '采用为文案' : d.director?.trim() ? '替换现有导演提示' : '采用导演提示',
              () => {
                if (!ready()) return
                if (mode === 'director') {
                  if (result.value.length > 1000)
                    throw Error('请精简至 1000 字以内')
                  d.director = result.value
                  $('director').value = d.director
                  $('notes').open = true
                } else writeText(result.value, true)
                close()
                setStage(mode === 'director' ? 2 : 0)
              },
              'primary',
            ),
          )
        body.append(
          button('复制结果', async () => {
            if (!ready()) return
            const text = result.value
            const currentCopy = () => currentView(view) && validDraft() && result.value === text
            try {
              await navigator.clipboard.writeText(markText(text))
            } catch (err) {
              if (currentCopy()) throw err
              return
            }
            if (!currentCopy()) return
            close()
            toast('已复制，最后一行写明内容由 AI 生成')
          }),
        )
      } finally {
        input.readOnly = granted.box.disabled = terms.disabled = false
        submit.textContent = '确认并请求 ' + helper
      }
    },
    'primary',
  )
  body.append(submit)
}
// The studio process decides the provider. Until it answers, no model is named
// and the Agnes entries stay hidden.
let studio = null
let studioLost = false, asking // no answer, and the next look for one
if (cloudAvailable) {
  $('inspire').onclick = () => aiSheet('write')
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.onclick = () => aiSheet(b.dataset.mode)
  })
} else showAssistant()
// Without a service for the text its first entry leads to the connection of one.
function showAssistant() {
  const helper = assistant(), ask = (mode) => () => worker('text') === 'mac' ? withStudio(() => aiSheet(mode)) : aiSheet(mode)
  $('inspire').querySelector('span').replaceChildren(androidApp ? '文案模板' : '灵感成稿',
    el('small', '', helper ? helper + ' 创作' : androidApp ? '本机填写与修改' : '连接 AI 服务后使用'))
  on($('inspire'), androidApp ? templateSheet : ask('write'))
  $('templates').hidden = androidApp && !helper
  document.querySelectorAll('.airow, [data-mode]').forEach((b) => {
    b.hidden = !helper
    if (b.dataset.mode) on(b, ask(b.dataset.mode))
  })
  // A cached page of an earlier version has no element for the name.
  if (helper) $('semantic').querySelector('span').textContent = helper + ' 语境复核'
  $('script').placeholder = helper ? '写下主题或粘贴口播稿，也可以请 ' + helper + ' 起草…' : '写下主题、粘贴口播稿或选择文案模板…'
  $('director').placeholder = '写下节奏、运镜或表演要求' + (helper ? '，或让 ' + helper + ' 编排…' : '…')
}
if (imageStudioAvailable) {
  $('directionTools').hidden = false
  on($('planDirections'), () => withStudio(directionSheet))
  on($('designDirections'), () => withStudio(() => withRole(() => sceneSheet(true))))
  connect()
}
for (const [id, kind] of [['imageStudio', 'picture'], ['videoStudio', 'film'], ['talkStudio', 'talk']]) {
  $(id).hidden = androidApp
  on($(id), () => start(kind))
}
// The way to one's own Mac may be interrupted: it sleeps with the lid closed. The page says
// so and keeps asking.
async function connect() {
  clearTimeout(asking)
  try { await readStudio() } catch { lostStudio() }
}
function lostStudio() {
  studioLost = true
  $('talkTip').hidden = false
  $('talkTip').replaceChildren(remoteStudio ? '连不上你的 Mac。它可能合上了盖子、正在睡眠或没有联网，AI 功能暂时用不了，其他功能不受影响。Mac 醒来后会自动接通。'
    : '本机工作室没有回应，AI 功能暂时用不了。请检查它是否仍在运行。', button('现在重试', connect))
  clearTimeout(asking)
  if (remoteStudio) asking = setTimeout(connect, 15000)
}
async function readStudio() {
  const res = await fetch('/artip/api/studio', { credentials: 'omit', redirect: 'error', cache: 'no-store' })
  if (!res.ok) throw Error()
  studio = await res.json()
  studioLost = false
  labelStudio()
}
// The process may have been restarted with another provider since the page was
// opened. Nothing is sent to a provider that the page has not named yet.
async function withStudio(open) {
  const known = studio, named = studio?.provider, claude = studio?.claude, local = !!studio?.localVideo
  try {
    await readStudio()
  } catch {
    lostStudio()
    throw Error(remoteStudio ? '连不上你的 Mac。它可能合上了盖子、正在睡眠或没有联网，请唤醒后再试。'
      : '本机工作室没有回应，请检查它是否仍在运行。')
  }
  if (!known) return open() // what opens now names the service itself
  if (claude && !studio.claude)
    throw Error('本机工作室不再接入 Claude，文案助手已关闭，剪辑要求改由 ' + studioName() + ' 解析。')
  if (studio.provider !== named || studio.claude !== claude || !!studio.localVideo !== local)
    throw Error('本机工作室现在使用 ' + studioName() + (studio.claude ? '，文字由 Claude（' + studio.claude + '）处理' : '') +
      (studio.localVideo ? '，视频由这台 Mac 上的 LTX-2.5 生成' : '') + '，请核对页面说明后再试一次。')
  return open()
}
function studioName() {
  return studio ? (studio.provider === 'agnes' ? 'Agnes AI' : 'OpenAI') : '本机工作室配置的外部 AI 服务'
}
function agnesModel(kind) {
  if (studio?.provider !== 'agnes') return ''
  try {
    return localStorage.getItem('artip-agnes-' + kind + '-model') || studio.models[kind]
  } catch { return studio.models[kind] }
}
// A request asks for the provider and model that its sheet named when it was
// opened. The studio refuses it after a restart with another provider.
function studioRequest(kind) {
  if (kind === 'text' && studio?.claude) return { 'X-ArtIP-Provider': 'claude' }
  const model = agnesModel(kind)
  return { 'X-ArtIP-Provider': studio?.provider || '', ...(model ? { 'X-ArtIP-Agnes-Model': model } : {}) }
}
function labelStudio() {
  const agnes = studio?.provider === 'agnes', local = studio?.localVideo, waiting = videoTasks().length
  if (!studio) return
  $('imageModel').textContent = (agnes ? agnesModel('image') : 'GPT-Image-2.6') + ' · 用文字生成图片'
  $('talkTip').hidden = !studioLost
  if (agnes || local) $('videoModel').textContent = (local ? 'LTX-2.5' : agnesModel('video')) + ' · ' +
    (waiting ? waiting + ' 个任务待取回' : local ? '在这台 Mac 上生成' : '用文字生成视频')
  const terms = agnes ? '免费服务的内容可能用于改进其产品和模型，付费模型会扣除账户余额。' : '按 API 用量计费。'
  const claude = studio?.claude && 'Claude（Anthropic），占用本机登录的 Claude 账户用量。'
  $('directionCopy').textContent = '按原片剪辑，保留真人和同期声。点击解析会把导演提示与拍摄要求发给 ' +
    (claude || studioName() + '，' + terms) + '文案、音视频留在本机。'
  offlineCopy = remoteCopy + (claude ? '文案助手和解析剪辑会把文案、时长、导演提示和拍摄要求发给 ' + claude + '生成图片'
    : '解析剪辑会把导演提示和拍摄要求发给 ' + studioName() + '。生成图片') + (agnes && !local ? '或视频' : '') +
    '会' + (claude ? '把描述发给 ' + studioName() : '发送描述') + (studio.pictures ? '，照着图片改时还会发送那张图片' : '') + '，静态造型设计还会发送裁剪的头部参考和生成图。' + terms +
    (local ? 'AI 视频由这台 Mac 生成，' + (claude ? '只有请 Claude 改写时才发送描述。' : '描述不会发送。') : '') +
    (studio?.talk ? 'AI 口播会把所选视频交给工作室，一天后清除，不发给外部服务。' : '') +
    (studio?.look ? '分析视频风格会把选中的图片交给工作室，不保存，也不发给外部服务。' : '') +
    '发布前检查会把标题和文案交给工作室通读，不发给外部服务。' +
    (claude ? (studio?.talk ? '其余音视频留在本机。' : '音视频留在本机。') : '其余文案和音视频留在本机。')
  showAssistant()
}

// A plan applies only to the exact draft and selected footage that were reviewed.
const appliedDirections = new WeakMap()
const directionCache = new WeakMap()
function directionText(d) {
  return [d.director, directions(d)].filter(Boolean).join('\n')
}
function plannedEdit(items, text, d) {
  if (!Array.isArray(items) || !items.length || items.map(i => i.quote).join('') !== text)
    throw Error('要求没有完整覆盖，设置未改变。')
  const patch = { speaker: 'original' }
  const issues = new Set()
  const controls = {
    font: ['white', 'yellow', 'panel', 'off'],
    orientation: ['portrait', 'landscape'],
    place: ['high', 'middle', 'low'],
  }
  for (const item of items) {
    const { action, start, end } = item
    if (action === 'original') continue
    if (action === 'clip') {
      if (patch.cuts || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
          start < 0 || end - start < 1000 || end - start > 60000 || d.script.trim().includes('\n')) {
        issues.add('单区间剪辑需要一段文案和未分段的原片。多段请用时间轴编辑。')
        continue
      }
      const from = Math.round(start * .03), to = Math.round(end * .03)
      if (d.cuts && (d.cuts.length !== 1 || d.cuts[0].start !== from || d.cuts[0].end !== to)) {
        issues.add('原片已有不同的剪辑区间。请先退出分段，避免覆盖时间轴。')
        continue
      }
      patch.cuts = [{ start: from, end: to, text: d.script.trim() }]
      patch.seconds = String(+((to - from) / 30).toFixed(4))
      continue
    }
    const key = Object.keys(controls).find(k => controls[k].includes(action))
    if (!key) issues.add('有要求无法通过原片剪辑完成，请保留原稿或调整要求。')
    else if (patch[key] && patch[key] !== action) issues.add('同一设置出现冲突。')
    else patch[key] = action
  }
  if (!d.script.trim() && !patch.font && !patch.place) patch.font = 'off'
  if (!d.script.trim() && (patch.font || d.font) !== 'off') issues.add('请先在文案页填写需要显示的字幕。')
  if (patch.place && (patch.font || d.font) === 'off') issues.add('字幕关闭时无法设置位置。')
  return { patch, issues: [...issues] }
}
async function directionSheet() {
  const d = draft(), text = directionText(d)
  if (!text.trim()) throw Error('请填写导演提示或镜头要求。')
  if (get(d.visual)?.kind !== 'video' || get(d.visual).design) throw Error('请先选用真实原片。')
  const snapshot = renderSnapshot(d)
  const controller = new AbortController()
  const key = show('核对原片剪辑要求', el('p', 'tip', '正在逐项核对，原稿保持不变。较长的要求可能需要一两分钟…'))
  cleanup = () => controller.abort()
  const valid = () => token === key && draft() === d && snapshot === renderSnapshot(d)
  try {
    const cached = directionCache.get(d)
    let items = cached?.text === text ? cached.items : null
    if (!items) {
      const res = await fetch('/artip/api/directions', {
        method: 'POST', credentials: 'omit', redirect: 'error', signal: controller.signal,
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8', 'X-ArtIP-Consent': 'openai-directions-v1', ...studioRequest('text'),
        },
        body: text,
      })
      items = await res.json()
      if (!valid()) {
        if (key === token) staleData()
        return
      }
      if (!res.ok) throw Error(items.error || '未取得有效方案。')
    }
    const { patch, issues } = plannedEdit(items, text, d)
    const merged = { ...d, ...patch }
    directionCache.set(d, { text, items })
    const value = k => Array.from($(k).options).find(o => o.value === merged[k])?.text || merged[k]
    const timing = merged.cuts
      ? merged.cuts.map(c => (c.start / 30).toFixed(3) + '–' + (c.end / 30).toFixed(3) + ' 秒').join('、')
      : '从开头取 ' + merged.seconds + ' 秒'
    body.replaceChildren(
      ...items.map(i => el('div', 'policy', el('b', '', i.quote),
        el('p', 'meta', (i.action === 'pending' ? '未能执行 · ' : '') + i.reason))),
      ...issues.map(s => el('p', 'riskNote', s)),
    )
    if (!issues.length) body.append(
      el('p', 'tip', [timing, '原片同期声', value('orientation'), value('font'), value('place')].join(' · ')),
      el('p', 'meta', '原片人物与口型保持不变。文案仅用于字幕，剪辑按 30 帧时间轴取整。'),
      button('应用到剪辑设置', () => {
        if (!valid()) staleData()
        Object.assign(d, patch)
        close()
        creation()
        appliedDirections.set(d, renderSnapshot(d))
        setStage(3)
      }, 'primary'),
    )
    if (issues.length) body.append(button('带入静态造型设计', () => sceneSheet(true)))
    body.append(button('返回修改', close))
  } catch (e) {
    if (key === token) {
      body.replaceChildren()
      error(e instanceof TypeError ? Error('本机工作室没有回应，请检查它是否仍在运行。') : e)
    }
  }
}

// Shared between the director's notes and optional local still generator.
const wardrobe = [
  ['scene', '背景', '现代展厅', '社区街道', '办公室', '茶室', '庭院', '摄影棚'],
  ['motion', '站姿或坐姿', '自然站立', '侧身站立', '倚靠栏杆', '端坐', '放松靠坐', '坐在桌前'],
  ['motion', '动作', '双手自然下垂', '抬手介绍', '翻书', '双手握杯', '手扶桌面', '向前迈步'],
  ['expression', '表情', '轻微微笑', '专注倾听', '自然放松', '眉头微蹙'],
  ['expression', '五官', '保留眼型和鼻型', '眉毛微抬', '目视镜头', '视线略向左'],
  ['expression', '口形', '自然闭口', '微张嘴', '轻微露齿'],
  ['outfit', '发型', '低马尾', '短发', '长发披肩', '自然盘发'],
  ['outfit', '服装', '深蓝西装', '中式棉麻', '针织衫', '休闲衬衫', '工作服'],
  ['camera', '构图', '全身含双脚', '半身近景', '平视中景', '三分之二侧身'],
  ['light', '光线', '窗边柔光', '阴天漫射光', '黄昏逆光', '室内暖光'],
  ['props', '道具', '书本', '茶杯', '手机', '笔记本电脑'],
  ['scene', '身高与体型'],
]
function presetPanel(apply) {
  const panel = el('details', '', el('summary', '', '人物、造型与空间设置'))
  const grid = el('div', 'styles')
  const rows = wardrobe.map(([key, label, ...options]) => {
    const input = Object.assign(el('input'), { maxLength: 100, placeholder: label === '身高与体型' ? '已知时填写，如 168 cm' : '可自定义' })
    const pick = el('select')
    pick.add(new Option('自定义或不指定', ''))
    for (const name of options) pick.add(new Option(name, name))
    pick.onchange = () => { input.value = pick.value }
    input.oninput = () => { pick.value = '' }
    const group = el('label', '', label)
    if (options.length) group.append(pick)
    group.append(input)
    grid.append(group)
    return { key, label, input }
  })
  const selected = () => rows.filter(r => r.input.value.trim()).map(r => ({
    key: r.key, label: r.label, value: r.input.value.trim(),
  }))
  panel.append(grid, el('small', '', '未填写的身高和体型无法从半身画面确定。单张画面的动作只表现一个瞬间。'))
  if (apply) panel.append(button('写进拍摄提示', () => apply(selected())))
  return { panel, selected }
}
// What a field is called already is not written into it once more.
const named = new Set(['背景', '动作', '表情', '服装', '光线', '道具'])
function fillDirections(rows) {
  const next = {}
  for (const { key, label, value } of rows) {
    const previous = next[key] ?? $(key).value
    next[key] = [previous, (named.has(label) ? '' : label + '：') + value].filter(Boolean).join('；')
    if (next[key].length > $(key).maxLength) throw Error(label + '要求过长，未改动原稿。')
  }
  for (const [key, value] of Object.entries(next)) {
    $(key).value = value
    $(key).oninput()
  }
  if (rows.length) toast('已写进拍摄提示。成片里的画面不会因此改变。')
}
$('direction').before(presetPanel(fillDirections).panel)

function sceneSheet(fromDirector = false) {
  const d = draft()
  const original = get(d.visual)?.kind === 'video' ? d.visual : d.reference
  const photos = assets('image').filter(x => !x.design && !x.name.startsWith('AI场景-'))
    .sort((a, b) => Number(b.originalId === original) - Number(a.originalId === original))
  if (!photos.length) {
    show('静态造型设计', el('p', 'tip', '请先从视频提取一张清晰正脸，保存到当前角色。'))
    return
  }
  const select = el('select')
  photos.forEach((p, i) => select.add(new Option(p.name, i)))
  const custom = presetPanel()
  const frame = el('canvas', 'scene-frame')
  const crop = el('canvas', 'scene-crop')
  const context = frame.getContext('2d')
  const width = Object.assign(el('input'), { type: 'range', min: 40, max: 216, value: 74 })
  const height = Object.assign(el('input'), { type: 'range', min: 60, max: 266, value: 102 })
  const top = Object.assign(el('input'), { type: 'range', min: 200, max: 600, value: 370 })
  const prompt = Object.assign(el('textarea'), { rows: 3, maxLength: 2000,
    placeholder: '自由描述风格、姿态、背景、衣着、手势和景别。例如，站在画廊里，穿藏蓝西装，右手摊开介绍作品。' })
  if (fromDirector) prompt.value = directionText(d)
  const status = el('p', 'tip')
  status.setAttribute('role', 'status')
  const rights = likeness(() => photos[select.selectedIndex])
  const grant = consent('我同意将头部裁剪图、描述和生成图发送给 ' + studioName() + ' 处理。', 'still-' + studioName())
  const asked = studioRequest('image')
  let photo, x, y, revision = 0, busy = false
  const paint = () => {
    if (!photo || busy) return
    context.drawImage(photo, 0, 0)
    const rx = +width.value, ry = +height.value
    const w = Math.round(rx * 1.2), h = Math.round(ry * 1.2)
    const valid = x >= w && y >= h && x + w <= frame.width && y + h <= frame.height &&
      ry >= rx && ry <= rx * 2 && h <= +top.value
    context.beginPath()
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    context.lineWidth = Math.max(2, frame.width / 300)
    context.strokeStyle = valid ? '#00e4ad' : '#ff463a'
    context.stroke()
    submit.disabled = !valid
    crop.hidden = !valid
    status.textContent = valid ? '' : '请调整位置和宽高，让整个头部落在画面内。'
    if (!valid) return
    crop.width = 2 * w
    crop.height = 2 * h
    crop.getContext('2d').drawImage(photo, x - w, y - h, 2 * w, 2 * h, 0, 0, 2 * w, 2 * h)
  }
  select.onchange = async () => {
    const id = ++revision
    rights.reset()
    photo?.close()
    photo = null
    frame.width = 0
    crop.hidden = submit.disabled = true
    try {
      const bitmap = await createImageBitmap(photos[select.selectedIndex].blob)
      if (id !== revision) return bitmap.close()
      photo = bitmap
      frame.width = bitmap.width
      frame.height = bitmap.height
      width.value = Math.round(Math.min(216, frame.width * .104))
      height.value = Math.round(+width.value * 1.4)
      x = Math.round(frame.width / 2)
      y = Math.round(frame.height * .4)
      paint()
    } catch {
      if (id === revision) status.textContent = '无法读取图片，请换一帧。'
    }
  }
  frame.onclick = (e) => {
    if (!photo || busy) return
    const rect = frame.getBoundingClientRect()
    x = Math.round((e.clientX - rect.left) * frame.width / rect.width)
    y = Math.round((e.clientY - rect.top) * frame.height / rect.height)
    paint()
  }
  width.oninput = height.oninput = top.oninput = paint
  const submit = button('生成并检查静态设计稿', async () => {
    const text = prompt.value.trim()
    const settings = custom.selected()
    const description = [text, ...settings.map(r => r.label + '：' + r.value)].filter(Boolean).join('\n')
    if (!description || description.length > 2000) throw Error('请填写场景，合计最多 2000 字。')
    drawable(description, '场景的描述')
    if (!rights.box.checked) throw Error('请先确认可以使用这个形象。')
    if (!grant.box.checked) throw Error('请先同意把头部裁剪图和描述发送给 ' + studioName() + '。')
    const regions = ['五官','表情','口形','发型'].filter(k =>
      description.split(/[；，。\n]/).some(line => {
        const value = line.split(k + '：')[1]?.trim()
        return value && !/^(保留|原样|不变|不改|原片)/.test(value)
      }))
    const selected = photos[select.selectedIndex]
    const voice = selected.originalId && assets('voice').find(v => v.originalId === selected.originalId && recorded(v))
    const snapshot = renderSnapshot(d)
    if (!photo || crop.hidden || busy) return
    const controller = new AbortController()
    const task = captureScope(() => controller.abort())
    const lock = (value) => {
      busy = value
      custom.panel.inert = value
      for (const field of [select, width, height, top, prompt, rights.box, grant.box]) field.disabled = value
    }
    lock(true)
    body.querySelector('.error')?.remove()
    status.textContent = '正在生成，关闭后已发出的请求仍可能计费。'
    try {
      const result = await fetch('/artip/api/images/scene', {
        method: 'POST', credentials: 'omit', redirect: 'error', signal: controller.signal,
        headers: {
          'Content-Type': 'application/json', 'X-ArtIP-Consent': 'openai-scene-v2', ...asked,
        },
        body: JSON.stringify({ prompt: description, regions, top: +top.value, crop: crop.toDataURL().split(',')[1] }),
      })
      if (!result.ok) throw Error((await result.json()).error || '生成失败，请检查用量。')
      const blob = await result.blob()
      if (blob.type !== 'image/png' || !blob.size) throw Error('未收到有效图片。')
      if (!task.valid()) {
        if (token === sheetKey) staleData()
        return
      }
      if (renderSnapshot(d) !== snapshot || recordMetadata(get(selected.id)) !== recordMetadata(selected)) staleData()
      add('image', new File([blob], 'AI场景-' + Date.now() + '.png', { type: blob.type }), null, {
        voice: voice?.id,
        note: '静态设计稿已通过自动检查。' + (voice ? '保存后选用同一原片的参考音频，口形不随音轨变化。'
          : '未找到配对原声，将按无声保存。') + '请核对人物和场景。',
      })
    } catch (err) {
      if (token === sheetKey) error(err instanceof TypeError ? Error('连接中断，请先检查用量。') : err)
    } finally {
      task.finish()
      lock(false)
      status.textContent = ''
    }
  }, 'primary')
  const sheetKey = show('静态造型设计', el('label', '', '选择原片提取的形象', select),
    el('small', '', '点按脸部中心，调整椭圆覆盖发顶到下巴。每次生成请从原片选帧。'), frame,
    el('div', 'split', el('label', '', '头部宽度', width), el('label', '', '头部高度', height)),
    el('label', '', '成图中头部位置 · 从上到下', top), crop,
    custom.panel, el('label', '', '补充场景要求', prompt),
    el('p', 'tip', (agnesModel('image') || 'Sunburst') + ' 静态设计稿 · 通过上方设置指定五官、表情、口形或发型时允许重绘对应区域，可能改变相貌。生成和比例检查会把裁剪的头部参考、描述和生成图发给 ' + studioName() +
      (agnesModel('image') ? '，免费服务的内容可能用于改进其产品和模型，付费模型会扣除账户余额。' : '，分别按 API 用量计费。') + '原视频与声音留在本机。保存前请核对人物与环境。'),
    rights.node, grant.node, status, submit)
  cleanup = () => { revision++; photo?.close() }
  select.onchange()
}

function imageSheet() {
  const agnes = agnesModel('image'), asked = studioRequest('image')
  const prompt = el('textarea')
  prompt.maxLength = 2000
  prompt.rows = 4
  prompt.spellcheck = false
  prompt.placeholder = '例如，一只背着小邮包的水獭，水彩插画，浅色背景'
  const model = el('select')
  model.append(new Option('Sunburst · 细节刻画', 'sunburst'), new Option('Flare · 快速试稿', 'flare'))
  const grant = consent('我同意将描述发送给 ' + studioName() + (agnes ? ' 生成图片。' : '，并使用 API 额度生成图片。'), 'picture-' + studioName())
  const status = el('p', 'tip')
  status.setAttribute('role', 'status')
  const submit = button('生成并预览', async () => {
    const text = prompt.value.trim()
    if (!text) throw Error('请先填写图片描述。')
    drawable(text, '图片描述')
    if (!grant.box.checked) throw Error('请先确认本次生图授权。')
    const variant = model.value
    const control = new AbortController()
    const task = captureScope(() => control.abort())
    prompt.disabled = model.disabled = grant.box.disabled = true
    body.querySelector('.error')?.remove()
    status.textContent = '正在生成…关闭将停止等待，已发出的请求仍可能计费。'
    try {
      const response = await fetch('/artip/api/images/' + variant, {
        method: 'POST',
        signal: control.signal,
        credentials: 'omit',
        redirect: 'error',
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8', 'X-ArtIP-Consent': 'openai-image-v1', ...asked,
        },
        body: text,
      })
      if (!response.ok) throw Error((await response.json()).error || '生图失败，请检查用量。')
      const blob = await response.blob()
      if (blob.type !== 'image/png' || !blob.size) throw Error('未收到有效图片。')
      if (!task.valid()) {
        if (token === sheetKey) staleData()
        return
      }
      const name = 'AI生成-' + (agnes || variant) + '-' + Date.now() + '.png'
      add('image', new File([blob], name, { type: 'image/png' }), null,
        { note: 'AI 生成的图片，不是真实拍摄。保存时写入生成标识，用它导出的成片会带可见标识。' })
    } catch (err) {
      if (token === sheetKey) error(err instanceof TypeError ? Error('生图连接中断，请先检查用量。') : err)
    } finally {
      task.finish()
      status.textContent = ''
      prompt.disabled = model.disabled = grant.box.disabled = false
    }
  }, 'primary')
  const sheetKey = show('AI 生成形象',
    button('静态造型设计 · 从角色原片选帧', () => sceneSheet()),
    agnes ? el('p', 'meta', '模型 · ' + agnes) : el('label', '', 'GPT-Image-2.6', model),
    el('label', '', '图片描述', prompt),
    el('p', 'tip', agnes
      ? '1024 × 1024 · 仅发送文字，请勿填写私密信息。没有写明国家或地区时，会补一句人物是当代中国人。免费服务的内容可能用于改进其产品和模型，付费模型会扣除账户余额。'
      : '1024 × 1024 · 低画质试稿。仅发送文字，请勿填写私密信息。没有写明国家或地区时，会补一句人物是当代中国人。按 OpenAI API 用量计费。'),
    grant.node, status, submit)
  prompt.focus()
}

// A video job runs for minutes at the provider. Only its number and settings
// are kept here, so closing the sheet or the browser does not lose it.
const videoTaskStore = 'artip-agnes-videos'
// US dollars per second on the provider's price page, read on 2026-12-24.
const videoPrices = {
  'agnes-video-2.5-flash': { '720P': 0 },
  'agnes-video-2.5': { '720P': .025, '1080P': .04, '2K': .055 },
  'agnes-video-3.0-preview': { '1080P': .08 },
}
// A submission outlives its sheet. Until it is answered no second one is sent,
// and what happened is told in the next video sheet.
let videoPrompt = '', videoPending = false, videoNotice = '', refreshVideos = null
// The last detailed description with the person's own changes.
let videoShot = null
function videoTasks() {
  try {
    const rows = JSON.parse(localStorage.getItem(videoTaskStore) || '[]')
    return Array.isArray(rows) ? rows.filter((x) => Number.isSafeInteger(x?.created) &&
      [x.id, x.model, x.note, x.seconds].every((v) => v && typeof v === 'string')) : []
  } catch { return [] }
}
function keepVideoTasks(change) {
  localStorage.setItem(videoTaskStore, JSON.stringify(change(videoTasks())))
  labelStudio()
}
function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const stop = () => {
      clearTimeout(id)
      reject(signal.reason)
    }
    const id = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, ms)
    signal.addEventListener('abort', stop, { once: true })
  })
}
const madeHere = (model) => model === 'ltx-2.5'
// LTX-2.5 draws 24 pictures a second in blocks of 64 pixels. The studio cuts the
// surplus off.
const drawnSize = { '720 × 1280': '768 × 1280', '1280 × 720': '1280 × 768' }
function drawnFacts(measured) {
  const [size, ...rest] = measured.split(' · ')
  return drawnSize[size] ? [drawnSize[size], ...rest].join(' · ') + '，裁成 ' + size : measured
}
const smoothFacts = (measured) => drawnFacts(measured.replace(/[\d.]+ fps/, '24 fps')) + '，已在本机补帧到 30 fps'
const labelled = async (...clip) => (await import('/artip/render.js')).markGenerated(...clip)
// A long text is said in several clips. Each has a number of its own.
const jobsOf = (task) => task.pieces || [task]
const jobData = (task, job = task) => ({ video_id: job.id, model: job.model })
// What was ordered with the key of a visitor is followed and fetched there.
const ordered = async (what, ...more) => (await import('/artip/orders.js'))[what](kit, ...more)
const dropClip = (task) => Promise.all(jobsOf(task).map((job) => videoRequest('video-remove', jobData(task, job))))
// A clip goes to the converter on this computer. Settings go to the model on this
// computer or to the routes that call Agnes.
async function videoRequest(path, data, signal, type = 'json') {
  const clip = data instanceof Blob, here = madeHere(data.model)
  let reply
  try {
    const res = await fetch('/artip/api/' + (clip ? '' : here ? 'ltx/' : 'agnes/') + path, {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': clip ? 'video/mp4' : 'application/json',
        'X-ArtIP-Consent': clip ? 'local-motion-v1' : here ? 'ltx-video-v1' : 'agnes-video-v1' },
      body: clip ? data : JSON.stringify(data),
    })
    reply = await (res.ok ? res[type]() : res.json())
    if (res.ok) return reply
  } catch {
    throw Object.assign(Error('本机工作室没有完整回应。'), { lost: true })
  }
  throw Object.assign(Error(reply?.error || '本机工作室返回了无效结果。'), { retry: reply?.retry === true, code: reply?.code })
}
// A full queue is answered without creating a job, so the same request may be
// sent again. The free queue can stay full for hours, so the waits grow from half
// a minute to ten. A request that costs money is not sent that much later.
// After an unclear answer a job may be running: never resend.
async function submitVideo(data, signal, note) {
  const free = videoPrices[data.model]?.[data.size] === 0
  const end = Date.now() + (free ? 6 : .5) * 3600000
  // Closing the sheet or the page must not cut this call off, or the number
  // of a job that was created would be lost.
  const stay = (e) => e.preventDefault()
  for (let n = 1; ; n++) {
    let reply
    try {
      note('正在提交…')
      window.addEventListener('beforeunload', stay)
      reply = await videoRequest('videos', data).finally(() => window.removeEventListener('beforeunload', stay))
    } catch (err) {
      if (err.lost)
        throw Error('与本机工作室的连接中断，任务可能已经创建。请先查看 Agnes 账户记录，再决定是否重新提交。')
      // Another tab may be submitting while this one waits for its next turn. On
      // a first try the running request can be this very job, sent before the
      // page was loaded again.
      if (err.code === 'busy' && n === 1)
        throw Error('本机工作室正在提交另一项请求。如果刚才重新载入过页面，任务可能已经创建，请先查看 Agnes 账户记录，再决定是否重新提交。')
      if (!(err.retry || err.code === 'busy') || signal.aborted) throw err
      const wait = Math.min(30 * 2 ** (n - 1), 600), next = Date.now() + wait * 1000
      const over = Error(err.message + '已尝试 ' + n + ' 次，自动重试已到时限，请换个时间再提交。')
      if (next > end) throw over
      const why = err.message + (free && err.code === 'video_queue_full' ? '免费队列可能连续几小时都是满的，' : '')
      for (let left = wait; left > 0; left = Math.ceil((next - Date.now()) / 1000)) {
        note(why + '已尝试 ' + n + ' 次，' + (left > 90 ? Math.ceil(left / 60) + ' 分钟' : left + ' 秒') + '后自动重试。关闭窗口即停止。')
        await pause(1000, signal)
      }
      if (Date.now() > end) throw over // the computer slept through the wait
      continue
    }
    const task = { id: reply.video_id, model: reply.model, seconds: reply.seconds,
      note: data.prompt.slice(0, 40), created: Date.now() }
    try {
      keepVideoTasks((rows) => [task, ...rows])
    } catch { task.unsaved = true }
    return task
  }
}
function videoSheet() {
  if (studio?.localVideo) return localVideoSheet()
  const model = agnesModel('video'), control = new AbortController()
  if (!model) throw Error('本机工作室现在使用 OpenAI，不能生成视频。')
  const prompt = Object.assign(el('textarea'), { maxLength: 2000, rows: 4, value: videoPrompt,
    placeholder: '例如，清晨的海边灯塔，海浪拍打礁石，镜头平稳向前推进，自然光' })
  const seconds = el('select'), ratio = el('select'), size = el('select')
  for (let n = 4; n <= 12; n++) seconds.add(new Option(n + ' 秒', String(n)))
  seconds.value = '10'
  ratio.append(new Option('竖屏 9∶16', '9:16'), new Option('横屏 16∶9', '16:9'))
  ratio.value = draft().orientation === 'landscape' ? '16:9' : '9:16'
  const sizes = studio.sizes[model] || studio.sizes['']
  for (const name of sizes) size.add(new Option(name, name))
  size.value = sizes[0]
  // A clip that costs money is confirmed each time, a free one once.
  const terms = el('span'), free = sizes.every((name) => videoPrices[model]?.[name] === 0)
  const grant = consent(terms, free && 'video-' + model), price = el('p', 'meta'), status = el('p', 'tip')
  status.setAttribute('role', 'status')
  const reset = () => {
    const rate = videoPrices[model]?.[size.value]
    videoPrompt = prompt.value
    grant.reset()
    price.textContent = '模型 · ' + model + '。' + (rate === undefined ? '没有核对过它的价格，可能扣除账户余额，请先查看 Agnes 价目。'
      : (rate ? '按 2026 年 12 月 24 日官方标价，本次约 ' + (rate * seconds.value).toFixed(2) + ' 美元，'
        : '2026 年 12 月 24 日官方标价为限时免费，') + '实际费用以 Agnes 账单为准。')
    terms.textContent = '我同意将描述发送给 Agnes AI 生成一段视频' + (rate === 0 ? '。' : '，并承担本次费用。') +
      (['1080P', '2K'].includes(size.value) ? ''
        : '我知道画面为 ' + size.value + '，低于成片的 1080p，导出时只会放大，不会增加细节。')
  }
  prompt.oninput = seconds.onchange = ratio.onchange = size.onchange = reset
  reset()
  const submit = button('提交生成', async () => {
    const text = prompt.value.trim()
    if (videoPending) throw Error('上一项仍在提交，请等待结果。')
    if (!text) throw Error('请先填写画面描述。')
    drawable(text, '画面描述')
    if (!grant.box.checked) throw Error('请先确认本次生成。')
    const fields = [prompt, seconds, ratio, size, grant.box]
    grant.reset()
    for (const field of fields) field.disabled = true
    body.querySelector('.error')?.remove()
    videoNotice = ''
    refresh()
    videoPending = true
    let task
    try {
      const advice = await checked(text, control.signal)
      task = await submitVideo({ model, prompt: text, seconds: seconds.value,
        aspect_ratio: ratio.value, size: size.value }, control.signal, (t) => { status.textContent = t })
      if (advice) task.advice = advice
    } catch (err) {
      if (key === token) throw err
      if (err === control.signal.reason) { // left while waiting for the next try
        videoNotice = '上一次提交：已停止自动重试，任务没有创建。'
        return
      }
      videoNotice = '上一次提交：' + err.message
    } finally {
      videoPending = false
      for (const field of fields) field.disabled = false
      status.textContent = ''
    }
    if (task?.unsaved) videoNotice = '视频任务已提交，但本机无法保存记录。请记下编号 ' + task.id + '。'
    if (task && (key === token || task.unsaved && !sheet.open)) videoTask(task)
    else if (refreshVideos) {
      body.querySelector('.error')?.remove()
      refreshVideos()
    } else toast(videoNotice || 'AI 视频任务已提交，可从“AI 生成视频”继续查看。')
  }, 'primary')
  const waiting = el('div')
  const refresh = () => waiting.replaceChildren(
    ...(videoPending ? [el('p', 'riskNote', '上一项仍在提交，请等待结果。')] : []),
    ...(videoNotice ? [el('p', 'riskNote', videoNotice)] : []), ...taskRows())
  refresh()
  const key = show('AI 生成视频', waiting,
    el('label', '', '画面描述', prompt),
    el('div', 'split', el('label', '', '时长', seconds), el('label', '', '画幅', ratio), el('label', '', '画质', size)),
    price,
    el('p', 'tip', '只发送上面的描述，不会发送角色的照片、视频或录音。没有写明国家或地区时，会补一句人物是当代中国人。生成的人物不是角色本人，也不会按文案说话，不能代替真人口播。免费服务的内容可能用于改进其产品和模型，请勿填写私密信息。'),
    grant.node, status, submit)
  refreshVideos = refresh
  cleanup = () => {
    control.abort()
    refreshVideos = null
  }
  prompt.focus()
}
function taskRows() {
  return videoTasks().map((task) => button(el('span', '', task.note,
    el('small', '', task.saved ? '还没有导出成片 · 点开继续' : task.model + ' · ' + task.seconds + ' 秒 · 查看进度并取回')), () => videoTask(task), 'quick'))
}
const minutes = (seconds) => seconds < 60 ? '不到 1 分钟' : '约 ' + Math.round(seconds / 60) + ' 分钟'
// This Mac makes the clip itself. That costs time and no money, and only Claude
// ever receives the description, if it is asked to write it out in detail.
function localVideoSheet(from) {
  const { model, size, seconds: times, picture: takes } = studio.localVideo, claude = studio.claude, control = new AbortController()
  const prompt = Object.assign(el('textarea'), { maxLength: 2000, rows: 4, value: videoPrompt,
    placeholder: '例如，清晨的海边灯塔，海浪拍打礁石，镜头平稳向前推进，自然光' })
  const seconds = el('select'), ratio = el('select'), facts = el('p', 'meta'), status = el('p', 'tip')
  for (let n = 4; n <= 12; n++) seconds.add(new Option(n + ' 秒', String(n)))
  seconds.value = from?.seconds || '10'
  ratio.append(new Option('竖屏 9∶16', '9:16'), new Option('横屏 16∶9', '16:9'))
  ratio.value = from?.aspect_ratio || (draft().orientation === 'landscape' ? '16:9' : '9:16')
  const images = takes ? assets('image') : [], first = el('select')
  first.append(new Option('不用，直接生成', ''), ...images.map((x) => new Option(x.name, x.id)))
  const chosen = () => images.find((x) => x.id === first.value), rights = likeness(chosen)
  first.onchange = rights.reset
  status.setAttribute('role', 'status')
  const grant = claude && consent('我同意把描述发送给 Claude（Anthropic）改写，占用本机登录的 Claude 账户用量。', 'text-Claude')
  const reset = () => {
    videoPrompt = prompt.value
    facts.textContent = 'LTX-2.5 · ' + size + ' · 免费。生成 ' + seconds.value + ' 秒的视频' + minutes(times[seconds.value]) + '，期间电脑会比较忙。'
  }
  prompt.oninput = seconds.onchange = ratio.onchange = reset
  reset()
  const wanted = async () => {
    const text = prompt.value.trim(), picture = chosen()
    if (!text) throw Error('请先填写画面描述。')
    drawable(text, '画面描述')
    if (!rights.box.checked) throw Error('请先确认可以使用这张图片。')
    return { model, prompt: text, seconds: seconds.value, aspect_ratio: ratio.value, size, ...(picture ? { picture: await firstPicture(picture.blob, ratio.value) } : {}) }
  }
  const write = button('让 Claude 写成详细描述', async () => {
    if (!grant.box.checked) throw Error('请先确认把描述发送给 Claude。')
    const data = await wanted(), fields = [prompt, seconds, ratio, first, rights.box, grant.box, plain]
    for (const field of fields) field.disabled = true
    status.textContent = 'Claude 正在改写，通常需要十几秒…'
    try {
      const shot = await writeShot(data, claude, control.signal)
      if (key !== token) return
      videoShot = { data, shot, text: shot.prompt }
      shotSheet()
    } catch (err) {
      if (key === token) throw err
    } finally {
      for (const field of fields) field.disabled = false
      status.textContent = ''
    }
  }, 'primary')
  const plain = button(claude ? '按原文生成' : '开始生成', async () => {
    const data = await wanted()
    await startClip(data, data.prompt, () => key === token)
  }, claude ? '' : 'primary')
  const key = show('AI 生成视频', ...taskRows(),
    ...(videoShot ? [button(el('span', '', '上次的详细描述', el('small', '', shortNote(videoShot.data.prompt) + ' · ' + shotFacts(videoShot.data))),
      shotSheet, 'quick')] : []),
    el('label', '', '画面描述', prompt),
    el('div', 'split', el('label', '', '时长', seconds), el('label', '', '画幅', ratio)),
    ...(images.length ? [el('label', '', '从这张图开始动', first), rights.node] : []),
    facts,
    el('p', 'tip', (claude
      ? '画面由这台 Mac 生成，视频不会上传。LTX-2.5 更能照着详细的英文描述来画，可以先请 Claude 改写，核对后再生成。只有改写时才会发送描述。'
      : '画面由这台 Mac 生成，描述和视频都不会上传。LTX-2.5 更能照着详细的英文描述来画。') + '没有写明国家或地区时，人物按当代中国人来画。生成的人物不是角色本人，也不会按文案说话，不能代替真人口播。'),
    ...(claude ? [grant.node, status, write] : []), plain)
  cleanup = () => control.abort()
  prompt.focus()
}
// The clip begins with a picture of the role, cut to the shape that the model draws.
async function firstPicture(blob, ratio) {
  const picture = await createImageBitmap(blob), canvas = Object.assign(document.createElement('canvas'), ratio === '9:16' ? { width: 768, height: 1280 } : { width: 1280, height: 768 })
  const scale = Math.max(canvas.width / picture.width, canvas.height / picture.height), w = picture.width * scale, h = picture.height * scale
  canvas.getContext('2d').drawImage(picture, (canvas.width - w) / 2, (canvas.height - h) * .4, w, h)
  picture.close()
  return canvas.toDataURL('image/jpeg', .94).split(',')[1]
}
async function writeShot(data, claude, signal) {
  let reply
  try {
    const res = await fetch('/artip/api/ltx/prompt', {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json', 'X-ArtIP-Consent': 'claude-shot-v1', 'X-ArtIP-Claude-Model': claude },
      body: JSON.stringify({ text: data.prompt, seconds: data.seconds, aspect_ratio: data.aspect_ratio }),
    })
    reply = await res.json()
  } catch {
    throw Error('本机工作室没有回应，描述仍在这里，可以重试。')
  }
  if (reply?.error || reply?.decision === 'block') throw Error(reply.error || reply.reason)
  if (![reply?.prompt, reply?.chinese].every((x) => x && typeof x === 'string') || severe(reply.prompt, true) || severe(reply.chinese, true))
    throw Error('Claude 没有写出可用的描述，请再试一次。')
  return reply
}
const shortNote = (text) => text.length > 40 ? text.slice(0, 39) + '…' : text
const shotFacts = (data) => data.seconds + ' 秒 · ' + (data.aspect_ratio === '9:16' ? '竖屏' : '横屏')
// The person sees what will be drawn before the computer is busy for minutes.
function shotSheet() {
  const last = videoShot, { data, shot } = last
  const prompt = Object.assign(el('textarea'), { maxLength: 2000, rows: 9, value: last.text, spellcheck: false })
  const changed = el('p', 'riskNote', '英文已经修改，中文对照不再完全对应。')
  changed.hidden = last.text === shot.prompt
  prompt.oninput = () => {
    last.text = prompt.value
    changed.hidden = last.text === shot.prompt
  }
  const key = show('核对画面描述',
    ...(shot.chinese ? [el('div', 'policy', el('b', '', '中文对照'), el('p', 'meta', shot.chinese)), changed] : []),
    el('label', '', (shot.chinese ? '英文描述' : '画面描述') + '，可以修改', prompt),
    el('p', 'meta', shotFacts(data) + ' · ' + data.size + ' · ' + minutes(studio.localVideo.seconds[data.seconds])),
    button('开始生成', async () => {
      const text = (last.text = prompt.value).trim()
      if (!text) throw Error('请先填写画面描述。')
      drawable(text, '画面描述')
      await startClip({ ...data, prompt: text }, data.prompt, () => key === token, shot.chinese)
    }, 'primary'),
    button('返回修改', () => localVideoSheet(data)))
}
async function startClip(data, idea, here, chinese) {
  const advice = await checked(data.prompt)
  let reply
  try { reply = await videoRequest('videos', data) } catch (err) {
    throw err.lost ? Error('与本机工作室的连接中断，请检查它是否仍在运行。') : err
  }
  // The words stay with the row, also when the page is loaded again.
  const task = { id: reply.video_id, model: reply.model, seconds: reply.seconds, note: shortNote(idea), created: Date.now(),
    idea, prompt: data.prompt, chinese, aspect_ratio: data.aspect_ratio, ...(advice ? { advice } : {}) }
  try { keepVideoTasks((rows) => [task, ...rows]) } catch { task.unsaved = true }
  if (here() || task.unsaved) videoTask(task)
}
// Before something is made: what must not be made stops with the reason, other advice is a line.
const checked = async (text, signal) => {
  try { return await (await checking()).before(kit, text, signal) } finally { checkpoints(draft()) }
}
// Another try with the words of a clip that failed or did not please.
function againButton(task) {
  return button('修改描述，再生成一段', () => {
    videoPrompt = task.idea
    videoShot = { data: { model: task.model, prompt: task.idea, seconds: task.seconds, aspect_ratio: task.aspect_ratio, size: studio.localVideo.size },
      shot: { prompt: task.prompt, chinese: task.chinese }, text: task.prompt }
    shotSheet()
  })
}
function videoTask(task) {
  task = videoTasks().find((x) => x.id === task.id) || task // another window may have gone on with it
  if (task.saved) return finishFilm(task)
  if (task.own) return ordered('watch', task.id)
  // The face and the voice of one role do not belong into the library of another.
  if (task.role && task.role !== active && get(task.role)) {
    active = task.role
    draw()
  }
  const control = new AbortController(), { signal } = control, here = madeHere(task.model)
  const jobs = jobsOf(task)
  const status = el('p', 'tip', '正在查询任务…'), progress = el('progress')
  status.setAttribute('role', 'status')
  const later = el('p', 'meta', task.unsaved ? '本机无法保存任务记录，请保持窗口打开。编号 ' + task.id
      : here ? '可以关闭窗口，生成会继续。请让工作室保持运行，不要合上电脑。完成后 7 天内从“AI 生成视频”取回并保存。'
    : '可以关闭窗口，稍后从“AI 生成视频”继续查看。')
  const key = show('AI 视频任务', status, progress, ...(task.advice ? [el('p', 'riskNote', task.advice)] : []),
    el('p', 'meta', [task.note, task.model, task.seconds + ' 秒'].join(' · ')), later,
    button('返回', () => start('film')),
    here ? dropButton(task, '停止或删除', '还在生成的会立即停止，已经生成但没有保存的视频会删除，不能恢复。') : button('移除任务记录', () => ask('移除任务记录',
      '只移除这里的记录。Agnes 上的任务不会取消，之后也不能再从这里取回视频。', () => {
        keepVideoTasks((rows) => rows.filter((x) => x.id !== task.id))
        close()
      }), 'danger'))
  cleanup = () => control.abort()
  const follow = async (job, n) => {
    const data = jobData(task, job), at = jobs.length > 1 ? '第 ' + n + ' 段，共 ' + jobs.length + ' 段 · ' : ''
    for (;;) {
      let wait = here ? 3000 : 10000 // free accounts of Agnes have 20 requests a minute in all
      try {
        const state = await videoRequest('video-status', data, signal)
        if (state.status === 'completed') break
        if (state.status === 'failed')
          throw Object.assign(Error((state.gone ? '' : '生成失败。') + (state.error || 'Agnes 没有说明原因。')), { final: true })
        if (state.status === 'in_progress') progress.value = (n - 1 + state.progress / 100) / jobs.length
        const waited = Math.floor((Date.now() - task.created) / 60000)
        status.textContent = (state.again ? '刚才画好的一条里有错字，已经丢弃，正在重新生成。' : '') + at +
          (state.status === 'in_progress' ? '生成中' + (state.progress ? ' ' + state.progress + '%' : '')
          : { model: '等待这台 Mac 上的另一个模型任务结束', memory: '等待空闲内存，可以关闭一些占用内存的程序' }[state.waits] || '排队中') +
          (state.left ? '，还要' + minutes(state.left) : waited ? ' · 已等待 ' + waited + ' 分钟' : '')
      } catch (err) {
        if (!err.retry && !err.lost) throw err
        status.textContent = err.message + '稍后自动重新查询。'
        wait = 15000
      }
      await pause(wait, signal)
    }
  }
  // The clip as the model made it, and with 30 pictures a second where that was possible.
  const fetchClip = async (job) => {
    const data = jobData(task, job)
    // On the way through the internet a transfer can be cut although the studio is
    // fine. The clip stays there, so fetching or converting it once more changes nothing.
    const steady = async (path, body) => {
      for (let n = 1; ; n++) {
        try {
          return await videoRequest(path, body, signal, 'blob')
        } catch (err) {
          if (!err.lost || n === 3 || globalThis.artipRemote !== true) throw err
          const text = status.textContent
          status.textContent = '连接中断，稍后自动重试。'
          await pause(10000 * n, signal)
          status.textContent = text
        }
      }
    }
    let clip, smooth, problem
    // A film has 30 pictures a second. The missing pictures are drawn on this computer. For
    // its own clips the studio does that before it sends them: one transfer is enough.
    if (here) try {
      const result = await labelled(await steady('video-file', { ...data, smooth: true }), signal, smoothFacts)
      if (result.fps < 29.95 || !result.sound || result.seconds < job.seconds - .05)
        throw Error('补帧结果与原始画面不一致，没有采用。')
      smooth = result
    } catch (err) {
      signal.throwIfAborted()
      if (err.lost) throw err
      problem = err.message
      status.textContent = '补帧没有完成，正在取回原始画面…'
    }
    if (!smooth) clip = await labelled(await steady('video-file', data), signal, here ? drawnFacts : undefined)
    if (!here && clip.fps < 29.95) {
      status.textContent = '原始画面为 ' + +clip.fps.toFixed(2) + ' fps，正在本机补帧到 30 fps…'
      try {
        const result = await labelled(await steady('motion', clip.blob), signal,
          clip.native + '，已在本机补帧到 30 fps')
        if (result.fps < 29.95 || result.width !== clip.width || result.height !== clip.height ||
            result.sound !== clip.sound || result.seconds < clip.seconds - .05)
          throw Error('补帧结果与原始画面不一致，没有采用。')
        smooth = result
      } catch (err) { problem = err.message }
    }
    return { clip, smooth, problem }
  }
  const run = async () => {
    for (const [i, job] of jobs.entries()) await follow(job, i + 1)
    progress.removeAttribute('value')
    status.textContent = here ? '已生成，正在补帧到 30 fps 并取回…' : '已生成，正在取回并核对文件…'
    if (jobs.length === 1) {
      const { clip, smooth, problem } = await fetchClip(task)
      if (key === token) videoReview(task, clip, smooth, problem)
      return
    }
    const clips = []
    for (const [i, job] of jobs.entries()) {
      status.textContent = '正在取回第 ' + (i + 1) + ' 段，共 ' + jobs.length + ' 段…'
      const { clip, smooth } = await fetchClip(job)
      clips.push((smooth || clip).blob)
    }
    status.textContent = '正在把 ' + jobs.length + ' 段接成一条…'
    const film = await (await import('/artip/render.js')).joinClips(clips, signal)
    task.parts = jobs.flatMap((job, i) => (job.parts || []).map((x) => ({ text: x.text, start: +(x.start + film.starts[i]).toFixed(2) })))
    if (key === token) videoReview(task, null, film)
  }
  return run().catch((err) => {
    if (key !== token) return
    progress.remove()
    later.hidden = !!err.final // nothing goes on
    status.textContent = err.final ? '这个任务已经结束。可以' + (here ? '删除它' : '移除记录') + '，修改描述后重新提交。'
      : '没有取得视频，' + (task.unsaved ? '请保持窗口打开或记下编号。' : '任务记录仍保留。')
    error(err)
    if (!err.final) body.append(button('重新查询', () => videoTask(task)))
    else if (task.prompt && studio?.localVideo) body.append(againButton(task))
  })
}
// Clips that this Mac made are gone when they are dropped, so the person is asked.
function dropButton(task, label, text) {
  return button(label, () => ask(label, text, async () => {
    await dropClip(task)
    keepVideoTasks((rows) => rows.filter((x) => x.id !== task.id))
    close()
  }), 'danger')
}
// When each part of a speaking clip's line is heard. It stays with the clip.
function spokenParts(parts) {
  const fine = Array.isArray(parts) && parts.length > 0 && parts.length <= 60 && parts.every((x, i) =>
    typeof x?.text === 'string' && x.text.trim() && x.text.length <= 60 && !x.text.includes('\n') &&
    x.start >= (parts[i - 1]?.start ?? 0) && x.start <= 60)
  return fine ? parts.map(({ text, start }) => ({ text, start })) : undefined
}
// How a speaking clip was asked for, so that the next one can begin with the same settings.
function askedFor(made) {
  const kept = ['from', 'room', 'place', 'pose', 'wear', 'look', 'mood', 'hands', 'shape', 'desk', 'size', 'sharp', 'hair', 'rate', 'voice', 'goods'].filter((k) => typeof made?.[k] === 'string' && made[k].length <= 200)
  return kept.length ? { made: Object.fromEntries(kept.map((k) => [k, made[k]])) } : {}
}
// text and goods come from a film that was not finished: what its pieces were made from.
async function talkAgain(clip, text = '', goods) {
  active = clip.role
  const { suggest } = await import('/artip/talk.js')
  suggest({ ...clip.made, source: clip.made.from, text }, goods)
  return start('talk')
}
// The draft takes the clip with its own sound and the line as its subtitles, one row for
// each part, unless somebody is working on another text. A clip of which nobody has changed
// the words gives way to the next one.
const talkRows = (film) => (film?.parts || []).map((x) => x.text).join('\n')
function talkFits(film, line) {
  const d = draft(), text = d.script.trim(), before = get(d.visual)
  return !d.cuts && (!text || [line, talkRows(film), before?.talk ? talkRows(before) : ''].includes(text))
}
function useTalk(film, line) {
  if (!film || !talkFits(film, line)) return false
  const d = draft()
  // A title belongs to its words, and goes with them.
  if (d.title && ![line, talkRows(film)].includes(d.script.trim())) d.title = ''
  startShape(d, film)
  Object.assign(d, { visual: film.id, reference: film.id, speaker: 'original', seconds: startLength(film), ...(d.font === 'off' ? { font: 'clean' } : {}) })
  writeText(talkRows(film) || line)
  go('create')
  return true
}
function videoReview(task, original, smooth, problem, ...more) {
  if (!current()) { // the last role was deleted while the film was made
    roleForm(false, () => videoReview(task, original, smooth, problem, ...more))
    return toast('视频做好了。请先给角色起个名字，再核对和保存')
  }
  const clip = smooth || original, name = (task.talk ? 'AI口播-' : 'AI视频-') + task.model + '-' + task.created
  // What the model drew stays in the studio until somebody wants that file as well.
  const control = new AbortController(), { signal } = control
  let source = original?.blob
  clipSheet(task.talk ? '核对 AI 口播' : '核对 AI 视频', new File([clip.blob], name + '.mp4', { type: 'video/mp4' }), clip, [
    ...(problem ? [el('p', 'riskNote', problem + '画面仍为 ' + +original.fps.toFixed(2) + ' fps，导出时会重复部分画面。可以重新取回并补帧，动作会更流畅。')] : []),
    ...(task.talk ? [el('p', 'tip', '画面和声音都由 AI 生成，不是真实拍摄。请打开声音完整看一遍，长相、声音和嘴形都合适再保存。台词：' + task.talk)] : []),
    el('p', 'tip', (task.pieces?.length > 1 ? '由 ' + task.pieces.length + ' 段接成，隔一段画面近一些，让转接自然。请留意接缝处。'
      : smooth ? (task.talk ? '' : '请完整播放后再保存。') + '请留意快速移动的部分，补出的画面由这台电脑根据前后画面推算，整段画面重新编码过' +
        (clip.sound ? '，声音没有改动。' : '。')
      : task.talk ? '' : '请完整播放后再保存。画面和声音没有重新编码。') +
      '保存到文件或导出时，画面上会写明 AI 生成。'),
  ], async (item, finish) => {
    // A clip that is still too slow can be fetched and converted again.
    if (problem) return
    // The row leads back to a speaking film until the one with subtitles is saved, see generate().
    const rest = finish ? [{ id: task.id, model: task.model, seconds: task.seconds, note: task.note, created: task.created, talk: task.talk, saved: item.id }] : []
    try {
      if (task.own) await ordered('drop', task.id, rest)
      else keepVideoTasks((rows) => rows.flatMap((x) => x.id === task.id ? rest : [x]))
      if (madeHere(task.model)) dropClip(task).catch(() => {}) // the library has it now
    } catch { /* The saved clip matters more than its old task row. */ }
  }, task)
  const end = cleanup
  cleanup = () => {
    end()
    control.abort()
  }
  if (problem) body.append(button('重新取回并补帧', () => videoTask(task)))
  if (!(task.pieces?.length > 1)) body.append(button('下载原始文件', async () => {
    if (!source) {
      // Saving or deleting the clip would take the file away on its way here.
      const others = [...body.querySelectorAll('button')], note = el('p', 'tip', '正在从工作室取回原始文件…')
      note.setAttribute('role', 'status')
      for (const other of others) other.disabled = true
      body.append(note)
      try {
        const file = await videoRequest('video-file', jobData(task), signal, 'blob')
        source = (await labelled(file, signal, drawnFacts)).blob
      } catch (err) {
        if (signal.aborted) return // the sheet was closed
        throw err
      } finally {
        for (const other of others) other.disabled = false
        note.remove()
      }
    }
    await takeOut(source, 'video', name + '-原始.mp4', signal, () => {})
  }))
  if (task.prompt && studio?.localVideo) body.append(againButton(task))
  if (madeHere(task.model)) body.append(dropButton(task, '删除这段视频', '这段视频还没有保存，删除后不能恢复。'))
  body.append(...more)
}
// A speaking clip becomes the finished film at once. Another text that is being worked on goes to
// the drafts of the role first.
async function finishTalk(film, line) {
  const d = draft(), busy = !talkFits(film, line)
  if (busy) {
    if (d.script.trim()) await keepNote(d)
    d.script = ''
    delete d.cuts
  }
  useTalk(film, line)
  await runRender()
  if (busy && tab === 'works') toast('成片已保存。创作页里原来的文案已存为草稿')
}
function roomForTalk(film, line) {
  if (!talkFits(film, line) && notesFull()) throw Error('创作页里有另一份文案，草稿已经存满 30 份，放不下了。请只保存片段，或先删除几份草稿。')
}
// The film with subtitles is there, so the row that led back to its clip goes.
function filmDone(clip) {
  if (videoTasks().some((x) => x.saved === clip)) keepVideoTasks((rows) => rows.filter((x) => x.saved !== clip))
}
// The page was left before the film with subtitles was saved. The clip is in the library.
function finishFilm(task) {
  const film = get(task.saved)
  if (!film) {
    keepVideoTasks((rows) => rows.filter((x) => x.id !== task.id))
    cloudList()
    throw Error('这段视频已经不在素材库里。')
  }
  active = film.role
  draw()
  roomForTalk(film, task.talk)
  close()
  return finishTalk(film, task.talk)
}
// The last look at a generated clip before it becomes material of the role.
function clipSheet(title, file, clip, notes, after = () => {}, { talk = '', parts, pose, made } = {}) {
  const owner = { ...current() }, control = new AbortController()
  const url = URL.createObjectURL(file), player = media('video', url)
  player.className = 'extract'
  const keep = (finish) => async () => {
    const item = { id: uid(), role: owner.id, kind: 'video', name: file.name, created: Date.now(), blob: file,
      design: true, ...(talk ? { talk: true, parts: spokenParts(parts), ...(pose ? { pose } : {}), ...(made ? { made } : {}) } : {}), ...clipFacts(clip) }
    if (finish) roomForTalk(item, talk)
    await save(item,
      undefined, { owner, inputs: [], signal: control.signal, valid: () => key === token && active === owner.id })
    await after(item, finish)
    if (key !== token) return
    close()
    draw()
    if (finish) return finishTalk(get(item.id), talk)
    toast(talk && useTalk(get(item.id), talk) ? '已保存，并放进创作页。核对字幕后就可以导出成片' : '已保存到素材库，可在创作页选为画面')
  }
  const key = show(title, player, ...(clip.native ? [el('p', 'meta', '模型原始输出 · ' + clip.native)] : []), ...notes,
    ...(talk ? [button('加字幕，保存成片', keep(true), 'primary')] : []),
    button('保存到「' + owner.name + '」' + (talk ? '，先不导出' : ''), keep(false), talk ? '' : 'primary'))
  cleanup = () => {
    control.abort()
    URL.revokeObjectURL(url)
  }
}
// What says that a film which is brought in was made by AI: a mark in the file, or a task that could not fetch it.
const awaited = (seconds) => videoTasks().filter((task) => task.byHand && seconds < +task.seconds + 2)
async function whyMade(file) {
  const { markedMP4, filmFacts } = await reader()
  if (await markedMP4(file).catch(() => false)) return byItself
  const { seconds } = await filmFacts(file).catch(() => ({}))
  return awaited(seconds).length ? '“AI 生成视频”里有一段视频在等你导入，所以先勾上了。不是那一段就取消勾选。' : ''
}
// A clip that AI has made is not imported as own footage, even if it comes back as a file under
// another name. made is the answer of somebody who has ticked it, or taken the tick away.
async function importMovie(file, made) {
  const from = token, note = el('p', 'tip', '正在核对文件…')
  body.querySelector('.error')?.remove()
  body.append(note) // the first import also loads the code that reads it
  // A second file could only be dropped, and a new recording has no other copy.
  const pickers = [...body.querySelectorAll('input[type=file]')]
  for (const f of pickers) f.disabled = true
  let clip, why, tick
  try {
    clip = made === undefined && await generatedMedia({ kind: 'video', blob: file })
    if (!clip && made !== false) why = await whyMade(file)
    if (made || why) clip = await labelled(file, new AbortController().signal)
      .catch(async () => ({ ...await (await import('/artip/render.js')).filmFacts(file), blob: file })) // the record alone says it then
  } catch (err) {
    if (from !== token) return
    error(err)
    // The button keeps the file: a video that was just taken has no other copy.
    body.querySelector('.error').append(button('重试', () => importMovie(file, made)))
    return
  } finally {
    note.remove()
    for (const f of pickers) f.disabled = false
  }
  if (from !== token) return
  if (!clip) return movieForm(file, undefined, true)
  if (clip.blob) {
    const own = file
    tick = madeTick(() => importMovie(own, false).catch(error))
    if (why) tick.say(why)
    else tick.box.checked = true
    if (clip.blob !== file) file = new File([clip.blob], file.name.replace(/\.\w+$/, '') + '.mp4', { type: 'video/mp4' })
  }
  // A file without an extension has no type, and a backup needs one. The mark
  // is only ever written into MP4 files.
  if (!file.type.startsWith('video/')) file = new File([file], file.name, { type: 'video/mp4' })
  withRole(() => clipSheet('导入 AI 视频', file, clip, [...(tick ? [tick.node] : []), el('p', 'tip',
    '这是 AI 生成的画面，不是真实拍摄。保存后不使用它自带的声音，用它导出的成片会带可见标识。' + (clip.fps < 29.5
      ? '画面为 ' + +clip.fps.toFixed(2) + ' fps，导出时会重复部分画面。' : ''))], () => {
    // The film that a task waited for is here now.
    const [task, more] = awaited(clip.seconds)
    if (tick && task && !more) keepVideoTasks((rows) => rows.filter((x) => x.id !== task.id))
  }))
}

function connection() {
  const heading = el(
    'div',
    'policy',
    el('b', '', '本机创作'),
    el(
      'p',
      'meta',
      androidApp
        ? '内置普通话识别、中文配音与授权音色提取。语音和视频在手机处理，不需要账号、网络或付费视频服务。初次使用需要约 430 MB 可用空间解包模型。'
        : '素材和作品保存在这台设备的浏览器里，只有使用 AI 功能时才会发送选用的内容。照片不会动，导入的视频保留原来的口型和动作。',
    ),
  )
  show(
    '创作工具与隐私',
    heading,
    el(
      'div',
      'policy',
      el('b', '', cloudAvailable ? 'DeepSeek 文案助手' : 'AI 服务'),
      el(
        'p',
        'meta',
        cloudAvailable
          ? '仅在逐次授权后联网。服务有每日配额，离线或连接中断时仍可手动编辑。'
          : offlineCopy + (own || !offlineCopy ? ownCopy() : ''),
      ),
    ),
    button('隐私与用户协议', legal),
    button('开源组件与许可', licenses),
  )
}
// How a film is cut and gets another voice, told where the text is written.
const hints = () => show('怎么剪辑和配音', ...[
  ['剪掉不要的话', '点“提取文案”，视频里说的话会变成一行一行的文字。再点“按时间轴剪原片”，取消不要的几行，画面和声音一起剪掉。没有人说话的视频，用“按原片手动分句剪辑”。'],
  ['换成自己录的声音', '在“角色”里点“+ 导入或录制口播”。画面不变，人物的口型会和新的声音对不上。'],
  ['让 AI 读出来', '点“AI 配音”，要先连接你自己的 AI 服务。适合照片和没有人说话的画面。想让人物开口说新的台词，请用 IP 页的“AI 口播”。'],
].map(([title, text]) => el('div', 'policy', el('b', '', title), el('p', 'meta', text))), button('知道了', close, 'primary'))
async function licenses() {
  const key = show('开源组件与许可', el('p', 'meta', '正在读取随包许可…'))
  let docs
  try {
    docs = await Promise.all(
      ['NOTICE.txt', 'MPL.txt'].map(async (name) => {
        const response = await fetch('/artip/' + name)
        if (!response.ok) throw Error()
        const text = await response.text()
        if (!text.trim()) throw Error()
        return text
      }),
    )
  } catch {
    if (key === token) body.replaceChildren(
      el('p', 'error', '未能完整读取组件许可，请重新打开。'),
      button('重新读取', licenses),
    )
    return
  }
  if (key !== token) return
  const info = el('textarea')
  info.value = docs.join('\n\n')
  info.readOnly = true
  info.rows = 14
  info.setAttribute('aria-label', '组件来源与许可全文')
  body.replaceChildren(
    el(
      'p',
      'meta',
      'Mediabunny · 抖音美好体 · 得意黑 · 自带配乐（CC0）· sherpa-onnx · Zipformer · MeloTTS · OpenVoice V2 · ONNX Runtime · Longpipe',
    ),
    // The models of the owner's studio are not part of this app and have terms of their own.
    ...(studio?.talk ? [el('p', 'meta', '工作室另外使用：LTX-2.5（LTX-2.x Community License），画视频和空房间。Fish Audio Drama 3，朗读新台词。NVIDIA RE-USE（OpenMDW 1.1），录音降噪。' +
      'Built with Fish Audio. These Fish Audio Materials are licensed under the Fish Audio Community License, Version 1.0. Copyright © 39 AI, INC. All Rights Reserved.')] : []),
    info,
  )
}
$('connect').onclick = connection
$('webVoice').onclick = hints
// Clips that are being made stand above the finished works.
function making(task) {
  const state = el('p', 'meta', task.saved ? '视频已经保存，还没有导出成片。' : task.seconds + ' 秒 · 提交于 ' + new Date(task.created).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))
  const card = el('div', 'card', el('b', '', task.note), state, button(task.saved ? '继续导出' : '查看进度并取回', () => videoTask(task), 'accent'))
  if (task.saved) card.append(button('不导出了', () => {
    keepVideoTasks((rows) => rows.filter((x) => x.id !== task.id))
    cloudList()
  }))
  if (task.own) ordered('glance', task.id).then((text) => { if (text) state.textContent = text }).catch(() => {})
  if (task.saved || task.own || (madeHere(task.model) && (!studio || studioLost))) return card
  Promise.all(jobsOf(task).map((job) => videoRequest('video-status', jobData(task, job)))).then((all) => {
    const done = all.filter((x) => x.status === 'completed').length, left = Math.max(0, ...all.map((x) => x.left || 0))
    state.textContent = all.some((x) => x.status === 'failed') ? '没有生成成功，点开看原因' : done === all.length ? '已经生成好，点开取回并保存'
      : '生成中' + (all.length > 1 ? '，' + all.length + ' 段里完成了 ' + done + ' 段' : '') + (left ? '，还要' + minutes(left) : '')
  }).catch(() => {}) // the card stays as it is; its sheet says what is wrong
  return card
}
function cloudList() {
  const root = $('cloudJobs')
  root.replaceChildren(...videoTasks().map(making))
  for (const job of pendingFilms()) {
    root.append(
      el(
        'div',
        'card',
        el('b', '', '旧版云任务'),
        el(
          'p',
          'meta',
          '编号 ' + job.id + ' · 可在原服务商账户查询，本版不会重新提交。',
        ),
        button(
          '移除本机记录',
          () =>
            ask('移除记录', '不影响原服务商账户。', () => {
              localStorage.setItem(
                'artip-film',
                JSON.stringify(pendingFilms().filter((j) => j.id !== job.id)),
              )
              close()
              cloudList()
            }),
          'danger',
        ),
      ),
    )
  }
}
function pendingFilms() {
  try {
    const items = JSON.parse(localStorage.getItem('artip-film') || '[]')
    return Array.isArray(items)
      ? items.filter((j) => typeof j?.id === 'string')
      : []
  } catch {
    return []
  }
}
function startSpeech() {
  const visitor = !androidApp && !imageStudioAvailable
  if (visitor && worker('voice') !== 'own') return connectService('voice', startSpeech)
  const d = draft(), original = d.script
  if (!current()) throw Error('请先在 IP 页建立角色，再为它配音。')
  if (d.cuts) throw Error('请先退出分段剪辑，避免新配音与画面时间轴冲突。')
  // What the offline voice has no sound for, such as ￥ or ℃, is no matter for the service of a visitor.
  const spoken = visitor ? foldSpeech(speechText(original)) : speechInput(original), text = original.trim(), folded = foldSpeech(text)
  if ([text, folded, spoken].some((s) => severe(s))) throw Error('文案包含高风险内容，请先修改' + (worst(text) || '。'))
  const hits = review(text)
  // Expansion changes positions. If there is a new review item, show it
  // against the actual wording only after the author chooses that wording.
  if (spoken !== folded) {
    const pending = hits.slice()
    for (const hit of review(spoken)) {
      const i = pending.findIndex((x) => x.title === hit.title && x.reason === hit.reason)
      if (i < 0) throw Error('朗读时有新增核对项，请将时刻或百分数写成中文后复核。原稿已保留。')
      pending.splice(i, 1)
    }
  }
  const proceed = () => visitor ? start('voice') : voiceSheet(d, original, spoken)
  if (hits.length) return checkSheet(proceed)
  proceed()
}
function foldSpeech(text) {
  return text.replace(/[０-９Ａ-Ｚａ-ｚ％＋－．／]/gu,
    (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
}
// A colon alone could indicate a score, ratio or duration. Only spell a
// clock with an explicit time cue, before percent expansion can split it.
function speakClocks(text) {
  const clock = /(北京时间|当地时间|凌晨|清晨|早晨|早上|上午|中午|下午|傍晚|晚上|今早|今晚|明早|明晚)([ \t　]*(?:[:：][ \t　]*)?)([+-]?[0-9]+)[ \t　]*[:：][ \t　]*([0-9]*)/g
  // Reject only partial time ranges. “到3号门” is a destination and
  // “分享” is a verb, even when it immediately follows the minutes.
  const incomplete = /^[ \t\r\n　]*(?:[:：%]|[.][0-9]|分(?!享|组|批|析|发|配|开|别)|秒(?!杀)|整(?!理|队|改)|点(?!赞|击|名|餐))/
  const bareEnd = /^[ \t\r\n　]*(?:至|到|[-—+/]+)[ \t\r\n　]*(?:次日|翌日|当天|今天|明天|后天)?[ \t　]*[0-9]+[ \t　]*[:：]/
  const bareStart = /[0-9][ \t　]*[:：][ \t　]*[0-9]+[ \t\r\n　]*(?:至|到|[-—+/]+)[ \t\r\n　]*(?:次日|翌日|当天|今天|明天|后天)?[ \t　]*$/
  let cursor = 0
  const digits = '零一二三四五六七八九'
  const number = (n) => n < 10 ? digits[n] :
    (n < 20 ? '' : digits[Math.floor(n / 10)]) + '十' + (n % 10 ? digits[n % 10] : '')
  return text.replace(clock, (match, cue, gap, hour, minute, at) => {
    const h = Number(hour), m = Number(minute)
    const before = text.slice(cursor, at), after = text.slice(at + match.length)
    cursor = at + match.length
    if (!/^[0-9]{1,2}$/.test(hour) || h > 23 || minute.length !== 2 || m > 59 ||
        incomplete.test(after) || bareEnd.test(after) || bareStart.test(before))
      throw Error('时刻格式不明确，请按“上午9:05”填写，或用中文写出完整读法。原稿已保留。')
    return cue + gap + (h === 2 ? '两' : number(h)) + '点' +
      (m === 0 ? '整' : (m < 10 ? '零' : '') + number(m) + '分')
  })
}
// The engine drops bare percent symbols. Preserve decimal digits, signs and
// explicit zeroes. Ambiguous ranges and grouped numbers need written wording.
function speakPercent(text) {
  const invalid = () => { throw Error('百分数格式不明确，请用中文写出完整读法。原稿已保留。') }
  const digits = '零一二三四五六七八九'
  const out = text.replace(/([+-]?)([0-9]+)(?:\.([0-9]+))?[ \t　]*%/g,
    (match, sign, whole, fraction, at) => {
      const before = text.slice(0, at).trimEnd()
      if (whole.length > 4 || /^0./.test(whole) ||
          /[0-9.+%/-]$|[0-9]\s*[,，:：]$|百分之$/.test(before) ||
          /^[0-9%]/.test(text.slice(at + match.length))) invalid()
      let value = '', zero = false
      for (let i = 0; i < whole.length; i++) {
        const n = Number(whole[i]), pos = whole.length - i - 1
        if (n === 0) { zero = true; continue }
        if (zero) value += '零'
        if (!(i === 0 && n === 1 && pos === 1)) value += digits[n]
        value += ['', '十', '百', '千'][pos]
        zero = false
      }
      if (!value) value = '零'
      if (fraction) value += '点' + Array.from(fraction, (c) => digits[Number(c)]).join('')
      if (value === '一百') value = '百'
      return (sign === '-' ? '负' : sign === '+' ? '正' : '') + '百分之' + value
    })
  if (out.includes('%')) invalid()
  if (out.length > 240) throw Error('时刻或百分数展开后超过 240 字，请分段配音。原稿已保留。')
  return out
}
// Keep this transport alphabet aligned with SpeechInput.java. A valid string
// can still contain a word or pronunciation absent from the voice dictionary.
function speechText(original) {
  const text = original.replace(/^[ \t\r\n　]+|[ \t\r\n　]+$/g, '')
  if (!text) throw Error('请先输入需要朗读的文案。')
  if (text.length > 240)
    throw Error('配音限 240 字，请按段落精简。原文已保留。')
  if (/[【】]/u.test(text)) throw Error('请补全占位文字并移除占位括号。')
  return text
}
function speechInput(original) {
  const text = speechText(original), spoken = foldSpeech(text)
  // The verified frontend adds 呣 and 嗯. 噷 occurs only in 恶噷噷.
  const missing = '兙兡嗧桛烪瓧瓰瓱瓼甅覅'
  const word = /[\u4e00-\u9fa5A-Za-z0-9]/u
  const marks = " \t\r\n　，。！？、；：…—·“”‘’（）《》〈〉「」『』,.!?;:'\"()-+%/"
  for (let i = 0; i < spoken.length; i++) {
    if (spoken.startsWith('恶噷噷', i) && (!i ||
        (spoken[i - 1] !== '%' && marks.includes(spoken[i - 1])))) {
      i += 2
      continue
    }
    if (spoken[i] === '噷')
      throw Error('原稿第 ' + (original.indexOf(text) + i + 1) + ' 个字符「噷」无法独立朗读。原稿已保留。')
    if (marks.includes(spoken[i]) || (word.test(spoken[i]) && !missing.includes(spoken[i]))) continue
    const at = original.indexOf(text) + i + 1
    const character = String.fromCodePoint(spoken.codePointAt(i))
    if (/\p{Script=Han}/u.test(character))
      throw Error('原稿第 ' + at + ' 个字符「' + character + '」缺少当前朗读词典支持。原稿已保留，请改写后再试。')
    const code = spoken.codePointAt(i).toString(16).toUpperCase().padStart(4, '0')
    throw Error('朗读不支持原稿第 ' + at + ' 个字符（U+' + code + '），请改写后再试。')
  }
  if (!word.test(spoken)) throw Error('请在文案中输入汉字、英文字母或数字。')
  return speakPercent(speakClocks(spoken))
}
// Each speech sheet owns its own cancellation and a snapshot of the editor
// fields it reads or replaces. A committed library save may outlive the sheet.
function watchSpeech(d, dispose) {
  const key = token, role = active, page = tab
  const { created, name, restored } = current() || {}
  const { script, visual, speaker, seconds, cuts } = d
  const controller = new AbortController()
  const leave = () => {
    if (token === key) close()
  }
  cancelSpeech = leave
  window.addEventListener('pagehide', leave)
  cleanup = () => {
    cancelSpeech = null
    window.removeEventListener('pagehide', leave)
    controller.abort()
    dispose?.()
  }
  const valid = (source, quiet = false) => {
    if (key !== token || controller.signal.aborted) return false
    const owner = current()
    if (page !== tab || role !== active || owner?.kind !== 'role' || owner.created !== created ||
        owner.name !== name || owner.restored !== restored ||
        drafts.get(role) !== d || d.script !== script || d.visual !== visual ||
        d.speaker !== speaker || d.seconds !== seconds || d.cuts !== cuts ||
        (source && (source.role !== role || recordMetadata(get(source.id)) !== recordMetadata(source)))) {
      if (!quiet) toast('角色、文案或素材已变化，请重新打开。')
      return false
    }
    return true
  }
  return { role, signal: controller.signal, valid }
}
function voiceSheet(d, original, spoken) {
  const text = original.trim()
  if (drafts.get(active) !== d || d.cuts || original !== d.script || severe(text) || severe(spoken))
    throw Error('文案已变化，请重新检查。')
  const tone = el('select'), voices = assets('voice').filter(recorded)
  const { box, node: rights, reset } = likeness(() => voices.find((v) => v.id === tone.value))
  tone.id = 'voicePreset'
  if (androidApp) tone.add(new Option('普通话女声', ''))
  for (const v of voices)
    tone.add(new Option('提取音色 · ' + nameOf(v), v.id))
  if (!androidApp && !voices.length)
    throw Error('请先在 IP 页从原视频提取 3 至 20 秒清晰的单人原声。')
  if (!androidApp && voices.some(v => v.id === d.speaker)) tone.value = d.speaker
  const note = el('p', 'meta')
  function changed() {
    reset()
    note.textContent = tone.value
      ? '使用 3 至 20 秒单人清晰录音，避开音乐和噪声。仅在本机临时提取音色。'
      : '可在 IP 页导入授权录音，或从视频提取 3 至 20 秒单人声音。'
  }
  tone.onchange = changed
  changed()
  const pace = el('select')
  for (const [speed, label] of [
    [1, '自然 · 1.0 倍'],
    [0.9, '舒缓 · 0.9 倍'],
    [1.15, '轻快 · 1.15 倍'],
    [1.3, '紧凑 · 1.3 倍'],
  ])
    pace.add(new Option(label, speed))
  const status = el(
    'p',
    'meta',
    (spoken !== text ? '上方是实际朗读用字。请核对时刻、百分数和全角字符，原稿保留。' : '') +
      (/(^|[^a-z])ai(?![a-z])/i.test(spoken) ? '独立的 AI 按两个英文字母读，不区分大小写。' : '') +
      (androidApp ? '仅在手机上运行。首次使用需要解包模型，请保持页面打开。'
        : '本机实验功能 · 自动识别原声并朗读新稿，每段最多 160 字。请试听音色与读音。'),
  )
  status.role = 'status'
  show(
    '离线配音',
    el('label', '', '配音音色 · AI 合成', tone),
    note,
    rights,
    el('p', 'copy', spoken),
    ...(androidApp ? [el('label', '', '朗读语速', pace)] : []),
    status,
  )
  const job = watchSpeech(d)
  const create = button(
    '生成试听',
    async () => {
      if (!job.valid()) return
      if (tone.value && !box.checked) throw Error('请先确认音色使用授权。')
      const choice = !tone.value ? '' : voices.find((v) => v.id === tone.value)
      if (tone.value && !choice) throw Error('所选声音不可用。')
      if (choice && (text.length > 160 || spoken.length > 160))
        throw Error('角色音色原稿和实际朗读每段均限 160 字，请分段朗读。')
      const label = tone.selectedOptions[0].text
      const owner = current()
      let reference = null
      const approval = (task) => ({
        owner, inputs: choice ? [choice] : [], reference, signal: task.signal,
        valid: () => task.valid(choice, true) && (!choice || box.checked && tone.value === choice.id),
      })
      tone.disabled = box.disabled = true
      status.textContent = androidApp ? '正在手机上生成语音…' : '正在本机识别原声、提取音色并朗读…'
      pace.disabled = true
      let reporting = true, unwatch
      try {
        const { speak, reviewVoice } = await import('/artip/speech.js')
        if (!job.valid(choice)) return
        if (choice) {
          await requireRecording(choice.blob)
          reference = { id: choice.id, created: choice.created, sha256: await recordingDigest(choice.blob) }
          const policy = get(toneKey(reference.sha256))
          if (policy) reference.policyVersion = policy.version
          checkTone(reference, policy)
          unwatch = watchTone(reference, job.signal, () => {
            if (job.valid(choice, true)) {
              close()
              toast('音色使用设置已变化，本次配音已停止。')
            }
          })
          await verifyApproval(approval(job))
          if (!job.valid(choice)) return
        }
        const { samples, rate, seconds } = await speak(
          spoken,
          +pace.value,
          job.signal,
          choice,
          (percent) => {
            if (!reporting || !job.valid(choice)) return
            const next = choice ? '，正在处理音色并准备试听…' : '，正在准备试听…'
            status.textContent = '朗读批次进度 ' + percent + '%' + (percent === 100 ? next : '')
          },
          choice ? () => verifyApproval(approval(job)) : undefined,
        )
        reporting = false
        if (!job.valid(choice)) return
        if (choice) {
          await verifyApproval(approval(job))
          if (!job.valid(choice)) return
        }
        const blob = wave(samples, rate, 1, true)
        const url = URL.createObjectURL(blob)
        const a = media('voice', url)
        // Keep exports on the app path that rechecks role and recording.
        a.controlsList?.add('nodownload', 'noremoteplayback')
        const check = el('p', 'meta', '正在本机核对这份配音，可先试听…')
        check.role = 'status'
        const previewKey = show(
          '试听配音',
          el(
            'p',
            'model',
            label +
              ' · ' +
              seconds.toFixed(2) +
              ' 秒 · ' +
              rate / 1000 +
              ' kHz',
          ),
          a,
          el('p', 'copy', spoken),
          check,
        )
        const preview = watchSpeech(d, () => {
          a.pause()
          URL.revokeObjectURL(url)
        })
        const stopPreview = () => {
          if (previewKey === token) {
            close()
            toast('音色使用设置或素材已变化，已关闭本次试听。')
          }
        }
        watchTone(reference, preview.signal, stopPreview, a)
        // The player, comparison, library and export all use this one WAV.
        // No decision about pronunciation or identity can follow from ASR.
        const inRange = seconds >= 1 && seconds <= 60
        let report
        if (inRange) {
          try {
            report = await reviewVoice(blob, spoken, preview.signal)
          } catch {
            // Keep a usable ordinary narration when readback itself fails.
            // No transcript, raw engine error or previous result is reused.
          }
        }
        if (!preview.valid(choice) || !approval(preview).valid()) return
        if (choice) {
          try { await verifyApproval(approval(preview)) } catch { return stopPreview() }
          if (!preview.valid(choice)) return
        }
        const diff = report?.differences
        const changed = diff?.distance > 0
        if (diff?.status === 'ok' && diff.distance === 0) {
          check.textContent = '整理后的朗读稿与转写一致。读音、数字和停顿仍需回听。'
        } else if (changed) {
          check.className = 'riskNote'
          check.textContent = '朗读稿与转写有差异。识别也可能出错，请结合配音核对。'
          body.append(el('p', 'copy', '本机转写 · ' + report.heard))
          if (diff.status === 'ambiguous') {
            body.append(el('p', 'meta', '重复或相似的文字无法唯一定位，请回听全文。'))
          } else {
            body.append(speechReview(diff, async (at) => {
              if (!preview.valid(choice) || !approval(preview).valid()) return
              if (reference) {
                try { await verifyToneUse(reference) } catch { return stopPreview() }
                if (!preview.valid(choice)) return
              }
              a.currentTime = at
              try {
                await a.play()
              } catch {
                if (preview.valid(choice, true)) toast('请使用上方播放器回听。')
              }
            }))
          }
        } else {
          check.className = 'riskNote'
          check.textContent = (inRange ? '未能完成本机转写核对。' : '仅核对 1 至 60 秒的配音，本段未转写。') +
            '请直接回听，核对读音和文案。'
        }
        body.append(el('p', 'meta', '导出的 WAV 结尾有提示音，表示由 AI 合成。替换声音不会改变人物口型。'))
        const longer = seconds > +d.seconds
        if (seconds <= 60) {
          if (longer)
            body.append(
              el(
                'p',
                'riskNote',
                '配音比当前时长长。采用时将成片时长设为 ' +
                  Math.ceil(seconds) +
                  ' 秒，请确保画面足够长。',
              ),
            )
          body.append(
            button(
              (changed ? '仍' : '') + (longer ? '采用并调整时长' : '采用配音'),
              async () => {
                if (!preview.valid(choice)) return
                const item = {
                  id: uid(),
                  role: preview.role,
                  kind: 'voice',
                  synthetic: true,
                  script: text,
                  origin: {
                    name: owner.name, created: owner.created, reference,
                  },
                  name:
                    'AI 配音 · ' +
                    text.slice(0, 16).replace(/[\\/:*?"<>|\n]/g, '') +
                    '.wav',
                  created: Date.now(),
                  blob,
                }
                const approved = approval(preview)
                try {
                  await save(item, undefined, approved)
                } catch (err) {
                  if (preview.valid(undefined, true)) throw err
                  if (previewKey === token) close()
                  return
                }
                if (!approved.valid() || get(item.id)?.role !== preview.role) {
                  if (previewKey === token) close()
                  return
                }
                d.speaker = item.id
                if (longer) d.seconds = String(Math.ceil(seconds))
                close()
                creation()
                setStage(1)
                toast('配音已保存至该角色的声音库')
              },
              'primary',
            ),
          )
        } else
          body.append(
            el(
              'p',
              'riskNote',
              '配音超过 60 秒，请缩短文案后重新生成。可先导出 WAV。',
            ),
          )
        body.append(
          button('重选音色和语速', () => {
            if (preview.valid()) voiceSheet(d, original, spoken)
          }),
          button(changed ? '仍导出 WAV' : '导出 WAV', async () => {
            if (!preview.valid(choice)) return
            const verify = () => verifyApproval(approval(preview))
            await verify()
            if (!preview.valid(choice)) return
            const copy = URL.createObjectURL(await toneMark(blob)), a = download(copy, 'ArtIP-AI配音-' + Date.now() + '.wav')
            setTimeout(() => URL.revokeObjectURL(copy), 60000)
            a.verifyExport = verify
            if (reference) a.verifyPart = () => verifyToneUse(reference)
            body.append(a)
            a.click()
            a.remove()
          }),
        )
      } catch (err) {
        if (job.valid()) {
          status.textContent = '未保存配音'
          throw err
        }
      } finally {
        unwatch?.()
        reporting = false
        tone.disabled = box.disabled = pace.disabled = false
      }
    },
    'primary',
  )
  body.append(create)
}
function speechReview({ status, items }, replay) {
  if (status === 'too-long')
    return el('p', 'meta', '文字太长，未逐字对照。每段最多可对照 2000 字。')
  if (status === 'ambiguous')
    return el('p', 'meta', '原稿与转写有差异，无法唯一定位。请结合原声核对全文。')
  if (!items.length)
    return el('p', 'meta', '整理后的原稿与转写一致。发音和停顿仍需回听。')

  const labels = { missing: '转写缺字', extra: '转写多字', changed: '用字不同' }
  const line = (name, { before, text, after }) => {
    const chars = Array.from(text)
    const value = !text ? '〔无〕' : !text.trim() ? '〔空格〕'
      : chars.length <= 40 ? text : chars.slice(0, 20).join('') + '…' + chars.slice(-19).join('')
    return el('div', '', el('small', '', name),
      el('span', '', before, el('mark', '', value), after))
  }
  const source = replay ? '朗读稿' : '原稿'
  const hints = replay
    ? (items.some(x => Number.isFinite(x.at))
        ? '回听从差异附近开始，缺字时从前文附近开始。'
        : '时间信息不足，请用上方播放器回听。')
    : '仅对照文字。识别也会出错，请结合原声判断。'
  const panel = el('details', 'word-review',
    el('summary', '', source + '与转写有 ' + items.length + ' 处差异'),
    el('p', 'meta', hints))
  panel.open = items.length <= 4
  const limit = 20
  for (const { kind, draft, heard, at } of items.slice(0, limit)) {
    const row = el('section', '', el('strong', '', labels[kind]),
      line(source, draft), line('转写', heard))
    if (replay && Number.isFinite(at))
      row.append(button('从 ' + at.toFixed(2) + ' 秒回听', () => replay(at), 'replay'))
    panel.append(row)
  }
  if (items.length > limit)
    panel.append(el('small', '', '这里只列出前 20 处，完整转写见上方。'))
  return panel
}

async function matchSource() {
  const d = draft(), source = get(d.visual), script = d.script.trim()
  if (source?.kind !== 'video' || source.role !== active) throw Error('请选择一段视频')
  if (!script) throw Error('请先填写口播文案')
  show('核对原片台词',
    el('p', 'meta', '正在本机识别原声，关闭可取消。'))
  const job = watchSpeech(d)
  let report
  try {
    const { soundForRecognition } = await import('/artip/render.js')
    const { compareSpeech } = await import('/artip/speech.js')
    if (!job.valid(source)) return
    const sound = await soundForRecognition(source, job.signal)
    if (!job.valid(source)) return
    report = await compareSpeech(sound, script, job.signal)
  } catch (e) {
    if (job.valid(source)) body.replaceChildren(el('p', 'error', trouble(e)))
    return
  }
  if (!job.valid(source)) return
  const { rows, cuts, heard, counting, continuous } = report
  const found = rows.filter((r) => !r.issue).length
  const player = media('video', src(source))
  player.className = 'extract'
  show('核对原片台词',
    el('strong', '', androidApp ? '可定位 ' + found + ' / ' + rows.length + ' 句' : '原声与文案对照 · 仅核对文字'),
    el('p', 'tip', counting
      ? '原声主要是重复数数。可以提取形象和声音，但无法用这些口型直接讲解新文案。'
      : !androidApp
        ? '请回放原片核对发音和口型。转写不含逐字时间码，不会自动切片。'
      : !continuous
        ? '原句有重叠或顺序不同。可逐句回看，不会自动拼接。'
        : cuts.length
          ? '找到对应台词。时间为估算值，请回看嘴型与动作。'
          : '缺少能直接使用的原句。换音轨会保留原片的口型。'),
    player,
    el('small', 'meta', '本机识别结果，可能有错字'),
    el('p', 'meta', heard))
  if (report.differences) body.append(speechReview(report.differences))
  let stopAt = null
  player.ontimeupdate = () => {
    if (stopAt !== null && player.currentTime >= stopAt) {
      stopAt = null
      player.pause()
    }
  }
  const review = watchSpeech(d, () => { player.ontimeupdate = null })
  for (const row of rows) {
    if (row.issue) {
      body.append(el('p', 'tip', row.line, el('small', 'meta', ' · ' + row.issue)))
      continue
    }
    const stamp = (row.start / 30).toFixed(2) + ' – ' +
      (row.end / 30).toFixed(2) + ' 秒'
    body.append(button(el('span', '', row.line, el('small', '', '回看 ' + stamp)),
      async () => {
        if (!review.valid(source)) return
        player.currentTime = row.start / 30
        stopAt = row.end / 30
        player.scrollIntoView({ block: 'nearest' })
        try { await player.play() } catch (e) {
          if (review.valid(source)) throw e
        }
      }, 'quick'))
  }
  if (cuts.length) body.append(button('检查原声剪辑时间轴', () => {
    if (review.valid(source)) cutSheet(cuts, source)
  }, 'primary'))
  body.append(button('返回创作', close))
}
on($('matchSource'), matchSource)

function transcriptSheet() {
  const d = draft(),
    sources = [...assets('video').filter((x) => !x.design), ...assets('voice')]
  if (!sources.length) return pickMovie()
  const field = el('select')
  for (const x of sources)
    field.add(
      new Option((x.kind === 'video' ? '视频 · ' : '音频 · ') + nameOf(x), x.id),
    )
  if (sources.some((x) => x.id === d.visual)) field.value = d.visual
  const status = el(
    'p',
    'meta',
    '支持 1 秒至 3 分钟的普通话，声音仅在本机处理。核对后再应用，不会覆盖原片。',
  )
  show('提取口播文案', el('label', '', '选择素材', field), status)
  const job = watchSpeech(d)
  // The studio and the Android app have a recogniser of their own. A browser loads one for the first use.
  const here = !androidApp && (remoteStudio ? studioLost : !imageStudioAvailable)
  body.append(
    button(
      '开始离线转写',
      async () => {
        if (!job.valid()) return
        field.disabled = true
        status.textContent = '正在解码音轨并识别普通话…'
        try {
          const source = sources.find((x) => x.id === field.value)
          if (!source) throw Error('所选素材已变化，请重新打开。')
          const { soundForRecognition } = await import('/artip/render.js')
          const { recognize, subtitles } = await import('/artip/speech.js')
          if (!job.valid(source)) return
          const pcm = await soundForRecognition(source, job.signal)
          if (!job.valid(source)) return
          const cuts = await recognize(pcm, job.signal, here && ((share, heard) => {
            status.textContent = share < 1 ? '正在下载识别组件 ' + Math.floor(share * 100) + '%，关闭此窗口可取消。' : '正在识别普通话…' + (heard ? '已听完 ' + Math.floor(heard * 100) + '%' : '')
          }))
          if (!job.valid(source)) return
          const timed = cuts.length > 0 && cuts.every((c, i) =>
            Number.isSafeInteger(c.start) && Number.isSafeInteger(c.end) &&
            c.start === (i ? cuts[i - 1].end : 0) && c.end > c.start &&
            c.end <= Math.floor(pcm.duration * 30 + 0.001))
          const original = cuts.map((c) => c.text).join('\n')
          const lines = el('textarea')
          lines.value = original
          lines.rows = 6
          lines.maxLength = 2000
          const audio = media('voice', src(source))
          show(
            '校对口播文案',
            el(
              'p',
              'model',
              (timed ? '识别完成 · ' + cuts.length + ' 段 · ' : '仅识别文字 · ') +
                pcm.duration.toFixed(2) +
                ' 秒',
            ),
            audio,
            lines,
            el(
              'p',
              'meta',
              timed
                ? '时间为估算值，请对照声音核对。改错字不影响时间。要剪原片或导出字幕，行数须和识别结果一样。'
                : '缺少可靠时间码，仅可校对并采用文字。采用文案不会更换画面或音轨。',
            ),
          )
          let link
          const review = watchSpeech(d, () => {
            audio.pause()
            if (link) URL.revokeObjectURL(link)
          })
          body.append(
            button(
              '用作新文案',
              () => {
                if (!review.valid(source)) return
                const val = lines.value.trim()
                if (!val || val.length > 2000)
                  throw Error('请保留 1 至 2000 字')
                if (d.cuts && val !== d.script)
                  throw Error('请先退出分段剪辑，避免新文案沿用原来的时间码。')
                writeText(val, false)
                close()
                creation()
                setStage(0)
              },
              'primary',
            ),
          )
          if (!timed) return
          // A time belongs to a line, so a corrected character changes none.
          const kept = () => {
            const now = lines.value.split('\n').map((x) => x.trim()).filter(Boolean)
            return now.length === cuts.length && cuts.map((c, i) => ({ ...c, text: now[i] }))
          }
          const checkedCuts = () => {
            const rows = kept()
            if (!rows) throw Error('识别结果有 ' + cuts.length + ' 行。请保持行数不变，一行对应一句。')
            return rows
          }
          const actions = []
          if (source.kind === 'video')
            actions.push(
              button('按时间轴剪原片', () => {
                if (review.valid(source)) cutSheet(checkedCuts(), source)
              }),
            )
          actions.push(
            button('导出 SRT 字幕', () => {
              if (!review.valid(source)) return
              const srt = subtitles(checkedCuts())
              if (link) URL.revokeObjectURL(link)
              link = URL.createObjectURL(
                new Blob([srt], { type: 'text/plain' }),
              )
              const a = download(link, 'ArtIP-' + Date.now() + '.srt')
              body.append(a)
              a.click()
              a.remove()
            }),
          )
          lines.oninput = () => {
            for (const action of actions) action.disabled = !kept()
          }
          body.append(...actions)
        } catch (err) {
          if (job.valid()) {
            status.textContent = '转写未完成，原文件未改动。'
            throw err
          }
        } finally {
          field.disabled = false
        }
      },
      'primary',
    ),
  )
  const start = body.lastChild
  if (here) import('/artip/hear.js').then((x) => x.ready()).then((ready) => {
    if (ready || !job.valid() || field.disabled) return
    status.textContent = '首次使用需下载约 67 MB 的识别组件，之后一般不用再下载。' + status.textContent
    start.textContent = '下载并识别'
  }).catch(() => {})
}
on($('speech'), startSpeech)
on($('dub'), startSpeech)
on($('transcribe'), transcriptSheet)
if (!androidApp && !imageStudioAvailable) $('speech').querySelector('span').replaceChildren('AI 配音', el('small', '', '把文案读出来'))
$('webVoice').hidden = androidApp || imageStudioAvailable

function draw() {
  keepSoon()
  $('nick').textContent = $('userName').textContent =
    get('account')?.name || '本机用户'
  $('visitor').textContent =
    all('role').length + ' 个角色 · ' + all('job').length + ' 个作品'
  if (tab === 'ip') ipPage()
  if (tab === 'create') creation()
  if (tab === 'create') setStage(stage, false)
  if (tab === 'works') {
    works()
    cloudList()
  }
  if (tab === 'me') storage().catch(() => {})
}
// Some browsers empty the storage of a page that was not opened for a while. Safari does so
// after seven days of use without a visit: https://webkit.org/tracking-prevention/
async function storage() {
  const kept = await navigator.storage?.persisted?.() || (records.length > 0 && await navigator.storage?.persist?.())
  const { usage = 0 } = await navigator.storage?.estimate?.() || {}
  $('space').textContent = '已用 ' + (usage / 1048576).toFixed(0) + ' MB。' + (kept ? '浏览器已同意长期保留这些数据。'
    : '浏览器可能自动清理很久没有打开的网页数据，重要作品请下载，并定期备份。')
}
// The way back: the places that were visited, none twice, with the first page first. The button back
// of a phone goes this way, too. The browser's history has one entry for each place and one for an
// open sheet, so that ArtIP is only left from its first page.
let trail = [['ip', 0]], moving = null
const depth = () => trail.length - 1 + (sheet.open ? 1 : 0), entry = () => history.state?.artip || 0
function placed() {
  const step = tab === 'create' ? stage : 0, at = trail.findIndex(([page, n]) => page === tab && n >= step)
  trail = [...(at < 0 ? trail : trail.slice(0, at)), [tab, step]]
  keepSoon()
  settle()
}
async function settle() {
  await null // a sheet that gives way to another one changes nothing
  // A browser goes past the entries that were made before somebody touched the page.
  if (moving || blocked || navigator.userActivation?.hasBeenActive === false) return
  while (entry() < depth()) history.pushState({ artip: entry() + 1 }, '')
  if (entry() === depth()) return
  moving = setTimeout(() => { moving = null }, 1000) // a player on the page may have entries of its own
  history.go(depth() - entry())
}
function visit(way) {
  const [page, step] = way.at(-1)
  go(page)
  if (step) setStage(step)
  trail = way
}
history.scrollRestoration = 'manual'
document.addEventListener('click', settle)
window.addEventListener('popstate', () => {
  if (moving) clearTimeout(moving)
  else while (depth() > entry()) sheet.open ? close() : visit(trail.slice(0, -1))
  moving = null
  settle()
})
// What is typed is kept a moment later, and at once when the page goes out of sight, see keep.js.
let keeping = null, refused = false
const keepSoon = () => { keeping ??= setTimeout(keepNow, 300) }
function keepNow(calm = document.hidden) {
  clearTimeout(keeping)
  keeping = null
  if (blocked) return
  try {
    keep(drafts, keptRow)
    // Where nothing is kept, as after everything was cleared, there is no place to go back to.
    keepPlace({ role: active, trail: drafts.size ? trail : [['ip', 0]], calm: calm === true })
  } catch {
    if (!refused) toast('浏览器没有自动保存这次修改，请点“存草稿”。')
    refused = true
  }
}
window.addEventListener('pagehide', () => keepNow(true))
document.addEventListener('visibilitychange', () => {
  keepNow()
  if (news) catchUp()
})
// Another tab has changed something. It is taken over as soon as this one is seen and no sheet is open.
let coming = null
function hear() {
  news = true
  clearTimeout(coming)
  coming = setTimeout(catchUp, 500) // somebody may be typing over there
}
async function catchUp() {
  if (document.hidden) return
  clearTimeout(coming)
  await load()
  if (sheet.open) return
  news = false
  const came = follow(drafts, keptRow, takeIn)
  draw()
  for (const role of came) agree(drafts, keptRow, role)
  if (!current() || !drafts.get(undefined)?.script) return
  await takeText(undefined, active) // typed here while the other tab made the first role
  draw()
}
const takeIn = (role, kept) => drafts.set(role, blank(kept))
// Somebody goes on where they were. After a breakdown the page opens at the text, because the
// pictures of the later steps may have been too much for this device.
function openLast() {
  let last
  try {
    follow(drafts, keptRow, takeIn)
    last = lastPlace()
  } catch { /* this browser keeps nothing */ }
  if (get(last?.role)?.kind === 'role') active = last.role
  if (last?.calm) return visit(last.trail)
  if (last) trail = last.trail
  go(trail.at(-1)[0])
}
if (others) others.onmessage = hear
window.addEventListener('storage', (e) => {
  if (!e.key || e.key.startsWith('artip-draft-')) hear()
  if (!e.key || e.key === 'artip-service') serviceChanged()
  if (!e.key || e.key === videoTaskStore) {
    labelStudio()
    if (tab === 'works') cloudList()
  }
})
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return
  hear()
  serviceChanged()
})
// The service was disconnected in another window, or another one was connected there.
function serviceChanged() {
  const conn = ownService()
  if (JSON.stringify(conn) === JSON.stringify(own)) return
  useService(conn)
  showAssistant()
  if (serviceSheet === token) connectService()
}
function go(next) {
  if (blocked) return
  if (next !== tab) cancelSpeech?.()
  document.querySelectorAll('video,audio').forEach((m) => m.pause())
  for (const b of document.querySelectorAll('[data-tab]')) {
    const yes = b.dataset.tab === next
    $(b.dataset.tab).hidden = !yes
    if (yes) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  }
  if (next === 'create') stage = 0
  tab = next
  draw()
  scrollTo(0, 0)
  placed()
}
document
  .querySelectorAll('[data-tab]')
  .forEach((b) => (b.onclick = () => go(b.dataset.tab)))
document.querySelector('header a').onclick = (e) => {
  if (blocked || e.metaKey || e.ctrlKey || e.shiftKey) return
  e.preventDefault()
  go('ip')
}
$('newRole').onclick = () => roleForm()
$('rename').onclick = () => roleForm(true)
$('account').onclick = $('settings').onclick = settings
$('addSource').onclick = () => go('ip')
$('link').hidden = androidApp // the app has neither a service nor this file
on($('link'), async () => (await import('/artip/style.js')).open(kit))
$('shoot').onclick = () => withRole(() => shoot().catch(error))
// Refuse an oversized paste as a whole, before the browser silently clips its tail.
for (const id of fields) {
  const field = $(id)
  if (!(field.maxLength > 0)) continue
  field.addEventListener('paste', e => {
    const incoming = e.clipboardData?.getData('text/plain')?.replace(/\r\n?/g, '\n')
    if (incoming && field.value.length - (field.selectionEnd - field.selectionStart) + incoming.length > field.maxLength) {
      e.preventDefault()
      toast('超过此栏上限 ' + field.maxLength + '，未粘贴任何内容，原稿已保留。')
    }
  })
}
on($('generate'), runRender)
$('filter').onchange = works
$('order').onchange = () => {
  ascending = $('order').value === 'role'
  works()
}
on($('refresh'), async () => {
  await load()
  draw()
  toast('已刷新本机作品')
})
on($('backup'), prepareBackup)
$('service').hidden = androidApp
on($('service'), () => connectService())
// What is published now. The browser may still use files that it kept from an earlier visit.
async function published() {
  const res = await fetch('/artip/version.json?' + Date.now(), { credentials: 'omit', cache: 'no-store' })
  if (!res.ok) throw Error()
  const { version: name, date, notes } = await res.json()
  if (![name, date].every((x) => typeof x === 'string') || !Array.isArray(notes)) throw Error()
  return { name, date, notes: notes.map(String), newer: name !== version }
}
// The new version is fetched as a whole beside this one. It takes over when it is complete, see sw.js.
const next = (reg) => new Promise((ok, no) => {
  const coming = reg.installing || reg.waiting
  const look = () => !coming || coming.state === 'redundant' ? no(Error('新版本没有取回完整，当前版本可以继续用。请检查网络，过几分钟再试。'))
    : coming.state === 'installed' && ok(coming)
  coming?.addEventListener('statechange', look)
  look()
})
async function reload() {
  const reg = await navigator.serviceWorker?.getRegistration('/artip/')
  if (reg?.active && navigator.serviceWorker.controller) {
    await reg.update().catch(() => {})
    if (reg.installing || reg.waiting || (await published()).newer) {
      const ready = await next(reg)
      await new Promise((ok, no) => {
        navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })
        navigator.serviceWorker.addEventListener('message', (e) => e.data === 'busy' && no(Error('还有别的 ArtIP 页面开着。请先关掉它们，再点一次。')), { once: true })
        ready.postMessage('go')
      })
    }
    return location.reload()
  }
  await Promise.all(['app.js', 'app.css', 'render.js', 'speech.js', 'policy.js', 'mediabunny.js', 'index.html',
    'services.js', 'connect.js', 'orders.js', 'own.js', 'talk.js', 'load.js', 'backdrop.js', 'cutout.js', 'cutout-worker.js', 'hear.js', 'hear-worker.js', 'look.js', 'music.js', 'finish.js', 'style.js', 'publish.js', 'judge.js', 'check.js', 'keep.js', 'trouble.js']
    .map((name) => fetch('/artip/' + name, { cache: 'reload' }).catch(() => {})))
  location.reload()
}
on($('update'), async () => {
  const key = show('版本更新', el('p', '', '当前版本 ' + version), el('p', 'meta', '正在查看有没有新版本…'))
  const now = await published().catch(() => null)
  if (key !== token) return
  body.replaceChildren(
    el('p', '', '当前版本 ' + version),
    el('p', 'tip', !now ? '没有查到最新版本，请检查网络后再试。' : now.newer ? '有新版本 ' + now.name + '（' + now.date + '）。更新前请先保存草稿，素材和作品不受影响。'
      : '已经是最新版本（' + now.date + '）。'),
    ...(now ? [el('b', '', now.name + ' 的变化'), el('ul', 'notes', ...now.notes.map((x) => el('li', '', x)))] : []),
    button(now?.newer ? '更新到 ' + now.name : '重新载入', reload, 'primary'),
    button('开源组件与许可', licenses),
  )
})
// On the home screen of a phone the page looks and starts like an app.
let installer = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installer = e
})
$('install').hidden = androidApp || matchMedia('(display-mode: standalone)').matches
on($('install'), async () => {
  if (installer) {
    const ready = installer
    installer = null
    return ready.prompt()
  }
  const apple = /iPhone|iPad/.test(navigator.userAgent)
  show('添加到主屏幕',
    el('p', '', apple ? '在 Safari 里点分享按钮，再选“添加到主屏幕”。' : '点浏览器的菜单，再选“添加到主屏幕”或“安装”。微信里请先选择在浏览器中打开。'),
    el('p', 'tip', apple ? '苹果设备上，主屏幕里的 ArtIP 和 Safari 里的素材是分开保存的。已经有素材时，请先导出备份，再到主屏幕打开的 ArtIP 里恢复。'
      : '之后从主屏幕打开，和普通应用一样全屏使用。素材仍保存在这个浏览器里。'))
})
const mail = (text = '') => [Object.assign(el('a', 'primary', '写邮件'), { href: 'mailto:' + email + text }), button('复制邮箱', async () => {
  await navigator.clipboard.writeText(email)
  close()
  toast('邮箱已复制')
})]
// How it is done, in the order in which it happens.
const lessons = [
  ['拍一段自己说话的视频', '手机竖着放稳，拍 15 秒左右。脸对着光，头顶和双肩都拍进去，看着镜头正常说话。周围安静，画面里只有一个人。', 'stand'],
  ['导入视频', '点“AI 口播”，把视频导入。形象和声音都从这段视频里提取，以后每次都能用。', 'linen'],
  ['写台词，选样子', '写上要说的话，也可以点“帮我写”。再点选场景、衣服、姿势和神态。', 'suit'],
  ['先听声音，再看第一帧', '不满意就重新配音，或者换一张画面。都合适了再生成视频，一条 10 秒的要几分钟。', 'sit'],
  ['加字幕，保存成片', '看完点“加字幕，保存成片”，在“作品”里下载。发布时请勾选“内容由 AI 生成”。', 'knit'],
]
function lesson() {
  // A studio of one's own has neither film, and a part that does not load leaves no black field.
  const films = [['guide', '看一遍完整的做法，不到一分钟。'], ['demo', '这样做出来的一条片子。两段都由 AI 生成，人物是虚构的，声音和画面都不是真实拍摄。']].map(([name, text]) => {
    const film = Object.assign(media('video', '/artip/samples/' + name + '.mp4'), { className: 'extract', poster: '/artip/samples/' + name + '.jpg', preload: 'none' }), part = el('div', '', film, el('p', 'meta', text))
    film.onerror = () => part.remove()
    return part
  })
  show('新手教程', films[0],
    ...(worker('talk') ? [] : [el('p', 'tip', '没有 AI 账号也能做：导入自己的视频，剪辑、换背景、加字幕和配乐，再导出成片。'), button('从视频创建 IP', pickMovie)]),
    films[1], ...lessons.map(([title, text, picture], i) => el('div', 'step', Object.assign(el('img'), { src: '/artip/samples/' + picture + '.jpg', alt: '', loading: 'lazy' }), el('div', '', el('b', '', i + 1 + ' ' + title), el('p', 'meta', text + (i === 1 && !worker('talk') ? '第一次要先连上你自己的 AI 账号，页面会一步步说明。' : ''))))),
    el('div', 'do', button('开始做一条', () => start('talk'), 'primary')))
}
$('lesson').onclick = $('help').onclick = lesson
$('help').hidden = androidApp
$('contact').onclick = () => show('联系我们', el('p', '', email), ...mail())
$('report').onclick = () => show('投诉与举报',
  el('p', '', '有人冒用你的形象或声音，或者你看到用 ArtIP 制作的侵权、违法内容，请写邮件到 ' + email + '，说明：'),
  el('ol', 'notes', ...['作品的链接或截图，发布的平台和时间', '侵犯了谁的什么权利，你和当事人是什么关系。请先不要发身份证照片', '你的联系方式'].map((x) => el('li', '', x))),
  el('p', 'tip', '收到后 3 个工作日内回复，15 个工作日内给出结果。ArtIP 不保存也不公开任何人的作品，已经发布的内容请同时向发布它的平台投诉，由平台下架。'),
  ...mail('?subject=' + encodeURIComponent('投诉与举报') + '&body=' + encodeURIComponent('作品链接，发布的平台和时间：\n\n侵犯了谁的什么权利，我和当事人的关系：\n\n我的联系方式：\n')))
// A text that was copied here comes back without its last line, which is neither shown nor said: the film has its own mark.
document.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text/plain') || ''
  if (e.defaultPrevented || e.target.tagName !== 'TEXTAREA' || !text.includes(textMark) || !document.execCommand('insertText', false, unmarked(text))) return
  e.preventDefault()
  if (e.target === $('script')) draft().ai = true
})
// The browser's own menu would save what is played without its marks.
document.addEventListener('contextmenu', (e) => { if (e.target.matches('video,audio')) e.preventDefault() })
// The keyboard of a phone covers half of the screen. With a mouse a page that moves under it leads to
// a click on something else.
if (matchMedia('(pointer: coarse)').matches) document.addEventListener('focusin', (e) => {
  if (e.target.matches('textarea,input:not([type=checkbox],[type=file],[type=range])'))
    setTimeout(() => {
      if (e.target === document.activeElement)
        e.target.scrollIntoView({ block: 'center' })
    }, 300)
})
// What the parts of the page that live in files of their own need from this one. They are
// loaded when they are first used: (await import('/artip/name.js')).open(kit).
const kit = {
  filedModels, takeButton, takeOut, el, icon, on, button, show, close, ask, toast, error, body, consent, likeness, picker, captureScope, media, stamped, download, pause, taskRows, shortNote, minutes, frameQuality, referenceWindow, wave,
  // The films that are being made. orders.js looks after those of a visitor's own service.
  tasks: { list: videoTasks, keep: keepVideoTasks, changed() { labelStudio(); cloudList() } },
  labelled, inspect: videoReview, talkAgain, turn(role) { active = role; draw() },
  // A description that was refused is written anew from what stood there.
  filmAgain: (film, goods) => own ? withRole(async () => (await import('/artip/own.js')).open(kit, own, 'film', { film, goods })) : start('film'),
  // A clip that the owner's Mac makes is noted at once, and shown if its sheet is still open.
  follow(task, key) {
    task.created = Date.now()
    try { keepVideoTasks((rows) => [task, ...rows]) } catch { task.unsaved = true }
    if (key === token || task.unsaved) videoTask(task)
    else if (key) toast('已经提交，可以从“AI 生成视频”查看进度')
  },
  // Pictures by Agnes through the owner's Mac.
  agnes: {
    get model() { return agnesModel('image') },
    get headers() { return studioRequest('image') },
    scene: () => sceneSheet(),
  },
  // The assistant for texts. One sentence about a subject becomes words that can be spoken as they are.
  writer: {
    get name() { return assistant() },
    connect: (then) => connectService('text', then),
    consent: () => worker('text') === 'own' ? null : consent('本人已成年，同意将这句话发送给 ' + (assistant() === 'Claude' ? 'Claude（Anthropic）处理，占用本机登录的 Claude 账户用量。' : 'DeepSeek 处理。'), 'text-' + assistant()),
    async write(about, seconds, yes, signal) {
      if (yes && !yes.box.checked) throw Error('请先同意把这句话发送出去。')
      const out = checkedVerdict(await request({ mode: 'write', text: about + '。写成一段口播台词，约 ' + Math.round(seconds * 4.3) + ' 个字，只要说出口的话。', notes: '', seconds, consent: true }, signal))
      const text = out.result.replace(/[（(【[][^）)】\]]{0,40}[）)】\]]/g, '').replace(/^\s*(?:标题|口播|文案|台词|主播)[:：]\s*/gm, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s*\n\s*/g, '\n').trim()
      if (out.decision === 'block' || !text) throw Error('没有写出可用的台词。' + (out.risks[0] || '请换一种说法再试。'))
      return { text: text.slice(0, 400), risks: out.risks }
    },
    // Titles, a few words and topics for the post.
    async titles(script, seconds, yes, signal) {
      if (yes && !yes.box.checked) throw Error('请先同意把文案发送出去。')
      const out = checkedVerdict(await request({ mode: 'title', text: script, notes: '', seconds: Math.round(seconds), consent: true }, signal))
      if (out.decision === 'block' || !out.result) throw Error('没有写出可用的文字。' + (out.risks[0] || '请稍后再试。'))
      return { text: out.result.trim().slice(0, 1000), risks: out.risks }
    },
  },
  // What is written on the page 创作, unless a speaking clip has brought it there.
  text: () => get(draft().visual)?.talk ? '' : draft().script.trim().slice(0, 400),
  withRole, current, get, assets, clipFacts, src, save, add, uid, draft, creation, voiceIssue, writeText, setStage, go, draw, severe, review, worst, drawable, check: checked, renderSnapshot, recordMetadata,
  get token() { return token },
  get active() { return active },
  get studio() { return studio },
  // For what a part starts by itself. Who looks at pictures is the own Mac also while it sleeps.
  start, connectService, withStudio, get own() { return own },
  looker: () => worker('look') || (imageStudioAvailable && (!studio || studioLost) ? 'mac' : ''),
  get cleanup() { return cleanup },
  set cleanup(fn) { cleanup = fn },
  rooms,
  backdrops: () => all('image').filter((x) => x.role === active && x.backdrop),
  goods: () => all('image').filter((x) => x.role === active && x.goods),
  async keepGoods(file) {
    await createImageBitmap(file).then((x) => x.close()).catch(() => { throw Error(unreadable('image', file.name)) })
    const id = uid(), made = await (await reader()).markedPicture(file)
    await save({ id, role: active, kind: 'image', goods: true, ...(made ? { design: true } : {}), name: '商品-' + file.name, created: Date.now(), blob: file })
    return id
  },
}
// Said on arrival and not after the work is done: some browsers cannot write a film. The code
// that is loaded for this answer is needed for the first import anyway.
async function checkBrowser() {
  const can = await import('/artip/render.js').then((x) => x.canExport()).catch(() => null)
  if (!can || (can.video && can.sound)) return
  $('support').hidden = false
  $('support').textContent = (can.video ? '这个浏览器导出的视频没有声音（缺少 AAC 编码）。' : '这个浏览器不能导出视频（缺少 H.264 编码）。') +
    (/MicroMessenger/i.test(navigator.userAgent) ? '请点右上角的菜单，选择在浏览器中打开。' : '请换用新版 Chrome 或 Edge，苹果设备请升级到 iOS 26 或 Safari 26 以上。')
}
// Do not seed withdrawn assets, even on a fresh installation.
try {
  await dbOpen()
  await load()
  answersOfRoles()
  openLast()
  markOldPictures().catch(() => {})
  setTimeout(() => {
    checkBrowser()
    if (!androidApp) ordered('tidy').catch(() => {})
    // The page still opens when its host cannot be reached, see sw.js.
    if (!androidApp && navigator.serviceWorker && (location.protocol === 'https:' || location.hostname === 'localhost'))
      navigator.serviceWorker.register('/artip/sw.js').then(next).then((x) => x.postMessage({ version })).catch(() => {})
    published().then((x) => { if (x.newer && !sheet.open) toast('有新版本 ' + x.name + '，在“我的”里点版本更新') }).catch(() => {})
  }, 1500)
} catch {
  blocked = true
  $('offline').hidden = false
  $('offline').textContent =
    '无法访问浏览器本机存储。请允许网站存储，退出隐私浏览并重新加载。'
  document.querySelectorAll('button').forEach((b) => (b.disabled = true))
}

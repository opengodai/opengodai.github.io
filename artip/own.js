// Pictures and clips by the AI service that a visitor has connected with a key of their own.
// The owner's Mac draws pictures in the same sheet, with the key that it keeps.
import { services, model, prices, dataURL, draw, speak, readyVoices, startFilm, filmState, fetchFilm } from './services.js'

export const yuan = (n) => !n ? '免费' : n < .01 ? '不到 0.01 元' : '约 ' + (n < 1 ? n.toFixed(2) : n.toFixed(1)) + ' 元'
// The models paint the faces and streets of Europe when nobody tells them where they are.
const elsewhere = /外国|老外|外籍|欧美|[东西南北]欧|欧洲|非洲|[南北拉]美|[美英法德韩泰]国|日本|印度|俄罗斯|意大利|西班牙|中东|巴黎|伦敦|纽约|东京|首尔|白人|黑人|混血|金发|碧眼|foreign|western|europe|america|africa|japan|korea|india|french|german|italian|british|blond/i
export const inChina = (words) => elsewhere.test(words) ? words : words + '\n画面里如果有人物，都是当代中国人，环境也是今天的中国。画面里没有多余的文字。'

const shapes = [['竖屏 9∶16', '9:16'], ['横屏 16∶9', '16:9']]
const options = (kit, list) => {
  const field = kit.el('select')
  for (const [name, id] of list) field.add(new Option(name, id))
  return field
}
// One of the role's pictures to go by.
function choice(kit, none) {
  const images = kit.assets('image'), field = options(kit, [[none, ''], ...images.map((x) => [x.name, x.id])])
  return { field, get picture() { return images.find((x) => x.id === field.value)?.blob } }
}
// A picture to go by is sent no larger than a model reads it.
async function smaller(blob, side = 2048) {
  const bitmap = await createImageBitmap(blob), scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', .93))
}
const onMac = (kit) => ({
  name: kit.agnes.model, cost: 0, terms: 'Agnes AI', make: kit.agnes.model,
  async paint({ words, pictures: [picture], shape, signal }) {
    const res = await fetch('/artip/api/images/draw', { method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json', 'X-ArtIP-Consent': 'agnes-picture-v1', ...kit.agnes.headers },
      body: JSON.stringify({ prompt: words, shape, ...(picture ? { picture: (await dataURL(picture)).split(',')[1] } : {}) }) })
      .catch(() => { signal.throwIfAborted(); throw Error('生图连接中断，请稍后再试。') })
    if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || '生图失败，请稍后再试。')
    return res.blob()
  },
})
const byKey = (conn) => ({
  name: services[conn.service].name, cost: prices[conn.service].picture, terms: services[conn.service].name, make: model(conn.service, 'picture'),
  paint: ({ words, ...wish }) => draw(conn, { words: inChina(words), ...wish }),
})
export const open = (kit, conn, kind) => ({ picture: pictureSheet, film: filmSheet, voice: voiceSheet })[kind](kit, conn)

function pictureSheet(kit, conn) {
  const { el, button, show, body } = kit, by = conn ? byKey(conn) : onMac(kit), { name, cost, terms } = by
  const words = Object.assign(el('textarea'), { maxLength: 1000, rows: 4, placeholder: '例如，一位三十岁左右的女老师站在明亮的教室里，白衬衫，微笑看着镜头' })
  const shape = options(kit, [...shapes, ['方形 1∶1', '1:1']]), from = choice(kit, '不用，直接生成'), status = el('p', 'tip'), control = new AbortController()
  status.setAttribute('role', 'status')
  from.field.onchange = () => { words.placeholder = from.field.value ? '例如，保持人物的脸和发型不变，换成深蓝色西装，背景换成茶室' : '例如，一位三十岁左右的女老师站在明亮的教室里，白衬衫，微笑看着镜头' }
  const grant = !conn && kit.consent('我同意将描述和选中的图片发送给 Agnes AI 生成图片。', 'picture-Agnes AI')
  const make = button('生成图片（' + yuan(cost) + '）', async () => {
    const text = words.value.trim(), fields = [words, shape, from.field, ...(grant ? [grant.box] : [])]
    if (!text || kit.severe(text)) throw Error('请填写安全的图片描述。')
    if (grant && !grant.box.checked) throw Error('请先同意把描述发送给 Agnes AI。')
    body.querySelector('.error')?.remove()
    for (const field of fields) field.disabled = true
    status.textContent = '正在生成，通常要半分钟到两分钟。关闭窗口就不再等待，已经发出的请求可能仍会计费。'
    try {
      const blob = await by.paint({ words: text, pictures: from.picture ? [await smaller(from.picture)] : [], shape: shape.value, signal: control.signal })
      if (key !== kit.token) return
      kit.add('image', new File([blob], 'AI生成-' + by.make + '-' + Date.now() + '.png', { type: 'image/png' }), null,
        { note: 'AI 生成的图片，不是真实拍摄。保存时写入生成标识，用它导出的成片会带可见标识。' })
    } finally {
      for (const field of fields) field.disabled = false
      status.textContent = ''
    }
  }, 'primary')
  const key = show('AI 生成形象', ...(conn ? [] : [button('静态造型设计 · 从角色原片选帧', kit.agnes.scene)]), el('p', 'model', name), el('label', '', '描述', words),
    el('div', 'split', el('label', '', '画幅', shape), el('label', '', '照着这张图改', from.field)),
    el('p', 'meta', '描述' + (cost ? '和选中的图片会发给' + terms + '，费用计入你自己的账户，有免费额度时先用免费额度。' : '和选中的图片会发给' + terms + '，内容可能用于改进它的产品和模型。')), ...(grant ? [grant.node] : []), status, make)
  kit.cleanup = () => control.abort()
  words.focus()
}

function filmSheet(kit, conn) {
  const { el, button, show, body } = kit, { name } = services[conn.service], cost = prices[conn.service].film, control = new AbortController()
  const words = Object.assign(el('textarea'), { maxLength: 2000, rows: 5, placeholder: '写清楚谁、在哪里、做什么、镜头怎么动、有什么声音。例如，清晨的茶山，一位女士弯腰采茶，镜头慢慢推近，有鸟叫和风声' })
  const most = conn.service === 'agnes' ? 12 : 15, seconds = options(kit, Array.from({ length: most - 3 }, (_, i) => [i + 4 + ' 秒', String(i + 4)]))
  const shape = options(kit, shapes), size = options(kit, Object.keys(cost).map((x) => [x, x])), first = choice(kit, '不用'), status = el('p', 'tip')
  seconds.value = conn.service === 'agnes' ? '10' : '5'
  shape.value = kit.draft().orientation === 'landscape' ? '16:9' : '9:16'
  status.setAttribute('role', 'status')
  const price = () => { make.textContent = '生成视频（' + yuan(cost[size.value] * seconds.value) + '）' }
  const make = button('', async () => {
    const text = words.value.trim(), fields = [words, seconds, shape, size, first.field]
    if (!text || kit.severe(text)) throw Error('请填写安全的画面描述。')
    body.querySelector('.error')?.remove()
    for (const field of fields) field.disabled = true
    status.textContent = '正在提交…'
    try {
      const advice = await kit.check(text, control.signal), wish = { words: inChina(text), seconds: +seconds.value, shape: shape.value, size: size.value, picture: first.picture, signal: control.signal }
      const { id, model } = await queued(() => startFilm(conn, wish), (t) => { status.textContent = t }, kit, control.signal)
      kit.follow({ id, model, seconds: seconds.value, note: text.length > 40 ? text.slice(0, 39) + '…' : text, own: conn.service, ...(advice ? { advice } : {}) }, key)
    } finally {
      for (const field of fields) field.disabled = false
      status.textContent = ''
    }
  }, 'primary')
  seconds.onchange = size.onchange = price
  price()
  const key = show('AI 生成视频', ...kit.taskRows(), el('p', 'model', name), el('label', '', '画面描述', words),
    el('div', 'split', el('label', '', '时长', seconds), el('label', '', '画幅', shape)), el('div', 'split', el('label', '', '画质', size), el('label', '', '第一帧用这张图', first.field)),
    el('p', 'meta', (cost['720P'] ? '按 2026 年 12 月 29 日的标价估算，费用计入你自己的账户。' : '免费，但队列经常是满的。内容可能用于改进它的产品和模型。') + '生成的人物不会按文案说话，要说话请用 AI 口播。'), status, make)
  kit.cleanup = () => control.abort()
  words.focus()
}

// Reads the script of the draft aloud, for a photo or for a film whose own sound is not wanted.
function voiceSheet(kit, conn) {
  const { el, button, show, body } = kit, d = kit.draft(), text = d.script.trim(), owner = { ...kit.current() }, control = new AbortController(), { signal } = control
  const films = kit.assets('video').filter((x) => !x.design || x.example), voice = options(kit, [...readyVoices.map(([id, name]) => [name, id]), ...films.map((x) => ['视频里的声音 · ' + x.name, 'film:' + x.id])])
  const mood = options(kit, [['亲切', 'warm'], ['沉稳', 'calm'], ['热情', 'lively'], ['严肃', 'serious']]), rate = options(kit, [['正常', '1'], ['慢一些', '0.9'], ['快一些', '1.12']])
  const grant = kit.consent('声音是我本人的，或者我已得到对方同意，可以用来合成新的配音。', kit.likeness()), known = grant.node.hidden, status = el('p', 'tip'), result = el('div')
  const film = () => films.find((x) => 'film:' + x.id === voice.value), fields = [voice, mood, rate, grant.box], cost = yuan(prices[conn.service].speech * text.length)
  let url
  status.setAttribute('role', 'status')
  const clear = () => {
    result.replaceChildren()
    if (url) URL.revokeObjectURL(url)
    url = ''
  }
  const changed = () => {
    clear()
    grant.node.hidden = known || !film() || !!film().example
  }
  voice.onchange = mood.onchange = rate.onchange = changed
  const make = button('读出来（' + cost + '）', async () => {
    if (film() && !film().example && !grant.box.checked) throw Error('请先确认可以使用这个声音。')
    body.querySelector('.error')?.remove()
    clear()
    for (const field of fields) field.disabled = true
    status.textContent = '正在配音…'
    try {
      const { filmVoice, voiceMoods } = await import('/artip/talk.js'), tell = (x) => { status.textContent = x }
      const id = film() ? await filmVoice(kit, conn, film(), signal, tell) : voice.value
      tell('正在配音…')
      const { sound } = await speak(conn, { voice: id, text, mood: voiceMoods[mood.value], rate: +rate.value, signal })
      const heard = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await sound.arrayBuffer()), seconds = heard.duration
      if (key !== kit.token) return
      const file = new File([kit.wave(heard.getChannelData(0).slice(), heard.sampleRate, 1, true)], 'AI 配音 · ' + text.slice(0, 16).replace(/[\\/:*?"<>|\n]/g, '') + '.wav', { type: 'audio/wav' })
      url = URL.createObjectURL(file)
      result.append(kit.media('voice', url), el('p', 'meta', '共 ' + seconds.toFixed(1) + ' 秒。' + (seconds > 60 ? '成片最长 60 秒，后面的读不完，请先精简文案。' : '请听一遍，读错的字可以在文案里换成读音相同的字。')), button('采用配音', async () => {
        if (kit.draft() !== d || d.script.trim() !== text) throw Error('文案已经改过，请重新配音。')
        const item = { id: kit.uid(), role: owner.id, kind: 'voice', synthetic: true, script: text, origin: { name: owner.name, created: owner.created, reference: null }, name: file.name, created: Date.now(), blob: file }
        await kit.save(item, undefined, { owner, inputs: [], signal, valid: () => key === kit.token && kit.active === owner.id })
        Object.assign(d, { speaker: item.id, seconds: String(Math.min(60, Math.max(1, Math.ceil(seconds)))) })
        kit.close()
        kit.creation()
        kit.toast('已采用配音，成片时长改为 ' + d.seconds + ' 秒')
      }, 'primary'))
    } finally {
      for (const field of fields) field.disabled = false
      status.textContent = ''
    }
  }, 'primary')
  const key = show('AI 配音', el('p', 'copy', text), el('label', '', '声音', voice), el('div', 'split', el('label', '', '语气', mood), el('label', '', '语速', rate)),
    el('p', 'meta', '文案' + (films.length ? '和选中的声音' : '') + '会发给' + services[conn.service].name + '，费用计入你自己的账户，有免费额度时先用免费额度。照片不会开口说话，要让人物说话请用 AI 口播。'), grant.node, status, make, result)
  changed()
  kit.cleanup = () => {
    control.abort()
    clear()
  }
}

// The free queue can stay full for hours. Nothing is created and nothing is paid while it is, so the
// order is given again, with growing pauses, as long as its sheet is open.
async function queued(run, tell, kit, signal) {
  for (let n = 1; ; n++) {
    try { return await run() } catch (err) {
      if (err.kind !== 'busy') throw err
      const end = Date.now() + Math.min(30 * 2 ** (n - 1), 600) * 1000
      for (let left; (left = Math.ceil((end - Date.now()) / 1000)) > 0;) {
        tell(err.message.replace('，请稍后再试', '') + '已尝试 ' + n + ' 次，' + (left > 90 ? Math.ceil(left / 60) + ' 分钟' : left + ' 秒') + '后自动重试。关闭窗口即停止。')
        await kit.pause(1000, signal)
      }
      tell('正在提交…')
    }
  }
}

// The page follows every clip in the same way. These are the answers for one of a visitor.
export async function filmRequest(conn, path, data, signal) {
  if (conn?.service !== data.own) throw Error('这段视频是用' + services[data.own].name + '生成的。请先重新连接它，再回来取。')
  const task = { id: data.video_id, model: data.model }
  if (path === 'video-status') {
    const { state, share, url, reason } = await filmState(conn, task, signal).catch((err) => { throw Object.assign(err, { retry: ['busy', 'network'].includes(err.kind) }) })
    task.url = url
    return { status: { waiting: 'queued', working: 'in_progress', done: 'completed', failed: 'failed' }[state], progress: Math.round((share || 0) * 100), error: reason, url }
  }
  const { url } = await filmState(conn, task, signal)
  try { return await fetchFilm(conn, task, url, signal) } catch (err) {
    signal?.throwIfAborted()
    // What a page may not read can still be opened, saved and imported by hand.
    throw Object.assign(err, { address: conn.service === 'agnes' && url })
  }
}

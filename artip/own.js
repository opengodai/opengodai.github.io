// Pictures and clips by the AI service that a visitor has connected with a key of their own.
// The owner's Mac draws pictures in the same sheet, with the key that it keeps.
import { services, model, prices, speechPrice, yuan, dataURL, draw, speak, readyVoices } from './services.js'
import { begin, drop, send, watch } from './orders.js'

// The models paint the faces and streets of Europe when nobody tells them where they are.
const elsewhere = /外国|老外|外籍|欧美|[东西南北]欧|欧洲|非洲|[南北拉]美|[美英法德韩泰]国|日本|印度|俄罗斯|意大利|西班牙|中东|巴黎|伦敦|纽约|东京|首尔|白人|黑人|混血|金发|碧眼|foreign|western|europe|america|africa|japan|korea|india|french|german|italian|british|blond/i
// Food, styles and places here whose names only look like those of another country, as in people.go.
const named = /[美英法意日韩西欧]式|(?:瑞士|荷兰|法国|德国|意大利|土耳其|韩国|日本|印度|泰国|越南|美国|加拿大|北欧|新西兰|巴西)(?:卷|豆|梧桐|面|菜|料理|烤肉|香肠|啤酒|红酒|咖啡|飞饼|香水|火腿|香米|榴莲|大杏仁|鹅|奶粉|风|进口)|[江云海湖河济淮西东]南美|[江湖河西东]北美|[今明当即近每]日本|明白人|白人参/g
const here = '\n画面里如果有人物，都是当代中国人，环境也是今天的中国。画面里没有多余的文字。'
export const inChina = (words) => elsewhere.test(words.replace(named, '')) ? words : words + here

const shapes = [['竖屏 9∶16', '9:16'], ['横屏 16∶9', '16:9']]
const options = (kit, list) => {
  const field = kit.el('select')
  for (const [name, id] of list) field.add(new Option(name, id))
  return field
}
// One of the role's pictures to go by.
function choice(kit, none) {
  const images = kit.assets('image'), field = options(kit, [[none, ''], ...images.map((x) => [x.name, x.id])])
  return { field, get picture() { return images.find((x) => x.id === field.value) } }
}
// A picture as the models take it: a JPEG no larger than they read it, on white, because what was cut
// out would stand on black, and without the place that a phone has written into the file. With a
// shape it is cut to that, somewhat above the middle, where a face is.
export async function fitted(blob, shape = '') {
  const bitmap = await createImageBitmap(blob), canvas = document.createElement('canvas'), pen = canvas.getContext('2d')
  const [a, b] = shape ? shape.split(':') : [bitmap.width, bitmap.height], width = Math.min(bitmap.width, bitmap.height * a / b), height = width * b / a
  const scale = Math.max(Math.min(1, 2048 / Math.max(width, height)), 240 / Math.min(width, height)) // no model takes less than 240
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  pen.fillStyle = 'white'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(bitmap, (bitmap.width - width) / 2, (bitmap.height - height) * .4, width, height, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', .94))
}
const onMac = (kit) => ({
  name: kit.agnes.model, cost: () => 0, terms: 'Agnes AI', make: kit.agnes.model,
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
  name: services[conn.service].name, cost: (given) => prices[conn.service].picture + (given ? prices[conn.service].given : 0), terms: services[conn.service].name, make: model(conn.service, 'picture'),
  paint: ({ words, ...wish }) => draw(conn, { words: inChina(words), ...wish }),
})
export const open = (kit, conn, kind, again) => ({ picture: pictureSheet, film: filmSheet, voice: voiceSheet })[kind](kit, conn, again)
// What was typed stays until it is used, also when the sheet is closed or the page is loaded again.
function kept(field, name) {
  const read = () => { try { return JSON.parse(localStorage.getItem('artip-words')) || {} } catch { return {} } }
  const write = (text) => { try { localStorage.setItem('artip-words', JSON.stringify({ ...read(), [name]: text })) } catch { /* It stays in this window. */ } }
  field.value = read()[name] || ''
  field.oninput = () => write(field.value)
  return () => write('')
}

function pictureSheet(kit, conn) {
  const { el, button, show, body } = kit, by = conn ? byKey(conn) : onMac(kit), { name, cost, terms } = by
  const words = Object.assign(el('textarea'), { maxLength: 1000, rows: 4, placeholder: '例如，一位三十岁左右的女老师站在明亮的教室里，白衬衫，微笑看着镜头' })
  const shape = options(kit, [...shapes, ['方形 1∶1', '1:1']]), from = choice(kit, '不用，直接生成'), status = el('p', 'tip'), control = new AbortController()
  kept(words, 'picture') // a picture is often made again with a few other words
  status.setAttribute('role', 'status')
  const rights = kit.likeness(() => from.picture)
  from.field.onchange = () => {
    rights.reset()
    words.placeholder = from.field.value ? '例如，保持人物的脸和发型不变，换成深蓝色西装，背景换成茶室' : '例如，一位三十岁左右的女老师站在明亮的教室里，白衬衫，微笑看着镜头'
    make.textContent = '生成图片（' + yuan(cost(from.field.value)) + '）'
  }
  const grant = !conn && kit.consent('我同意将描述和选中的图片发送给 Agnes AI 生成图片。', 'picture-Agnes AI')
  const make = button('', async () => {
    const text = words.value.trim(), fields = [words, shape, from.field, rights.box, ...(grant ? [grant.box] : [])]
    if (!text) throw Error('请先填写图片描述。')
    kit.drawable(text, '图片描述')
    if (!rights.box.checked) throw Error('请先确认可以使用这张图片。')
    if (grant && !grant.box.checked) throw Error('请先同意把描述发送给 Agnes AI。')
    body.querySelector('.error')?.remove()
    for (const field of fields) field.disabled = true
    status.textContent = '正在生成，通常要半分钟到两分钟。关闭窗口就不再等待，已经发出的请求可能仍会计费。'
    try {
      const blob = await by.paint({ words: text, pictures: from.picture ? [await fitted(from.picture.blob)] : [], shape: shape.value, signal: control.signal })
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
    el('p', 'meta', '描述' + (cost() ? '和选中的图片会发给' + terms + '，费用计入你自己的账户，有免费额度时先用免费额度。' : '和选中的图片会发给' + terms + '，内容可能用于改进它的产品和模型。')), rights.node, ...(grant ? [grant.node] : []), status, make)
  from.field.onchange()
  kit.cleanup = () => control.abort()
  words.focus()
}

// again: a film that was refused, and what it was to be made from.
function filmSheet(kit, conn, again) {
  const { el, button, show, body } = kit, { name } = services[conn.service], cost = prices[conn.service].film, control = new AbortController()
  const words = Object.assign(el('textarea'), { maxLength: 2000, rows: 5, placeholder: '写清楚谁、在哪里、做什么、镜头怎么动、有什么声音。例如，清晨的茶山，一位女士弯腰采茶，镜头慢慢推近，有鸟叫和风声' })
  const most = conn.service === 'agnes' ? 12 : 15, seconds = options(kit, Array.from({ length: most - 3 }, (_, i) => [i + 4 + ' 秒', String(i + 4)]))
  const shape = options(kit, shapes), size = options(kit, Object.keys(cost).map((x) => [x, x])), first = choice(kit, '不用'), rights = kit.likeness(() => first.picture), status = el('p', 'tip')
  seconds.value = conn.service === 'agnes' ? '10' : '5'
  shape.value = kit.draft().orientation === 'landscape' ? '16:9' : '9:16'
  const used = kept(words, 'film')
  if (again?.goods) {
    const { text, words: sent, seconds: long, shape: form, size: fine, from = '' } = again.goods
    words.value = text || sent.replace(here, '')
    for (const [field, value] of [[seconds, String(long)], [shape, form], [size, fine], [first.field, from]]) if (Array.from(field.options || field.children).some((x) => x.value === value)) field.value = value
  }
  status.setAttribute('role', 'status')
  const price = () => { make.textContent = '生成视频（' + yuan(cost[size.value] * seconds.value) + '）' }
  const make = button('', async () => {
    const text = words.value.trim(), fields = [words, seconds, shape, size, first.field, rights.box]
    if (!text) throw Error('请先填写画面描述。')
    kit.drawable(text, '画面描述')
    if (!rights.box.checked) throw Error('请先确认可以使用这张图片。')
    body.querySelector('.error')?.remove()
    for (const field of fields) field.disabled = true
    status.textContent = '正在检查描述…'
    try {
      const advice = await kit.check(text, control.signal), picture = first.picture && await fitted(first.picture.blob, shape.value)
      const wish = { how: 'film', text, from: first.field.value, words: inChina(text), seconds: +seconds.value, shape: shape.value, size: size.value, picture }, like = JSON.stringify([conn.root, wish.words, seconds.value, shape.value, size.value, first.field.value])
      // The same words while their order is on its way would be a second one by mistake.
      const twin = kit.tasks.list().find((x) => x.like === like && x.pieces?.some((p) => p.sent && !p.id))
      const film = { id: twin?.id || kit.uid(), own: conn.service, model: model(conn.service, 'film'), seconds: seconds.value, note: text.length > 40 ? text.slice(0, 39) + '…' : text, like, created: Date.now(), ...(advice ? { advice } : {}), pieces: [{ key: kit.uid(), seconds: +seconds.value, price: cost[size.value] * seconds.value }] }
      if (!twin) {
        await begin(kit, film, [wish])
        if (again) await drop(kit, again.film.id) // nothing was paid for it
        send(kit, [film.id])
      }
      used()
      if (key === kit.token) watch(kit, film.id)
    } finally {
      for (const field of fields) field.disabled = false
      status.textContent = ''
    }
  }, 'primary')
  seconds.onchange = size.onchange = price
  first.field.onchange = rights.reset
  price()
  const key = show('AI 生成视频', ...kit.taskRows(), el('p', 'model', name), el('label', '', '画面描述', words),
    el('div', 'split', el('label', '', '时长', seconds), el('label', '', '画幅', shape)), el('div', 'split', el('label', '', '画质', size), el('label', '', '第一帧用这张图', first.field)),
    el('p', 'meta', (cost['720P'] ? '按 2026 年 12 月 29 日的标价估算，费用计入你自己的账户。' : '免费，但队列经常是满的。内容可能用于改进它的产品和模型。') + '生成的人物不会按文案说话，要说话请用 AI 口播。'), rights.node, status, make)
  kit.cleanup = () => control.abort()
  words.focus()
}

// Reads the script of the draft aloud, for a photo or for a film whose own sound is not wanted.
function voiceSheet(kit, conn) {
  const { el, button, show, body } = kit, d = kit.draft(), text = d.script.trim(), owner = { ...kit.current() }, control = new AbortController(), { signal } = control
  const films = kit.assets('video').filter((x) => !x.design || x.example), voice = options(kit, [...readyVoices.map(([id, name]) => [name, id]), ...films.map((x) => ['视频里的声音 · ' + x.name, 'film:' + x.id])])
  const mood = options(kit, [['亲切', 'warm'], ['沉稳', 'calm'], ['热情', 'lively'], ['严肃', 'serious']]), rate = options(kit, [['正常', '1'], ['慢一些', '0.9'], ['快一些', '1.12']])
  const film = () => films.find((x) => 'film:' + x.id === voice.value), grant = kit.likeness(film), status = el('p', 'tip'), result = el('div')
  const fields = [voice, mood, rate, grant.box], cost = yuan(speechPrice(text) + prices[conn.service].check)
  let url
  status.setAttribute('role', 'status')
  const clear = () => {
    result.replaceChildren()
    if (url) URL.revokeObjectURL(url)
    url = ''
  }
  const changed = () => {
    clear()
    grant.reset()
  }
  voice.onchange = mood.onchange = rate.onchange = changed
  const make = button('读出来（' + cost + '）', async () => {
    if (!grant.box.checked) throw Error('请先确认可以使用这个声音。')
    body.querySelector('.error')?.remove()
    clear()
    for (const field of fields) field.disabled = true
    status.textContent = '正在检查文案…'
    try {
      const { filmVoice, voiceMoods } = await import('/artip/talk.js'), tell = (x) => { status.textContent = x }, advice = await kit.check(text, signal)
      const id = film() ? await filmVoice(kit, conn, film(), signal, tell) : voice.value
      tell('正在配音…')
      const { sound } = await speak(conn, { voice: id, text, mood: voiceMoods[mood.value], rate: +rate.value, signal })
      const heard = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await sound.arrayBuffer()), seconds = heard.duration
      if (key !== kit.token) return
      const file = new File([kit.wave(heard.getChannelData(0).slice(), heard.sampleRate, 1, true)], 'AI 配音 · ' + text.slice(0, 16).replace(/[\\/:*?"<>|\n]/g, '') + '.wav', { type: 'audio/wav' })
      url = URL.createObjectURL(file)
      result.append(kit.media('voice', url), el('p', 'meta', '共 ' + seconds.toFixed(1) + ' 秒。' + (seconds > 60 ? '成片最长 60 秒，后面的读不完，请先精简文案。' : '请听一遍，读错的字可以在文案里换成读音相同的字。')), ...(advice ? [el('p', 'riskNote', advice)] : []), button('采用配音', async () => {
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

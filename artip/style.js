// 参考视频风格: somebody likes a video on another platform and wants an own film that looks like
// it. No platform lets a page see its videos, so the visitor adds screenshots or a saved file.
// The owner's Mac looks at them, or the service that a visitor has connected. Only words come
// back, about clothes, posture, gestures, expression, room, light and framing. The pictures go
// into that one question and nowhere else.
import { ask, dataURL } from './services.js'
import { suggest, moods } from './talk.js'
import { unreadable } from './trouble.js'

const platforms = [
  { name: '抖音', hosts: ['douyin.com', 'iesdouyin.com'], frame: 'phone',
    id: (u) => (/\/video\/(\d{15,20})\b/.exec(u.pathname) || /^(\d{15,20})$/.exec(u.searchParams.get('modal_id') || ''))?.[1],
    player: (id) => 'https://open.douyin.com/player/video?vid=' + id + '&autoplay=0' },
  { name: 'TikTok', hosts: ['tiktok.com'], frame: 'tall', id: (u) => /\/(?:video|v1)\/(\d{15,20})\b/.exec(u.pathname)?.[1],
    player: (id) => 'https://www.tiktok.com/player/v1/' + id + '?description=1' },
  { name: 'YouTube', hosts: ['youtube.com', 'youtu.be'], cover: true,
    id(u) {
      const id = u.hostname.endsWith('youtu.be') ? u.pathname.split('/')[1] : u.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[1]
      return /^[\w-]{11}$/.test(id || '') ? id : undefined
    },
    player: (id) => 'https://www.youtube-nocookie.com/embed/' + id },
  { name: '哔哩哔哩', hosts: ['bilibili.com', 'b23.tv'], id: (u) => /\/video\/(BV[0-9A-Za-z]{10})\b/.exec(u.pathname)?.[1],
    player: (id) => 'https://player.bilibili.com/player.html?bvid=' + id + '&autoplay=0&poster=1&danmaku=0' },
  { name: '小红书', hosts: ['xiaohongshu.com', 'xhslink.com'] }, { name: '快手', hosts: ['kuaishou.com'] },
  { name: '视频号', hosts: ['weixin.qq.com'] }, { name: '即梦', hosts: ['jimeng.jianying.com'] },
]
const address = /https?:\/\/[^\s，。！？、<>《》「」“”【】]+/gi, brief = /^(?:v\.douyin\.com|v[mt]\.tiktok\.com|b23\.tv)$/ // what the apps copy
// Reads a pasted link. Nothing is asked for.
export function readShare(text) {
  const found = text.match(address)
  if (!found) return null
  let url
  try { url = new URL(found[0].replace(/^http:/i, 'https:')) } catch { throw Error('链接格式无效。') }
  if (url.username || url.password || url.port) throw Error('链接格式无效。')
  const site = platforms.find(({ hosts }) => hosts.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))), id = site?.id?.(url)
  return {
    name: site?.name || url.hostname, url: url.href, id, short: brief.test(url.hostname), cover: !!id && !!site.cover,
    player: id && site.player(id), frame: site?.frame || (/^\/shorts\//.test(url.pathname) ? 'tall' : ''),
  }
}
const advice = ({ name, id, cover, short }) => cover ? '封面之外，再加 1 到 3 张说话时的截图会更准。'
  : id ? '请暂停在看得清人物和手势的画面，截 2 到 4 张图添加到这里。'
    : short ? '网页读不了短链接。请在' + name + '里暂停视频，截 2 到 4 张图添加到这里。也可以在电脑浏览器里打开视频，复制地址栏里的链接。'
      : '网页看不到它的画面。请截 2 到 4 张图，或者添加你已保存的视频。'

// The words of the share text are a first guess where nobody looks at pictures.
const clues = {
  outfit: /(?:白色?|黑色?|红色?|蓝色?|浅色|深色|米色|卡其色|休闲|商务|宽松|格纹|条纹|牛仔|棉质)*(?:衬衫|西装|连衣裙|长裙|短袖|卫衣|外套|风衣|毛衣|夹克|套装|T恤|汉服)/gi,
  motion: /(?:轻轻|轻微|慢慢|自然|微微)?(?:转身|挥手|走动|抬手|点头|转头|比心|侧身|招手|走路|看向镜头|直视镜头)/g,
  expression: /微笑|笑容|大笑|温柔|严肃|开心|惊讶|自信|亲切|自然放松|眨眼/g,
}
export function guess(text) {
  const words = text.replace(address, ' '), out = {}
  for (const key in clues) {
    const found = words.match(clues[key])
    if (found) out[key] = [...new Set(found)].join('、')
  }
  return out
}

// What is learned: its name on the sheet, and in the answer (said) with the words that can be
// chosen there. AI 口播 uses the first seven, a draft all texts.
const form = {
  outfit: { name: '服装', said: 'look', most: 120, like: '如米色圆领针织衫，长袖' },
  scene: { name: '场景', said: 'place', most: 120, like: '如白墙客厅，右边有绿植' },
  light: { name: '光线', most: 160, like: '如窗边自然光，柔和' },
  pose: { name: '姿势', list: [['stand', '站着'], ['sit', '坐着']] },
  mood: { name: '神态', list: moods },
  hands: { name: '手势', list: [['normal', '跟着台词', '举着'], ['few', '少一些', '放着']] },
  shape: { name: '画幅', list: [['portrait', '竖屏', '竖'], ['landscape', '横屏', '横']] },
  motion: { name: '动作', most: 160, like: '如站着，双手在身前打开' },
  expression: { name: '表情', most: 160, like: '如微笑，看着镜头' },
  camera: { name: '镜头', most: 160, like: '如半身中景，平视' },
  tone: { name: '语气', most: 160, like: '如亲切，不快不慢' },
  props: { name: '道具', most: 160, like: '如手里拿着样品' },
}
const forTalk = Object.keys(form).slice(0, 7), forNotes = Object.keys(form).filter((key) => form[key].most)

// Part by part, a text loses what belongs to the other person or to the platform, whatever the
// model was told, and what it only supposes or misses. A painter would paint that too. What is
// worn on the head stays with the visitor's own person, whose head does not change, and the light
// has a field of its own. Models count badly, so numbers go as well.
const theirs = /[@#＠＃]|https?:|www\.|字幕|字样|文字|汉字|字母|台词|标语|标题|商标|品牌|标志|标识|徽标|logo|水印|账号|昵称|二维码|点赞|头像|图标|按钮|界面|五官|脸型|脸庞|长相|相貌|发型|头发|[长短卷直]发(?!光)|刘海|马尾|胡[子须渣]|肤色|皮肤|皱纹|年龄|年轻|中年|老年|\d ?岁|身材|体型|声音|嗓音/i
const unsure = /或|可能|似乎|疑似|大概|不详|闭眼|眨眼|^(?:无|没有|未见|看不|不可见)(?![袖领框肩边])/
const elsewhere = { outfit: /眼镜|墨镜|口罩|面具|头[饰巾]|发[饰夹箍带]|耳[环钉坠饰机]|(?:^|[^连带])帽(?:[^衫衣]|$)|桌面|墙面|背景/, scene: /光线|氛围|色调(?:[偏为，。；,;]|$)/ }
const numbers = /(?:[两三四五六七八九十]|\d+)[颗粒个扇盏张把幅盆只条]/g, ends = /[，。；,;\s]+$/
function tidy(key, text) {
  let out = ''
  for (const part of text.replace(/\s+/g, ' ').replace(numbers, '').match(/[^，。；,;]+[，。；,;]*/g) || []) {
    const bare = part.replace(ends, ''), said = out.split(/[，。；,;]/).includes(bare)
    // The model calls the opening of a polo shirt or a bare shoulder a round neck on top.
    const twice = /^圆领口?$/.test(bare) && /翻领|立领|polo|露肩|一字领/i.test(out.split(/[。；;]|[内外]搭|搭配/).pop())
    if (said || twice || theirs.test(part) || unsure.test(part.trim()) || elsewhere[key]?.test(part)) continue
    if ((out + part).replace(ends, '').length > form[key].most) break
    out += part
  }
  return out.replace(ends, '').trim()
}
// The model tells where the hands are more truly than it chooses a word for them.
const busy = /[拿挥捧]|举(?!止)|抬(?!头)|[端握]着|指[着向点]|比划|手势|打开|摊开/, rest = /放(?!松)|垂(?!直)|[搭叠]|交握|手在[^，。；]{1,4}(?:前|侧|上|位置)(?:[，。；]|$)/
// Nothing in an answer is taken on trust. shape is what the pictures themselves tell.
export function checked(answer, shape, severe) {
  const out = {}
  for (const [key, { said = key, list }] of Object.entries(form)) {
    const value = typeof answer?.[said] === 'string' ? answer[said].trim() : ''
    const kept = list ? list.find(([, name, word = name]) => word === value)?.[0] : tidy(key, value)
    if (kept && !severe(kept)) out[key] = kept
  }
  if (!Object.keys(out).some((key) => key !== 'shape')) throw Error('画面里没有看清人物和场景，请换一张截图。')
  if (shape) out.shape = shape
  const hands = busy.test(out.motion) ? 'normal' : rest.test(out.motion) ? 'few' : out.hands
  if (hands) out.hands = hands
  // What stands in the room or is worn is no prop, whatever colour it is given.
  const known = (out.scene || '') + (out.outfit || ''), props = (out.props || '').split('，').filter((x) => !known.includes(x.slice(-2))).join('，')
  if (props) out.props = props
  else delete out.props
  // A draft has no field of its own for these two.
  const called = (key) => form[key].list.find(([id]) => id === out[key])[1]
  if (out.pose && !/[坐站]/.test(out.motion)) out.motion = tidy('motion', called('pose') + '，' + (out.motion || ''))
  if (out.camera && out.shape) out.camera = tidy('camera', out.camera + '，' + called('shape'))
  return out
}

// ---- pictures
const limit = 4 // Agnes takes no more, and more tell nothing new
// Drawn anew, a photo also loses the place and the device that its file names.
async function still(source, width, height, shape) {
  const scale = Math.min(1, 1280 / Math.max(width, height)), canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  pen.drawImage(source, 0, 0, canvas.width, canvas.height)
  shape ??= width > height ? '' : framed(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', .85))
  if (!blob) throw Error()
  return { blob, shape }
}
// An app shows a wide video across the whole phone. Two edges then run from side to side, as far
// apart as a wide picture is high, or it lies between two dark areas. The model takes such a film
// for an upright one. In all other pictures it tells the shape well.
export function framed(pixels, width, height) {
  const columns = Array.from({ length: 48 }, (_, i) => Math.floor((i + .5) * width / 48) * 4), edges = [], fits = (rows) => rows > width * .4 && rows < width * .85
  const apart = (a, b) => Math.abs(pixels[a] - pixels[b]) + Math.abs(pixels[a + 1] - pixels[b + 1]) + Math.abs(pixels[a + 2] - pixels[b + 2])
  let run = 0, best = 0
  for (let y = 0; y < height - 3; y++) {
    const row = y * width * 4, next = row + 3 * width * 4
    if (columns.filter((x) => apart(row + x, next + x) > 36).length > 38) edges.push(y)
    run = columns.filter((x) => Math.max(pixels[row + x], pixels[row + x + 1], pixels[row + x + 2]) < 48 && apart(row + x, row) < 20).length > 33 ? 0 : run + 1
    best = Math.max(best, run)
  }
  return fits(best) || edges.some((a) => edges.some((b) => fits(b - a))) ? 'landscape' : ''
}
async function fromPicture(file) {
  try {
    const bitmap = await createImageBitmap(file)
    try { return [await still(bitmap, bitmap.width, bitmap.height)] } finally { bitmap.close() }
  } catch { throw Error(unreadable('image', file.name)) }
}
// The file stays in this browser. Only pictures from its first minute are used.
async function fromFilm(file, count) {
  const list = []
  try {
    const { stills, filmFacts } = await import('/artip/render.js'), { seconds, width, height } = await filmFacts(file), part = Math.min(1, 60 / seconds)
    for await (const { canvas } of stills(file, Array.from({ length: count }, (_, i) => (i + .5) / count * part)))
      list.push(await still(canvas, canvas.width, canvas.height, width > height ? 'landscape' : 'portrait'))
  } catch { /* said below */ }
  if (!list.length) throw Error('这段视频读不出画面，请改用截图。')
  return list
}
// Title, author and cover by the interface that YouTube offers for this. Asked with the address
// of a Short it gives the true shape of every video. The cover of an upright one holds the
// picture only in its middle.
async function fromCover(id, signal) {
  const get = (url) => fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal }).catch(() => {
    signal.throwIfAborted()
    throw Error('连不上 YouTube，请改用截图。')
  })
  const res = await get('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/shorts/' + id))
  if (!res.ok) throw Error(res.status === 404 ? '没有找到这条视频，请检查链接。' : [401, 403].includes(res.status) ? '作者不允许在别处显示这条视频，请改用截图。' : 'YouTube 没有给出封面，请改用截图。')
  const about = await res.json(), tall = about.width < about.height
  for (const url of ['https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg', about.thumbnail_url]) {
    const cover = String(url).startsWith('https://i.ytimg.com/') && await get(url)
    if (!cover.ok) continue
    const whole = await createImageBitmap(await cover.blob()).catch(() => null)
    if (!whole) continue
    const wide = tall ? Math.round(whole.height * 9 / 16) : whole.width
    const cut = tall && whole.width > wide ? await createImageBitmap(whole, (whole.width - wide) >> 1, 0, wide, whole.height) : whole
    return { ...await still(cut, cut.width, cut.height, tall ? 'portrait' : 'landscape'), cover: id, title: String(about.title || ''), author: String(about.author_name || '') }
  }
  throw Error('YouTube 没有给出封面，请改用截图。')
}

// ---- who looks at them
// Without the second half a model that is told the form in words, as Agnes is, may just repeat it.
const please = '请按 JSON 输出这条视频的风格，直接给出填好的对象，不要重复格式。'
async function byMac(pictures, signal) {
  const list = (await Promise.all(pictures.map(dataURL))).map((url) => url.slice(url.indexOf(',') + 1))
  let res, reply
  try {
    res = await fetch('/artip/api/style', {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json', 'X-ArtIP-Consent': 'style-look-v1' }, body: JSON.stringify({ pictures: list }),
    })
    reply = await res.json()
  } catch {
    signal.throwIfAborted()
    throw Error('本机工作室没有完整回应，请稍后再试。')
  }
  if (!res.ok) throw Error(reply?.error || '本机工作室返回了无效结果。')
  return reply
}
async function byService(conn, pictures, signal) {
  const system = await fetch('/artip/style.txt').then((res) => res.ok ? res.text() : Promise.reject(Error('页面文件没有载入，请刷新后再试。')))
  const keys = ['shape', 'pose', 'motion', 'hands', 'mood', 'look', 'place', 'expression', 'camera', 'light', 'tone', 'props'], properties = {}
  for (const key of keys) {
    const words = form[key]?.list?.map(([, name, word = name]) => word)
    properties[key] = { type: 'string', ...(words ? { enum: key === 'shape' ? words : [...words, ''] } : {}) }
  }
  return ask(conn, { system, user: please, pictures, signal, schema: { type: 'object', properties, required: keys, additionalProperties: false } })
}

// ---- the sheet
// It stays as it was left until the page is loaded again, so that somebody can go to AI 口播,
// look at the result and come back for another choice.
const last = { text: '', pictures: [], values: {}, on: new Set(), guess: {} }

// The small pictures that will be sent, each with an ×. gone is told when a cover goes.
function shotPart(kit, signal, tell) {
  const { el, button } = kit, node = el('div', 'shots'), part = { node, draw, add, gone() {}, ready: Promise.resolve() }
  let urls = []
  function draw() {
    for (const url of urls) URL.revokeObjectURL(url)
    urls = signal.aborted ? [] : last.pictures.map((x) => URL.createObjectURL(x.blob))
    node.replaceChildren(...urls.map((url, i) => {
      const x = last.pictures[i], away = button(kit.icon('close'), () => {
        last.pictures = last.pictures.filter((y) => y !== x)
        draw()
        tell('')
        if (x.cover) part.gone()
      }, 'away')
      away.setAttribute('aria-label', '去掉第 ' + (i + 1) + ' 张')
      return el('div', '', Object.assign(el('img'), { src: url, alt: '第 ' + (i + 1) + ' 张图片' }), away)
    }))
    node.hidden = !urls.length
  }
  // Files come one after the other, so that there are never more than four pictures.
  function add(files) {
    return part.ready = part.ready.then(async () => {
      let words = ''
      kit.body.querySelector('.error')?.remove()
      try {
        for (const file of files) {
          const room = limit - last.pictures.length, film = file.type.startsWith('video/')
          if (room < 1) {
            words = '最多 4 张图片，多的没有加入。'
            break
          }
          if (film) tell('正在从视频里取画面…')
          const found = await (film ? fromFilm(file, room) : fromPicture(file))
          if (signal.aborted) return
          last.pictures.push(...found)
          draw()
        }
      } catch (err) {
        if (!signal.aborted) kit.error(err)
      } finally { tell(words) }
    })
  }
  signal.addEventListener('abort', draw)
  return part
}
// Files that are pasted or dropped anywhere while the sheet is open. Pasted text goes where it belongs.
function takeFiles(add, signal) {
  document.addEventListener('paste', (e) => {
    // A file that was copied in the Finder brings its name as text. Cells of a table bring a picture of themselves.
    const files = [...e.clipboardData?.files || []], words = e.clipboardData?.getData('text/plain')
    if (!files.length || words && !files.some((file) => words.includes(file.name))) return
    e.preventDefault()
    add(files)
  }, { signal })
  for (const type of ['dragover', 'drop']) document.addEventListener(type, (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    if (type === 'drop') add([...e.dataTransfer.files])
  }, { signal })
}

// What the link can give, and what the visitor has to add. Nothing is asked for before a tap.
function linkPart(kit, signal, shots) {
  const { el, button } = kit, node = el('div')
  let link, shown
  const outside = (name, href) => Object.assign(el('a', 'accent', name), { href, target: '_blank', rel: 'noopener noreferrer' })
  const covered = ({ title, author }) => el('div', '', el('p', 'meta', '封面：' + title + ' · ' + author),
    el('div', 'line', outside('来自 YouTube', link.url), outside('YouTube 服务条款', 'https://www.youtube.com/t/terms')))
  const cover = button('取封面', async () => {
    if (last.pictures.length >= limit) throw Error('最多 4 张图片，请先去掉一张。')
    const { id } = link, found = await fromCover(id, signal).catch((err) => { if (!signal.aborted) throw err })
    if (!found || signal.aborted || link?.id !== id) return
    last.pictures.unshift(found)
    shots.draw()
    cover.replaceWith(covered(found))
  })
  const player = button('显示播放器', () => player.replaceWith(Object.assign(el('iframe', 'player ' + link.frame), {
    title: link.name + ' 播放器', allow: 'fullscreen; encrypted-media; picture-in-picture', src: link.player,
    referrerPolicy: 'strict-origin-when-cross-origin', // without it YouTube and TikTok do not play
  })))
  function draw(anew) {
    let wrong = ''
    try { link = readShare(last.text) } catch (err) { link = null; wrong = err.message }
    if (shown === (wrong || link?.url) && !anew) return // a player goes on while the text is edited
    shown = wrong || link?.url
    const old = last.pictures.find((x) => x.cover)
    if (old && old.cover !== link?.id) {
      last.pictures = last.pictures.filter((x) => x !== old)
      shots.draw()
    }
    if (!link) return node.replaceChildren(...(wrong ? [el('p', 'riskNote', wrong)] : []))
    node.replaceChildren(el('p', 'meta', link.name + '：' + advice(link)),
      ...(link.cover ? [old?.cover === link.id ? covered(old) : cover] : []), ...(link.player ? [player] : []))
  }
  shots.gone = () => draw(true)
  return { node, draw }
}

// The result as short fields with a tick each, and the two ways on.
function resultPart(kit) {
  const { el, button } = kit, node = el('div', 'styles learned')
  node.hidden = true
  function row(key) {
    const { name, list, most, like } = form[key], tick = Object.assign(el('input'), { type: 'checkbox', checked: last.on.has(key) })
    const field = list ? el('select') : Object.assign(el('textarea'), { maxLength: most, placeholder: like })
    if (list) for (const [id, label] of [['', '不指定'], ...list]) field.add(new Option(label, id))
    field.value = last.values[key] || ''
    field.setAttribute('aria-label', name)
    const choose = (on) => { last.on[on ? 'add' : 'delete'](key) }
    const fit = () => { if (!list) field.rows = Math.ceil(field.value.length / 16) || 1 } // for browsers that do not fit it by themselves
    field[list ? 'onchange' : 'oninput'] = () => {
      last.values[key] = field.value.trim()
      tick.checked = !!last.values[key]
      choose(tick.checked)
      fit()
    }
    tick.onchange = () => choose(tick.checked)
    fit()
    return el('label', '', tick, name, field)
  }
  const taken = (keys) => {
    const found = Object.fromEntries(keys.filter((key) => last.on.has(key) && last.values[key]).map((key) => [key, last.values[key]]))
    if (!Object.keys(found).length) throw Error('请先勾选要用的内容。')
    return found
  }
  const toTalk = button('用到 AI 口播', async () => {
    const { outfit, scene, light, pose, mood, hands, shape } = taken(forTalk)
    const place = [scene, light].filter(Boolean).join('，') // the light belongs to the room
    suggest({
      ...(outfit ? { wear: 'own', look: outfit } : {}), ...(scene ? { room: 'words', place: place.length > 120 ? scene : place } : {}),
      ...(pose ? { pose } : {}), ...(mood ? { mood } : {}), ...(hands ? { hands: hands === 'few' ? 'few' : '' } : {}), ...(shape ? { shape } : {}),
    })
    await kit.start('talk')
  }, 'primary')
  const toNotes = button('用到拍摄提示', () => {
    Object.assign(kit.draft(), taken(forNotes))
    kit.close()
    kit.go('create')
    kit.setStage(2)
    const notes = document.getElementById('notes')
    notes.open = true
    notes.scrollIntoView({ block: 'start', behavior: 'smooth' })
    kit.toast('已写进“拍摄提示”，给拍摄时看。成片里的画面不会因此改变。')
  })
  function draw() {
    const pair = (a, b) => el('div', 'split', row(a), row(b))
    node.replaceChildren(...['outfit', 'scene', 'light'].map(row), pair('pose', 'mood'), pair('hands', 'shape'),
      el('p', 'meta', '下面几项只写进拍摄提示，AI 口播用不到。'), ...Object.keys(form).slice(7).map(row), toTalk, toNotes)
    node.hidden = false
  }
  const learn = (values) => {
    last.values = values
    last.on = new Set(Object.keys(values))
    draw()
  }
  return { node, draw, learn }
}

export function open(kit, from) {
  const { el, button } = kit, control = new AbortController(), { signal } = control, who = kit.looker(), status = el('p', 'tip')
  const text = Object.assign(el('textarea'), { rows: 3, maxLength: 4096, value: last.text, placeholder: '粘贴抖音、小红书、TikTok 等平台的分享文案或链接' })
  const file = Object.assign(el('input'), { type: 'file', accept: 'image/*,video/*', multiple: true })
  const tell = (words) => { status.hidden = !(status.textContent = words) }
  const shots = shotPart(kit, signal, tell), link = linkPart(kit, signal, shots), result = resultPart(kit)
  const add = (files) => look.disabled ? null : shots.add(files) // none while the others are looked at
  status.setAttribute('role', 'status')
  file.onchange = () => {
    const files = [...file.files]
    file.value = ''
    return add(files)
  }
  takeFiles(add, signal)
  text.oninput = () => {
    last.text = text.value
    link.draw()
    if (who) return
    // What was written by hand stays.
    const before = last.guess, mine = Object.entries(last.values).filter(([key, value]) => value !== before[key])
    last.guess = guess(last.text)
    result.learn({ ...last.guess, ...Object.fromEntries(mine) })
  }
  const look = button(who ? '分析风格' : '连接 AI 服务', async () => {
    if (!who) return kit.connectService('look', () => open(kit, from))
    await shots.ready
    if (!last.pictures.length) throw Error('请先添加截图或视频。')
    kit.body.querySelector('.error')?.remove()
    const fields = [text, file, ...shots.node.querySelectorAll('button')], pictures = last.pictures.map((x) => x.blob)
    for (const field of fields) field.disabled = true
    tell('正在看图片，通常十几秒…')
    try {
      const answer = await (who === 'mac' ? kit.withStudio(() => byMac(pictures, signal)) : byService(kit.own, pictures, signal))
      if (signal.aborted) return
      result.learn(checked(answer, last.pictures.find((x) => x.shape)?.shape, kit.severe))
      result.node.scrollIntoView?.({ block: 'start' })
    } catch (err) {
      if (signal.aborted) return
      if (result.node.hidden) result.learn(guess(last.text)) // to be filled in by hand
      throw err
    } finally {
      for (const field of fields) field.disabled = false
      tell('')
    }
  }, 'primary')
  const whom = who === 'mac' ? '图片只交给你自己的 Mac 看，不保存。' : !who ? '连接后可以自动看图。不连接也可以自己填写下面的内容。'
    : kit.own.service === 'agnes' ? '图片会发给 Agnes AI，可能用于改进它的产品和模型。ArtIP 不保存。' : '图片会发给阿里云百炼，ArtIP 不保存。'
  kit.show('参考视频风格', el('label', '', '分享文案或链接', text),
    el('p', 'meta', '只学服装、姿态、手势、表情、场景、光线和构图。不下载视频，也不用对方的脸、声音、台词和商标。'), link.node,
    el('label', 'small dark', '添加截图或视频', file), shots.node, status, look, el('p', 'meta', whom), result.node,
    ...(from === 'talk' ? [button('返回 AI 口播', () => kit.start('talk'))] : []))
  tell('')
  link.draw()
  shots.draw()
  if (!who || Object.keys(last.values).length) result.draw()
  kit.cleanup = () => control.abort()
}

// AI 口播: a person from one of the role's own videos says a new text, in another room, other
// clothes and with gestures. The owner's Mac does it, or the service that a visitor has
// connected. Both take the same steps, and each step can be heard or seen before the next:
// the voice, the first picture, the film. A long text becomes several clips in one film.
import { cloneVoice, voiceThere, dropVoice, speak, draw, model, prices, speechPrice, clipSeconds, yuan, services, readyVoices } from './services.js'
import { fitted } from './own.js'
import { begin, send, watch, find, stock, stay } from './orders.js'

// What can be chosen. The service reads the Chinese words, the model on the Mac follows English.
export const rooms = [
  ['studio', '创作工作室', '现代中式的创作工作室，左边是细木格栅，右边木架上有一盆小松树，背景虚化'],
  ['tea', '茶室', '安静的中式茶室，左边是木窗棂，右边架子上有青瓷罐和白梅，背景虚化'],
  ['garden', '庭院月窗', '明亮的白墙房间，右边有一扇大圆月窗，窗外是中式庭院和亭子，背景虚化'],
  ['ink', '水墨屏风', '雅致的中式房间，身后是淡墨山水屏风，右边亮着一盏灯，背景虚化'],
  ['plain', '素雅白墙', '素净明亮的房间，暖白色的墙，左边是白色窗帘，右边木架上有白瓷瓶，背景虚化'],
]
export const clothes = [
  ['', '和视频里一样'],
  ['suit', '深蓝西装', '合身的深蓝色西装外套，里面是白衬衫，领口敞开一颗扣子', 'The host wears a navy blue suit jacket over a white long-sleeved collared shirt. The host also wears navy blue trousers.'],
  ['grey', '浅灰西装', '浅灰色西装外套，里面是白色圆领T恤', 'The host wears a light grey suit jacket over a white crew-neck T-shirt. The jacket has long sleeves and a single-breasted fastening.'],
  ['shirt', '白衬衫', '挺括的白色棉衬衫，长袖，尖领', 'The host wears a white cotton shirt with a crisp collar and long sleeves. The host also wears tailored black trousers.'],
  ['linen', '新中式上衣', '米色亚麻的新中式上衣，小立领，布盘扣，长袖', 'The host wears a beige linen new Chinese style top with a mandarin collar and frog button fastenings and long sleeves.'],
  ['knit', '针织衫', '奶油色细针织衫，圆领，长袖', 'The host wears a cream-colored, fine-knit crewneck sweater with long sleeves. The host also wears tailored black trousers.'],
  ['denim', '牛仔衬衫', '蓝色牛仔衬衫，袖子卷到手肘，卡其色长裤', 'The host wears a blue denim shirt with rolled-up sleeves and a button-down collar. The host wears khaki cotton trousers.'],
  ['camel', '驼色大衣', '驼色羊毛大衣，里面是酒红色高领毛衣', 'The host wears a camel-colored wool coat over a burgundy turtleneck sweater. The host also wears black tailored trousers.'],
  ['work', '工作服', '干净的深蓝色工作服，翻领，两个胸袋，长袖', 'The host wears a dark blue, well-tailored, long-sleeved work shirt with a neat collar and button fastening. The host also wears dark blue, straight-cut trousers.'],
  ['own', '自己写'],
]
const hairs = [['', '和视频里一样'], ['short', '利落短发', '利落的短发'], ['long', '披肩长发', '自然垂到肩膀的长发'], ['tied', '扎起来', '头发在脑后整齐地扎起来'], ['curly', '微卷', '蓬松自然的微卷发']]
export const moods = [['warm', '亲切'], ['calm', '沉稳'], ['lively', '热情'], ['serious', '严肃']]
const faces = {
  warm: '神态亲切，眼睛带笑，问候、停顿和结尾有自然的微笑', calm: '神态沉稳专业，眼神坚定，只带一点微笑',
  lively: '神态热情有活力，像在直播间介绍商品，笑容明亮，语气有感染力', serious: '神态认真严肃，不笑，眉头放松',
}
// A text of mourning or apology is serious, whatever was chosen. talk_host.go has the same words.
const grave = /哀悼|悼念|沉痛|默哀|节哀|缅怀|[去逝离]世(?:[^界]|$)|遇难|不幸|[道致]歉|抱歉|对不起|(?:^|[^不没有留])遗憾/
export const voiceMoods = { warm: '亲切自然，像和朋友聊天', calm: '沉稳清晰，语速适中', lively: '热情有活力，像带货主播', serious: '认真庄重，语速稍慢' }

// The first line whose words are heard gives the gesture. talk_host.go has the same list in English.
const gestures = [
  [/谢谢|感谢|感恩|再见|拜拜|恭喜|祝|对不起|抱歉|[道致]歉|哀悼|悼念|默哀|节哀|缅怀/, '双手轻轻合在身前，微微点头'],
  [/大家好|你们?好|您好|哈喽|嗨|欢迎|[早午晚]上?好|朋友们|家人们|各位/, '双手从腰间向两侧打开，掌心向上，微笑点头打招呼'],
  [/不用|不要|不需要|不必|无需|不再|别再|告别|没有|拒绝/, '双手掌心向下，从身前平稳地向两边拨开一次'],
  [/一句话|文字|写[一下出成好上]/, '一只手抬到胸前，拇指和食指捏在一起，在空中写一笔'],
  [/一起|同时|一体|结合|合成|搭配|共同/, '双手抬到身前，掌心相对，慢慢合到一起'],
  [/链接|下方|点击|左下角|右下角|关注|点个?赞|下单|购买|橱窗|评论区|扫码/, '一只手掌心向上，指向画面下方'],
  [/交给|送给|给[你您大]|带给|推荐|试试|试一试|请[你您大看来试选到先]|看看|挑选|选择/, '一只手掌心向上，在胸前向镜头递出'],
  [/就有|就能|就好|就行|就可以|完成|搞定|实现|成功|有了|做好|出来/, '双手向上向外托出，动作干脆，笑容更明亮'],
  [/\d+秒|[一二三四五六七八九十几]秒|分钟|很快|更快|快速|马上|立刻|很少|更少|省[钱时心力事下]|只要|不到|便宜|轻松|简单/, '一只手抬到胸前，拇指和食指比出很小的一点'],
  [/很多|大量|全部|所有|更多|超大|整个|每一|全国|世界/, '双手掌心相对，向两边拉开'],
  [/保证|一定|真的|放心|必须|重要|安全|品质|质量|专业|坚持|相信/, '一只手抬到胸前，掌心打开，沉稳地向下一顿'],
]
const beats = ['一只手掌心向上，随着语气轻轻点一下', '双手微微打开，再放回身前']
export function gesturesFor(parts, few, plain) {
  let before = -1, beat = 0
  return parts.map(({ text, start }, i) => {
    let kind = gestures.findIndex(([words]) => words.test(text))
    if (kind === before) kind = -1 // the same movement twice in a row looks like a machine
    if (few && kind < 0 || few && i % 2) return ''
    before = kind
    const words = kind < 0 ? beats[beat++ % 2] : gestures[kind][1]
    return start.toFixed(1) + ' 秒起，' + (plain ? words.replace(/微笑|，笑容更明亮/, '') : words)
  }).filter(Boolean)
}

const letters = (text) => text.replace(/[\s，。？！、…；：,.!?;:“”"'（）()]/gu, '').length
// The voice gets the words as they should sound.
const asSpoken = (text, says = []) => says.reduce((t, [a, b]) => t.replaceAll(a, b), text)
const reading = (text, wish) => JSON.stringify([asSpoken(text, wish.says), wish.mood, wish.rate, wish.voice])
// A mark between digits, as in 9:30 or 1,999, belongs to the number, and a closing quotation mark to
// what it closes. The Mac does not cut at 、, see talkUnits() in talk_command.go.
const cuts = /(?:\d[,:：](?=\d)|[^，。！？；：、,!?;:\n])+[，。！？；：、,!?;:\n]*[”’」』）]*/gu, cutsOnMac = /(?:\d[,:：](?=\d)|[^，。！？；：,!?;:\n])+[，。！？；：,!?;:\n]*[”’」』）]*/gu
const shownParts = (text, at = cuts) => (text.match(at) || [text]).map((x) => x.replace(/[，。；：、,;:\s]+$/u, '').trim()).filter((x) => letters(x))
// Cuts a text into pieces that one clip can hold. Whole seconds are paid, each joint can be seen, and
// inside of a sentence it can be heard, unless there is no other way (tight). So the cheapest way is
// taken, with pieces about equally long. None may have fewer letters than least. What is known has been
// spoken or paid already and stays one piece.
export function pieces(text, most, { least = 0, clip = (n) => n / 4.3, tight = false, known = [] } = {}) {
  const units = [], best = [{ cost: 0 }], out = []
  for (const sentence of text.replace(/\s*\n\s*/g, '\n').match(/[^。！？!?；;\n]+[。！？!?；;\n]*[”’」』）]*/gu) || []) {
    const parts = sentence.match(/(?:\d[,:：](?=\d)|[^，,、：:])+[，,、：:。！？!?；;\n]*[”’」』）]*/gu) || []
    units.push(...parts.map((part, i) => ({ part, n: letters(part), inside: i < parts.length - 1 })))
  }
  const joined = (from, to) => units.slice(from, to).map((x) => x.part).join('').trim()
  for (let to = 1; to <= units.length; to++) {
    best[to] = { cost: Infinity }
    for (let from = to - 1, n = 0; from >= 0 && (n += units[from].n) <= most; from--) {
      const cost = best[from].cost + (known.includes(joined(from, to)) ? 0 : clip(n) + 1 + .9 * (n / most) ** 2 + (n < least ? 1000 : 0) + (!tight && units[from - 1]?.inside ? 3 : 0))
      if (cost < best[to].cost) best[to] = { cost, from }
    }
    if (best[to].cost === Infinity) throw Error('这句话太长，中间要有逗号或句号：' + units[to - 1].part.trim().slice(0, 18) + '…')
  }
  for (let to = units.length; to > 0; to = best[to].from) out.unshift(joined(best[to].from, to))
  return out.filter((x) => letters(x))
}
// Several texts, an empty line between them, become several clips.
export const texts = (all) => all.split(/\n\s*\n/).map((x) => x.trim()).filter((x) => letters(x))
// The parts of a piece that are shown and pointed at one after the other, and when they are heard.
export function timedParts(text, words, seconds, lead) {
  const parts = shownParts(text)
  if (words.length && words.at(-1).end < seconds * .6) words = [] // they are not those of the whole text
  const heard = words.map((w) => ({ n: letters(w.text), start: w.start })).filter((w) => w.n), all = heard.reduce((n, w) => n + w.n, 0), whole = parts.reduce((n, x) => n + letters(x), 0)
  let before = 0
  return parts.map((part) => {
    const share = before / Math.max(1, whole)
    before += letters(part)
    let start = share * seconds
    if (all) { // the word in which this part begins, also when numbers were spelt out
      let n = 0
      for (const w of heard) {
        if (n >= share * all - .5) { start = w.start; break }
        n += w.n
      }
    }
    return { text: part.slice(0, 60), start: +(start + lead).toFixed(2) }
  })
}

// ---- the owner's Mac
async function request(step, data, signal, type = 'json') {
  const film = data instanceof Blob
  let reply
  try {
    const res = await fetch('/artip/api/talk/' + step, {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': film ? 'video/mp4' : 'application/json', 'X-ArtIP-Consent': 'own-likeness-v1' },
      body: film ? data : JSON.stringify(data),
    })
    reply = await (res.ok ? res[type]() : res.json())
    if (res.ok) return reply
    if (res.status === 410) work = null // the studio has cleared its folder
    if (res.status === 409 && step === 'film') delete work?.picture // it was made by an older studio
  } catch {
    signal?.throwIfAborted()
    throw Error('本机工作室没有完整回应，请稍后再试。')
  }
  throw Error(reply?.error || '本机工作室返回了无效结果。')
}
const mac = (kit) => {
  const can = kit.studio.talk, far = globalThis.artipRemote === true
  return {
    id: 'mac', most: () => 44, least: () => 0, pieces: can.parts || 1, total: can.parts || 1, can: { own: can.own, words: can.words, moods: !!can.moods, shapes: can.shapes?.length > 1, few: !!can.parts },
    limit: () => far && 95e6, // the way through the internet takes no more
    price: (seconds) => kit.minutes(Math.round(kit.studio.localVideo.seconds[10] * 1.7 * Math.max(1, seconds / 10))),
    busy: '期间电脑会比较忙。',
    clip: (seconds) => Math.max(4, Math.ceil((seconds || 0) + .75)), // filmLength() in studio_talk.go
    async take(film, signal, tell) {
      tell(far ? '正在把视频传到工作室并提取形象，网络慢时要几分钟…' : '正在从视频里提取形象，约半分钟…')
      return { id: (await request('video', film.blob, signal)).talk_id }
    },
    async say(work, list, wish, again, signal, tell) {
      const out = []
      for (const [part, text] of list.entries()) {
        tell('正在用视频里的声音读新台词' + (list.length > 1 ? '，第 ' + (part + 1) + ' 段，共 ' + list.length + ' 段' : '') + '，约 40 秒…')
        const more = list.length > 1 ? { part } : {}
        const { heard, parts, seconds } = await request('voice', { talk_id: work.id, text: asSpoken(text, wish.says), ...more, ...(again ? { again: true } : {}) }, signal), right = shownParts(text, cutsOnMac)
        out.push({ text, heard, parts: wish.says?.length && right.length === parts.length ? parts.map((x, i) => ({ ...x, text: right[i] })) : parts, seconds, sound: await request('file', { talk_id: work.id, name: 'voice', ...more }, signal, 'blob') })
      }
      return out
    },
    async paint(work, wish, signal, tell) {
      const talk_id = work.id
      if (wish.room === 'own') await request('room', { talk_id, picture: await base64(wish.place) }, signal)
      tell('正在换场景，画出' + (wish.pose === 'stand' ? '站直' : '坐直') + '的身体和双手，约半分钟到一分钟…')
      const look = clothes.find(([id]) => id === wish.wear)?.[3] || (wish.wear === 'own' ? wish.look : '')
      const { plain } = await request('scene', { talk_id, room: wish.room, pose: wish.pose, laptop: wish.desk, size: wish.size, ...(wish.room === 'words' ? { place: wish.place } : {}), ...(look ? { look } : {}),
        ...(this.can.moods ? { mood: wish.mood } : {}), ...(this.can.shapes ? { shape: wish.shape } : {}) }, signal)
      return { picture: await request('file', { talk_id, name: 'picture' }, signal, 'blob'), note: plain === true ? '这次没有看清衣服的样式，只按颜色画了素色上衣。在 Mac 上打开 LM Studio，再点“换一张画面”，就会照着视频里的衣服画。' : '' }
    },
    async order(work, wish, part, signal) {
      const x = await request('film', { talk_id: work.id, ...(work.said.length > 1 ? { part } : {}), ...(this.can.moods ? { mood: wish.mood } : {}), ...(this.can.few && wish.hands === 'few' ? { hands: 'few' } : {}) })
      return { id: x.video_id, model: x.model, seconds: x.seconds }
    },
  }
}

// ---- the service of a visitor
const REST = .4 // seconds after the last word, in which the mouth closes
const cloud = (kit, conn) => ({
  id: conn.service, own: conn.service, most: (rate) => Math.round(55 * rate), least: (rate) => Math.ceil(10.75 * rate), pieces: 15, total: 15, can: { own: true, words: true, moods: true, shapes: true, few: true, sharp: true, hair: true, rate: true, voices: true, goods: true },
  limit: () => 0,
  clip: (seconds) => clipSeconds(seconds + REST),
  price: (seconds, wish) => yuan(prices[conn.service].talk[wish.sharp] * seconds),
  // What the voice for these pieces costs, with the look at the text, and a first picture, which three others go along with.
  costs: { voice: (list, wish) => list.reduce((n, x) => n + speechPrice(asSpoken(x, wish.says)), 0) + prices[conn.service].check, picture: prices[conn.service].picture + 3 * prices[conn.service].given },
  // Every piece is read once for each way to read it, so another sentence costs only its own piece.
  voiced: (work, text, wish) => work?.voices?.find((x) => x.key === reading(text, wish)),
  busy: '费用计入你自己的' + services[conn.service].name + '账户，按 2026 年 12 月 29 日的标价估算。',
  take: async () => ({}),
  async say(work, list, wish, again, signal, tell) {
    const before = again ? null : work, open = list.filter((x) => !this.voiced(before, x, wish)), voice = open.length && (wish.voice || await filmVoice(kit, conn, kit.get(work.source), signal, tell)), made = []
    for (const [i, text] of open.entries()) {
      tell((wish.voice ? '正在读新台词' : '正在用提取的声音读新台词') + (open.length > 1 ? '，第 ' + (i + 1) + ' 段，共 ' + open.length + ' 段' : '') + '…')
      const { sound, url, words } = await speak(conn, { voice, text: asSpoken(text, wish.says), mood: voiceMoods[wish.mood], rate: +wish.rate, signal }), seconds = await soundSeconds(sound)
      made.push({ key: reading(text, wish), text, seconds, parts: timedParts(text, words.map(({ share = 0, start, end, ...w }) => ({ ...w, start: start + share * seconds, end: end + share * seconds })), seconds, 0), sound, url, at: Date.now() })
      work.voices = [...(work.voices || []).filter((x) => x.key !== made.at(-1).key), made.at(-1)]
      keepWork(work) // the page may go while the picture is painted
    }
    const out = list.map((x) => this.voiced(work, x, wish))
    for (const [i, { seconds }] of out.entries()) if (seconds < 2 || seconds + REST > 15)
      throw Error((list.length > 1 ? '第 ' + (i + 1) + ' 段' : '台词') + '读出来有 ' + seconds.toFixed(1) + ' 秒，' + (seconds < 2 ? '至少要 2 秒。请多写几个字，或把语速调慢一些。' : '一段最长 14.6 秒。请删几个字，或把语速调快一些。'))
    work.voices = out
    return out
  },
  async paint(work, wish, signal, tell) {
    tell('正在画第一帧，通常要半分钟到两分钟…')
    work.faces ||= await bestPictures(kit, kit.get(work.source).blob, signal)
    const room = wish.room === 'own' ? wish.place : wish.room === 'words' ? null : await fetch('/artip/rooms/' + wish.room + (wish.shape === 'landscape' ? '-wide' : '') + '.jpg').then((res) => res.ok ? res.blob() : null).catch(() => null)
    const faces = work.faces.slice(0, 3 - !!room - !!wish.goods) // the model takes three pictures in all
    return { picture: await fitted(await draw(conn, { words: portraitWords(wish, faces.length, !!room), pictures: [...faces, ...(room ? [room] : []), ...(wish.goods ? [wish.goods] : [])], shape: wish.shape === 'landscape' ? '16:9' : '9:16', signal })), note: '' }
  },
  // One clip with all that it is made from. Its key says that the same voice, picture and movements
  // were ordered before, with the same account, and need not be paid again.
  async piece({ picture, look, note, drawn, wish }, voice) {
    const words = filmWords(voice.parts, wish, voice.text), seconds = this.clip(voice.seconds)
    const name = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([conn.root, voice.at, look, words, wish.sharp])))
    return { piece: { key: [...new Uint8Array(name, 0, 12)].map((x) => x.toString(16).padStart(2, '0')).join(''), seconds, price: prices[conn.service].talk[wish.sharp] * seconds, parts: voice.parts },
      goods: { how: 'talk', voice, scene: { picture, look, note, drawn, wish }, words, seconds, size: wish.sharp } }
  },
})
// The voice of a video is made once and stays in the account of the visitor. Another account does not
// have it, so there is a note for each, under the film and the address of the account. In the console
// or on another device it may have been deleted since.
const voicesOf = (film) => Object.entries(stored('artip-voices')).filter(([id]) => id.split(' ')[0] === film?.id).map(([, x]) => x)
export async function filmVoice(kit, conn, film, signal, tell) {
  const known = voicesOf(film).filter((x) => x.root === conn.root).at(-1)
  if (known && await voiceThere(conn, known.voice, signal)) return known.voice
  tell('正在从视频里提取声音，约半分钟…')
  const { sound, seconds } = await speech(kit, film, signal), deleted = Error('这段视频已经删除，请另选一段。')
  if (!kit.get(film.id)) throw deleted
  return cloneVoice(conn, sound, signal, async (voice) => {
    if (kit.get(film.id)) return localStorage.setItem('artip-voices', JSON.stringify({ ...stored('artip-voices'), [film.id + ' ' + conn.root]: { root: conn.root, voice, ...(seconds < 10 ? { short: Math.floor(seconds) } : {}) } }))
    await dropVoice(conn, voice)
    throw deleted
  })
}
export const thinVoice = (film) => {
  const short = voicesOf(film).at(-1)?.short
  return short ? '这段视频里说话的部分只有 ' + short + ' 秒，做出来的声音会不太像。换一段说话 10 秒以上的视频会更像。' : ''
}
function stored(name) {
  try { return JSON.parse(localStorage.getItem(name)) || {} } catch { return {} }
}
const roomWords = (wish) => wish.room === 'words' ? wish.place : rooms.find(([id]) => id === wish.room)?.[2] || ''
export function portraitWords(wish, faces, room) {
  const goods = wish.goods && '图' + (faces + !!room + 1)
  const wear = clothes.find(([id]) => id === wish.wear), hair = hairs.find(([id]) => id === wish.hair)?.[2], who = faces > 1 ? '图1' + (faces > 2 ? '、图2和图3' : '和图2') + '是同一个人' : '图1是一个人'
  return who + '。为这个人拍一张新的' + (wish.shape === 'landscape' ? '横幅' : '竖幅') + '照片：五官、脸型、眉眼、肤色' + (hair ? '和发际线' : '、发型和发际线') + '与原图完全一样，一眼能认出是同一个人，不美化，不变年轻。' + (hair ? '发型换成' + hair + '。' : '') +
    (room ? '背景就是图' + (faces + 1) + '里的房间，保持它的布置和光线，稍微虚化。' : '背景：' + roomWords(wish) + '。') +
    (wish.pose === 'sit' ? '人物端正地坐在木桌后面，' + (goods ? '一只小臂轻搭桌沿' : '小臂轻搭桌沿，双手指尖在桌上轻轻相触') + { none: '，桌上没有东西', plain: '，桌上放着一台合上的银色笔记本电脑', apple: '，桌上放着一台合上的银色笔记本电脑' }[wish.desk] + '，' + (wish.size === 'close' ? '近景，胸部以上' : '中景，看得到桌面') : '人物站直，从头拍到大腿，' + (goods ? '一只手放在身前' : '双手在腹部前方指尖轻轻相触')) + '。' +
    (goods ? '另一只手把' + goods + '里的商品拿在胸前，正面朝向镜头。商品的形状、颜色、图案和文字与' + goods + '完全一样，大小符合实际，不遮住脸。' : '') +
    '衣服：' + (wish.wear === 'own' ? wish.look : wear?.[2] || '和原图一样，领口、袖长、颜色和花纹都不变') + '。' + faces_[wish.mood] +
    '背挺直，肩膀打开、一样高，脖子露出来，头端正，正面看镜头，嘴自然闭合，准备开口说话。双臂和双手完整露出，每只手五个手指。自然光，真实相机拍摄的质感，今天中国的样子。' + (goods ? '除了商品本身，画面里没有别的文字、标志和水印。' : '画面里没有文字、标志和水印。')
}
const faces_ = Object.fromEntries(Object.entries(faces).map(([id, words]) => [id, words + '。']))
export function filmWords(parts, wish, text) {
  const plain = ['calm', 'serious'].includes(wish.mood), does = wish.goods ? [] : gesturesFor(parts, wish.hands === 'few', plain)
  return '固定机位，一个镜头到底，画面不推拉、不切换。画面里的人面对镜头，用普通话对观众说：“' + text.replace(/\s+/g, '') + '”。口型与音频逐字对应，嘴唇和下巴清晰地开合，' + (plain ? '说完自然闭嘴' : '说完闭嘴微笑') + '。视频的音频只有这段说话。' + faces_[wish.mood] +
    '身体始终挺直，头端正，随说话轻微点头和转动，自然眨眼，眼睛看着镜头。双手在腰和肩之间做讲解手势，每个手势和说的话一起出现，做完放回身前，手指放松，每只手五个手指。' +
    (wish.goods ? '一只手始终拿着商品，正面朝向镜头，说到商品时向镜头递近一点，再收回胸前，商品不变形、不消失。另一只手随着语气做讲解手势。' : does.length ? '手势：' + does.join('；') + '。' : '双手大部分时间放在身前。') + '人物的脸、发型和衣服不变，房间里的东西不动，光线不变。画面里没有字幕' + (wish.goods ? '。' : '、文字和标志。')
}

// ---- material
const soundSeconds = async (sound) => (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await sound.arrayBuffer())).duration
const base64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}
export function pcm16(samples, rate) {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2)), str = (at, s) => [...s].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)))
  str(0, 'RIFF'); data.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true)
  data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true); str(36, 'data'); data.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true)
  return new Blob([data], { type: 'audio/wav' })
}
// Up to 20 seconds in which somebody speaks, mono and as loud as speech should be.
async function speech(kit, { blob, example }, signal) {
  const { extractWave, filmFacts } = await import('/artip/render.js'), { seconds, sound } = await filmFacts(blob), read = (from, span) => extractWave(blob, from, span, signal, kit.wave, true, !!example)
  if (!sound) throw Object.assign(Error('这段视频没有声音。请换一段有说话声的视频，或选一个现成的声音。'), { voice: true })
  const whole = await read(0, Math.min(59, seconds)), found = await kit.referenceWindow(whole, 200)
  const cut = found ? await read(found.begin, found.len) : whole, head = new DataView(await cut.slice(0, 44).arrayBuffer()), channels = head.getUint16(22, true), rate = head.getUint32(24, true)
  const all = new Float32Array(await cut.slice(44, 44 + head.getUint32(40, true)).arrayBuffer()), one = new Float32Array(Math.min(20 * rate, Math.floor(all.length / channels)))
  let peak = .001
  for (let i = 0; i < one.length; i++) {
    for (let c = 0; c < channels; c++) one[i] += all[i * channels + c] / channels
    peak = Math.max(peak, Math.abs(one[i]))
  }
  // The service needs 5 seconds and recommends 10 to 20.
  if (one.length < 5 * rate) throw Object.assign(Error('视频里连续说话的时间不到 5 秒，提取不出声音。请换一段说话 10 秒以上的视频，或选一个现成的声音。'), { voice: true })
  return { sound: pcm16(one.map((x) => x * .9 / peak), rate), seconds: one.length / rate }
}
// The clearest pictures of the film, not all from one moment.
async function bestPictures(kit, film, signal) {
  const { stills } = await import('/artip/render.js'), small = document.createElement('canvas'), found = []
  small.width = small.height = 96
  const pen = small.getContext('2d', { willReadFrequently: true })
  for await (const { canvas } of stills(film, [.06, .16, .27, .38, .5, .62, .74, .85, .95])) {
    signal.throwIfAborted()
    const side = Math.min(canvas.width, canvas.height) * .56
    pen.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) * .4, side, side, 0, 0, 96, 96)
    const scale = Math.min(1, 1600 / Math.max(canvas.width, canvas.height)), copy = document.createElement('canvas')
    copy.width = Math.round(canvas.width * scale)
    copy.height = Math.round(canvas.height * scale)
    copy.getContext('2d').drawImage(canvas, 0, 0, copy.width, copy.height)
    found.push({ score: kit.frameQuality(pen.getImageData(0, 0, 96, 96).data, 96, 96), copy })
  }
  if (!found.length) throw Error('无法读取视频画面，请换一段视频。')
  return Promise.all(found.sort((a, b) => b.score - a.score).slice(0, 3).map(({ copy }) => new Promise((resolve) => copy.toBlob(resolve, 'image/jpeg', .93))))
}

// ---- the sheet
// A phone throws a page away while somebody copies the text from another app. So the text and the
// choices are kept at once, and with a service that is paid the voice and the first picture as well.
const spot = 'artip-talk'
let work = null, loaded = null, job = null // job: what is being made, also while the sheet is closed
let last = { room: 'studio', pose: 'stand', wear: '', look: '', mood: 'warm', hands: '', shape: 'portrait', desk: 'none', size: 'medium', sharp: '720P', hair: '', rate: '1', voice: '', goods: '', text: '', says: [], ...stored(spot) }
const keepChoices = (change) => {
  Object.assign(last, change)
  try { localStorage.setItem(spot, JSON.stringify(last)) } catch { /* It stays in this window. */ }
}
const keepWork = (work) => work.gone || stock.put({ ...work, id: 'talk', created: Date.now() }).catch(() => {})
// What was made from a film goes with it, also what is being made at this moment. from says which films go.
export const forget = async (from = () => true) => {
  const made = work || await stock.get('talk')
  if (!made || !from(made.source)) return
  made.gone = true
  work = job ? { gone: true } : null
  await stock.drop(['talk'])
  if (made.by === 'mac') await request('remove', { talk_id: made.id }, AbortSignal.timeout(5000)).catch(() => {}) // it clears its folder after a day as well
}
// What another sheet has found, such as the style of a film or the settings of an earlier clip,
// for the next one of these. goods is what the pieces of that clip were made from.
export const suggest = (wish, goods) => {
  keepChoices({ ...wish, ...(wish.room === 'own' ? { shown: wish.place, place: '' } : {}) })
  if (goods?.length && goods.every((x) => x?.voice)) work = { by: 'bailian', source: wish.source, voices: goods.map((x) => x.voice), ...goods[0].scene }
}
// A text that has become a film makes room for the next one.
export const spoken = (text) => keepChoices({ text: texts(last.text).filter((x) => x !== text).join('\n\n') })

// A row of small pictures or words to tap. For the code it is a field like any other. A tile with
// null waits for its picture, one with '' has only its name.
function choice({ el }, name, list, value) {
  const rail = el('div', 'rail'), node = el('div', 'picks', el('b', '', name), rail), tiles = new Map()
  let now
  const mark = (id) => {
    now = id
    for (const [key, { tile }] of tiles) tile.setAttribute('aria-pressed', String(key === id))
  }
  for (const [id, text, picture] of list) {
    const tile = el('button', picture === undefined ? '' : 'look'), image = el('img')
    tile.append(...(picture === undefined || picture === '' ? [] : [image]), el('span', '', text))
    tile.type = 'button'
    tile.onclick = () => {
      if (now === id) return
      mark(id)
      node.onchange?.()
    }
    tiles.set(id, { tile, image })
    rail.append(tile)
  }
  node.setAttribute('role', 'group')
  node.setAttribute('aria-label', name)
  Object.defineProperties(node, {
    value: { get: () => now, set: mark },
    disabled: { set: (on) => { for (const { tile } of tiles.values()) tile.disabled = on } },
  })
  node.rail = rail
  node.picture = (id, url) => {
    const image = tiles.get(id)?.image
    if (image && url) Object.assign(image, { alt: '', loading: 'lazy', onerror: () => { image.style.visibility = 'hidden' }, src: url })
  }
  for (const [id, , picture] of list) node.picture(id, picture)
  mark(tiles.has(value) ? value : list[0][0])
  return node
}
// A small picture of the person in a film, so that films can be told apart.
const portraits = new Map()
async function face(kit, film) {
  const known = kit.assets('image').find((x) => x.originalId === film.id && !x.design)
  if (known) return kit.src(known)
  if (!portraits.has(film.id)) {
    const { stills } = await import('/artip/render.js'), small = document.createElement('canvas')
    small.width = 144
    small.height = 192
    for await (const { canvas: { width, height }, canvas } of stills(film.blob, [.3])) {
      const w = Math.min(width, height * .75), h = w / .75
      small.getContext('2d').drawImage(canvas, (width - w) / 2, (height - h) * .2, w, h, 0, 0, 144, 192)
      portraits.set(film.id, small.toDataURL('image/jpeg', .85))
    }
  }
  return portraits.get(film.id)
}
const sample = (id) => '/artip/samples/' + id + '.jpg'
// Whoever has no film of a person yet can begin with one of these. AI has drawn them, so there is
// nobody to be asked. The films are too large for the program on the Mac and lie on the public page.
const people = [['lin', '林小雨'], ['chen', '陈志远']]
export async function borrow(kit, id, name, signal) {
  const res = await fetch('/artip/samples/' + id + '.mp4', { signal }).catch(() => null)
  if (!res?.ok) {
    signal.throwIfAborted()
    throw Error('示例人物没有载入，请检查网络后再试。')
  }
  const { generatedClip } = await import('/artip/render.js'), blob = await res.blob(), clip = await generatedClip(blob), file = '示例人物-' + name + '.mp4'
  if (!clip) throw Error('示例人物没有载入，请稍后再试。') // another file stands at this address
  const item = { id: kit.uid(), role: kit.active, kind: 'video', name: file, created: Date.now(), blob: new File([blob], file, { type: 'video/mp4' }), design: true, example: true, ...kit.clipFacts(clip) }
  await kit.save(item, undefined, { owner: { ...kit.current() }, inputs: [], signal, valid: () => kit.active === item.role })
  return item.id
}

export function open(kit, conn) {
  const { el, button, show, body } = kit, by = conn ? cloud(kit, conn) : mac(kit), { can } = by, owner = kit.active
  const films = kit.assets('video').filter((x) => !x.design || x.example), control = new AbortController(), { signal } = control
  const bring = () => document.getElementById('movieIP').click()
  if (!films.length) {
    const key = show('AI 口播', el('p', 'tip', '先导入一段视频：一个人正对镜头说话，头部拍全，看得到衣服，光线充足，10 秒以上。形象和声音都从这段视频里提取。'),
      button('导入视频', bring, 'primary'))
    if (location.hostname === '127.0.0.1') return // the program on the Mac does not hold them
    const note = el('p', 'meta', '人物是 AI 画的，不是真人，不用征得同意。每个约 3 MB。'), row = el('div', 'rail', ...people.map(([id, name]) => {
      const tile = button(el('img'), async () => {
        note.textContent = '正在载入' + name + '…'
        try { keepChoices({ source: await borrow(kit, id, name, signal) }) } finally { note.textContent = '人物是 AI 画的，不是真人，不用征得同意。' }
        if (key === kit.token) open(kit, conn)
      }, 'look')
      Object.assign(tile.children[0], { src: sample(id), alt: '' })
      tile.append(el('span', '', name))
      return tile
    }))
    kit.body.append(el('h3', '', '先用示例人物试试'), row, note)
    kit.cleanup = () => control.abort()
    return
  }
  if (!conn && !kit.studio.talk.hands) {
    show('AI 口播', el('p', 'tip', '这台 Mac 上的工作室是旧版，画出来的人物手臂不完整，也没有手势。请在 Mac 的 ArtIP 文件夹里运行 ./ArtIP.command install 更新，再重新打开这个页面。'))
    return
  }
  const pick = (list, value) => {
    const field = el('select')
    for (const [id, name] of list) field.add(new Option(name, id))
    field.value = list.some(([id]) => id === value) ? value : list[0][0]
    return field
  }
  const input = (value, placeholder, maxLength = 200) => Object.assign(el('input'), { maxLength, value: typeof value === 'string' ? value : '', placeholder })
  const source = choice(kit, '人物', films.map((x) => [x.id, x.name.replace(/^示例人物-|\.\w{2,4}$/g, ''), null]), last.source)
  source.rail.append(button(el('span', '', '＋ 导入视频'), bring, 'look'))
  const line = Object.assign(el('textarea'), { maxLength: by.pieces > 1 ? 1200 : 60, rows: 5, value: last.text || kit.text(), placeholder: '例如，大家好，欢迎来到我的小店，今天给大家介绍一款新茶。' })
  const room = choice(kit, '场景', [...rooms.map(([id, name]) => [id, name, '/artip/rooms/' + id + '.jpg']), ...(can.own ? [['own', '自己的图片', '']] : []), ...(can.words ? [['words', '自己写', '']] : [])], last.room)
  const place = input(last.place, '例如，海边的咖啡馆，白天，窗外是沙滩')
  const pictures = [...kit.assets('image'), ...kit.backdrops()], shown = pick(pictures.map((x) => [x.id, x.name]).concat(pictures.length ? [] : [['', '角色里还没有图片']]), last.shown)
  const wear = choice(kit, '衣服', clothes.filter(([id]) => id !== 'own' || can.words).map(([id, name]) => [id, name, id === 'own' ? '' : id ? sample(id) : null]), last.wear), look = input(last.look, '例如，浅灰色西装，白衬衫，戴珍珠耳环')
  const pose = choice(kit, '姿势', [['stand', '站着', sample('stand')], ['sit', '坐着', sample('sit')]], last.pose), mood = choice(kit, '神态', moods, last.mood)
  // What the person shows to the viewers, from a picture of it.
  const goods = choice(kit, '商品', [['', '不拿东西', ''], ...kit.goods().map((x) => [x.id, x.name.replace(/\.\w{2,4}$/, ''), kit.src(x)])], last.goods)
  goods.rail.append(kit.picker('＋ 商品图片', 'image/*', false, async (file) => {
    keepChoices({ goods: await kit.keepGoods(file) })
    if (key === kit.token) open(kit, conn)
  }))
  const shape = pick([['portrait', '竖屏'], ['landscape', '横屏']], last.shape), hands = pick([['', '跟着台词'], ['few', '少一些']], last.hands)
  const desk = pick([['none', '不放东西'], ['plain', '合上的电脑'], ...(conn ? [] : [['apple', '合上的 MacBook Pro']])], last.desk), size = pick([['medium', '标准'], ['close', '近一些']], last.size), sharp = pick([['720P', '720P'], ['1080P', '1080P']], last.sharp)
  const hair = pick(hairs.map(([id, name]) => [id, name]), last.hair), voice = pick([['', '视频里的声音'], ...readyVoices], last.voice), rate = pick([['1', '正常'], ['0.9', '慢一些'], ['1.12', '快一些']], last.rate)
  const grant = kit.likeness(() => films.find((x) => x.id === source.value))
  const count = el('p', 'meta'), status = el('p', 'tip'), result = el('div'), invented = () => !!films.find((x) => x.id === source.value)?.example
  const fields = [source, line, room, place, shown, wear, look, pose, mood, goods, shape, hands, desk, size, sharp, hair, voice, rate, grant.box]
  status.setAttribute('role', 'status')
  let urls = [], clips = [] // clips: the pieces as they would be ordered now
  const clear = () => {
    result.replaceChildren()
    for (const url of urls) URL.revokeObjectURL(url)
    urls = []
  }
  const label = (name, field) => el('label', '', name, field), pair = (...items) => el('div', 'split', ...items)
  const placeLabel = label('写出这个地方', place), shownLabel = label('用哪张图片做背景', shown), lookLabel = label('写出穿什么', look)
  const atDesk = pair(label('桌上', desk), label('取景', size)) // only for somebody who sits
  const wished = () => ({
    room: room.value, pose: pose.value, wear: wear.value, look: wear.value === 'own' ? look.value.trim() : '', mood: mood.value, hands: hands.value, shape: can.shapes ? shape.value : 'portrait', desk: pose.value === 'sit' ? desk.value : 'none',
    size: pose.value === 'sit' ? size.value : 'medium', sharp: sharp.value, hair: can.hair ? hair.value : '', rate: can.rate ? rate.value : '1', voice: can.voices ? voice.value : '', goods: can.goods ? goods.value : '', place: room.value === 'words' ? place.value.trim() : room.value === 'own' ? shown.value : '',
  })
  // What is asked for in the end. A text of mourning is serious whatever was chosen.
  const asked = () => ({ ...wished(), says: last.says, ...(grave.test(line.value) ? { mood: 'serious' } : {}) })
  // What the first picture depends on. Gestures, voice and sharpness are only for the film.
  const drawn = ({ hands, sharp, rate, voice, says, ...rest }) => JSON.stringify(rest)
  // What has been made before for this film.
  const mine = () => work?.by === by.id && work.source === source.value ? work : null
  // The next step with its price: only what is not there yet is paid.
  const priced = () => {
    let cost = 0
    if (by.costs && letters(line.value)) try {
      const wish = asked(), there = mine(), open = plan().list.map((x) => x.text).filter((x) => !by.voiced(there, x, wish))
      cost = (open.length ? by.costs.voice(open, wish) : 0) + (there?.picture && there.drawn === drawn(wish) ? 0 : by.costs.picture)
    } catch { /* The line below the text says what is wrong with it. */ }
    make.textContent = '提取形象和声音' + (cost ? '（' + yuan(cost) + '）' : '')
  }
  // The pieces of the text with the seconds of their clips, just as they are ordered later. groups says
  // which of them belong to one text. What cannot be made is said before anything is paid.
  const plan = () => {
    const speed = can.rate ? +rate.value : 1, least = by.least(speed), clip = (n) => by.clip(n / 4.3 / speed), sum = (cut) => cut.reduce((n, x) => n + clip(letters(x)), 0), list = []
    const groups = texts(line.value).map((text, i, all) => {
      const name = all.length > 1 ? '第 ' + (i + 1) + ' 条' : '', known = (mine()?.voices || mine()?.said)?.map((x) => x.text), fits = (cut) => cut.length <= by.pieces && sum(cut) <= 60
      if (letters(text) < least) throw Error(name + '台词太短，至少要 ' + least + ' 个字。')
      const cut = [{ known }, {}, { tight: true }].map((more) => pieces(text, by.most(speed), { least, clip, ...more })).find(fits)
      if (!cut) throw Error(name + '台词太长。' + (by.pieces > 1 ? '一条口播最长 60 秒，请删掉约 ' + Math.max(1, Math.ceil(letters(text) / 10 - 23 * speed)) * 10 + ' 个字' + (can.rate ? '，或把语速调快一些。' : '。') : '一段最长约 11 秒，请控制在 45 个字以内。'))
      list.push(...cut.map((x) => ({ text: x, seconds: clip(letters(x)) })))
      return { text, from: list.length - cut.length, to: list.length }
    })
    if (list.length > by.total) throw Error('一次做不了这么多。请先做前面几条，剩下的下次再做。')
    return { list, groups }
  }
  const told = () => {
    if (!letters(line.value)) return '每 10 秒约 43 个字。' + (by.pieces > 1 ? '最长约 60 秒，长文案会自动分段再接成一条。空一行再写，可以一次做几条。' : '一段最长约 11 秒。')
    const { list, groups } = plan(), each = groups.map((g) => list.slice(g.from, g.to).reduce((n, x) => n + x.seconds, 0)), all = each.reduce((a, b) => a + b, 0)
    return (each.length > 1 ? '共 ' + each.length + ' 条，约 ' + each.join('、') + ' 秒' : '约 ' + all + ' 秒' + (list.length > 1 ? '，分 ' + list.length + ' 段生成后接成一条' : '')) + '，生成视频' + by.price(all, wished()) + '。'
  }
  const changed = () => {
    atDesk.hidden = pose.value !== 'sit'
    placeLabel.hidden = room.value !== 'words'
    shownLabel.hidden = room.value !== 'own'
    lookLabel.hidden = wear.value !== 'own'
    grant.reset()
    try { count.textContent = told() } catch (err) { count.textContent = err.message }
    keepChoices({ ...wished(), source: source.value, text: line.value, look: look.value, place: place.value, shown: shown.value })
    priced()
    clear()
  }
  for (const field of fields.slice(0, -1)) field[[line, place, look].includes(field) ? 'oninput' : 'onchange'] = changed
  source.onchange = () => {
    changed()
    dress()
  }
  const dress = () => face(kit, films.find((x) => x.id === source.value)).then((url) => wear.picture('', url)).catch(() => {})
  const ready = () => {
    const text = line.value.trim(), film = kit.get(source.value), wish = asked()
    if (!text) throw Error('请填写台词。')
    if (kit.severe(text)) throw Error('台词包含高风险内容，请先修改' + kit.worst(text))
    // How a word is read was written down for another text, and may say something else in this one.
    const aloud = asSpoken(text, last.says)
    if (kit.severe(aloud)) throw Error('按现在的读法，台词包含高风险内容，请先修改' + kit.worst(aloud))
    if (wish.room === 'words' && !wish.place) throw Error('请写出想要的地方。')
    if (wish.room === 'words') kit.drawable(wish.place, '场景的描述')
    if (wish.room === 'own' && !wish.place) throw Error('请先在 IP 页导入一张没有人的场景图片。')
    if (wish.wear === 'own' && !wish.look) throw Error('请写出想穿的衣服。')
    kit.drawable(wish.look, '衣服的描述')
    if (!film) throw Error('这段视频已经不在素材库里，请重新选择。')
    if (!grant.box.checked) {
      grant.node.scrollIntoView?.({ block: 'center' })
      throw Error('请先确认可以使用这个形象和声音。')
    }
    if (by.limit() && work?.source !== film.id && film.blob.size > by.limit())
      throw Error('这段视频超过 95 MB，经公网传不到工作室。请截取 30 秒左右说话清楚的一段，重新导入后再试。')
    const { list, groups } = plan()
    return { text, film, wish, list, groups }
  }
  const lock = (on) => { for (const field of [...fields, make, ...body.querySelectorAll('button')]) field.disabled = on }
  const tell = (text) => { if (key === kit.token) status.textContent = text }
  const spokenAs = (text, wish) => JSON.stringify([text, last.says, conn ? [wish.mood, wish.rate, wish.voice] : ''])
  const prepare = (again) => async () => {
    await loaded
    if (job) return
    const { text, film, wish, list, groups } = ready(), run = job = { tell }, live = by.own ? new AbortController().signal : signal
    // What is on its way is paid, so it arrives although the sheet is closed. Nothing more is begun then.
    const step = (text) => {
      if (!run.tell) throw new DOMException('', 'AbortError')
      run.text = text
      run.tell(text)
    }
    let failed
    lock(true)
    body.querySelector('.error')?.remove()
    clear()
    if (by.own) globalThis.addEventListener?.('beforeunload', stay)
    try {
      step('正在检查台词…')
      const advice = await kit.check(text, signal), aloud = asSpoken(text, last.says)
      if (aloud !== text) await kit.check(aloud, signal)
      run.goes = by.own // from here on a step is finished although the sheet is closed
      if (!mine()) work = { by: by.id, source: film.id, ...await by.take(film, live, step) }
      if (again === 'voice' || work.spoken !== spokenAs(text, wish)) {
        delete work.spoken
        work.said = await by.say(work, list.map((x) => x.text), wish, again === 'voice', live, step)
        Object.assign(work, { spoken: spokenAs(text, wish), groups, ordered: [] })
      }
      // Every clip has whole seconds, so together they last longer than the words. joinClips() takes 60.
      const sums = groups.map((g) => work.said.slice(g.from, g.to).reduce((n, x) => n + by.clip(x.seconds), 0)), at = sums.findIndex((n) => n > 60)
      if (at >= 0) throw Error((sums.length > 1 ? '第 ' + (at + 1) + ' 条' : '') + '台词读出来，各段视频接起来有 ' + sums[at] + ' 秒，最长只能 60 秒。请缩短台词' + (can.rate ? '，或把语速调快一些' : '') + '。')
      // The picture stays while only the words change: what is drawn in it comes out differently each time.
      if (again === 'picture' || !work.picture || work.drawn !== drawn(wish)) {
        delete work.picture
        work.ordered = []
        const place = wish.room === 'own' ? await fitted(kit.get(wish.place).blob) : wish.place, goods = kit.get(wish.goods) && await fitted(kit.get(wish.goods).blob), whole = { ...wish, place, goods }
        Object.assign(work, await by.paint(work, whole, live, step), { drawn: drawn(wish), wish: whole, look: kit.uid() })
      }
      Object.assign(work, { advice, asked: wished() })
      if (key === kit.token) await reveal()
    } catch (err) {
      failed = err
      if (err.voice) more.open = true // there is another voice to choose
      if (key === kit.token) throw err
    } finally {
      job = null
      globalThis.removeEventListener?.('beforeunload', stay)
      if (by.own && work) keepWork(work)
      if (key === kit.token) {
        lock(false)
        tell('')
        priced()
      } else if (run.end) run.end(failed)
      else if (by.own && !failed && !work.gone) kit.toast('声音和画面做好了，点开“AI 口播”就能看到')
    }
  }
  // What is there for the text and the choices as they are now.
  const fits = () => {
    const wish = asked(), there = mine()
    return !!there?.picture && there.spoken === spokenAs(line.value.trim(), wish) && there.drawn === drawn(wish)
  }
  async function reveal() {
    const wish = asked(), film = kit.get(source.value)
    Object.assign(work.wish, { hands: wish.hands, sharp: wish.sharp })
    clips = by.piece ? await Promise.all(work.said.map((x) => by.piece(work, x))) : []
    if (key !== kit.token) return
    // A piece that was ordered before is not paid again.
    const own = [...new Map(clips.map(({ piece }) => [piece.key, piece])).values()], due = own.filter((x) => !find(kit, x.key))
    const cost = !by.piece ? by.price(work.said.reduce((n, x) => n + by.clip(x.seconds), 0), wish) : due.length ? yuan(due.reduce((n, x) => n + x.price, 0)) : ''
    const image = Object.assign(kit.stamped(work.picture, '视频的第一帧'), { className: 'extract' })
    result.replaceChildren(el('h3', '', '声音'), ...work.said.flatMap((x, i) => [...(work.groups.length > 1 && work.groups.some((g) => g.from === i) ? [el('b', '', '第 ' + (work.groups.findIndex((g) => g.from === i) + 1) + ' 条')] : []), kit.media('voice', link(x.sound)), el('small', '', x.heard ? '识别出的内容：' + x.heard : x.text)]), misread(),
      el('h3', '', '画面'), image, el('p', 'tip', '这是视频的第一帧。' + (conn ? '人物是照着视频里的人重新画的，请看一下像不像、衣服和手有没有画好。' : '脸和头发来自视频，身体和衣服' + (wish.wear ? '重新画过' : '照着视频重新画过') + '，请看一下是否合适。') +
        '口型、表情和手势会按上面的声音生成' + (cost ? '，' + cost : '') + '，' + by.busy),
      ...[work.note, !wish.voice && conn && !invented() && thinVoice(film), work.advice, own.length > due.length && (due.length ? '其中 ' + (own.length - due.length) + ' 段以前提交过，不用再付费。' : '这些内容已经提交过，不会再收费。')].filter(Boolean).map((x) => el('p', 'riskNote', x)),
      button(own.length && !due.length ? '查看提交过的视频' : '生成视频（' + cost + '）', film_, 'primary'), pair(button('重新配音' + (by.costs ? '（' + yuan(by.costs.voice(work.said.map((x) => x.text), wish)) + '）' : ''), prepare('voice')), button('换一张画面' + (by.costs ? '（' + yuan(by.costs.picture) + '）' : ''), prepare('picture'))))
    result.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }
  const link = (blob) => {
    const url = URL.createObjectURL(blob)
    urls.push(url)
    return url
  }
  // A name or a number that was read wrongly is written for the voice as it should sound. The
  // subtitles keep the right spelling.
  function misread() {
    const word = input('', '例如，重庆', 20), as = input('', '例如，崇庆', 40)
    const panel = el('div', '', pair(label('台词里的字', word), label('应该读作', as)), button('按这个读法再读一遍', () => {
      const a = word.value.trim(), b = as.value.trim()
      if (!a || !line.value.includes(a)) throw Error('台词里没有这几个字，请照台词填写。')
      if (!b) throw Error('请用读音相同的字写出读法。')
      if (letters(b) > 3 * letters(a)) throw Error('读法太长。“' + a + '”的读法最多写 ' + 3 * letters(a) + ' 个字。')
      const aloud = asSpoken(line.value, [...last.says.filter(([x]) => x !== a), [a, b]])
      if (kit.severe(aloud)) throw Error('按这个读法，台词包含高风险内容，请换一种写法' + kit.worst(aloud))
      keepChoices({ says: [...last.says.filter(([x]) => x !== a), [a, b]] })
      return prepare('')()
    }))
    const set = last.says.filter(([a]) => line.value.includes(a)), open = button('有字读错了', () => { panel.hidden = !panel.hidden })
    panel.hidden = true
    return el('div', '', open, ...(set.length ? [el('small', '', '读法：' + set.map(([a, b]) => a + ' 读作 ' + b).join('，')), button('恢复原来的读法', () => {
      keepChoices({ says: [] })
      return prepare('')()
    })] : []), panel)
  }
  const film_ = async () => {
    if (!grant.box.checked) throw Error('请先确认可以使用这个形象和声音。')
    if (!fits()) throw Error('请先点“提取形象和声音”。')
    // The films belong to what was just seen and heard, and to this role.
    const { said, wish, asked: made, source: from, groups, ordered } = work, several = groups.length > 1
    const row = (group) => ({ created: Date.now(), note: '口播 · ' + kit.shortNote(group.text), talk: group.text, role: owner, pose: wish.pose, made: { ...made, from } }), length = (all) => String(all.reduce((n, x) => n + +x.seconds, 0))
    lock(true)
    try {
      if (by.piece) {
        const films = groups.map((group) => {
          const all = clips.slice(group.from, group.to), pieces = all.map((x) => x.piece), before = kit.tasks.list().find((x) => String(x.pieces?.map((p) => p.key)) === String(pieces.map((p) => p.key)))
          return { before, goods: all.map((x) => x.goods), film: before || { ...row(group), id: kit.uid(), own: by.own, model: model(by.own, 'talk'), seconds: length(pieces), pieces, ...(work.advice ? { advice: work.advice } : {}) } }
        })
        for (const { before, film, goods } of films) if (!before) await begin(kit, film, goods)
        send(kit, films.map((x) => x.film.id))
        if (!several && key === kit.token) return watch(kit, films[0].film.id)
      } else for (const group of groups) {
        // What the Mac has taken on is not ordered again when a later piece was refused.
        for (let i = group.from; i < group.to; i++) if (!ordered[i]) {
          tell(said.length > 1 ? '正在提交第 ' + (i + 1) + ' 段，共 ' + said.length + ' 段…' : '正在提交…')
          ordered[i] = { ...await by.order(work, wish, i), parts: said[i].parts }
        }
        const all = ordered.slice(group.from, group.to)
        if (all[0].done) continue
        all[0].done = true
        const pieces = all.map(({ done, ...x }) => x)
        kit.follow({ ...pieces[0], ...row(group), seconds: length(pieces), ...(pieces.length > 1 ? { pieces } : {}) }, several ? null : key)
      }
      work.ordered = []
      if (several && key === kit.token) {
        kit.close()
        kit.go('works')
        kit.toast('已提交 ' + groups.length + ' 条，在这里查看进度')
      }
    } finally {
      lock(false)
      tell('')
    }
  }
  // One sentence about the subject becomes a script of the wanted length.
  function helper() {
    const about = input(last.about, '例如，介绍我家的手冲咖啡，请大家周末来坐坐', 300), long = pick([['15', '15 秒'], ['30', '30 秒'], ['50', '50 秒']], by.pieces > 1 ? '30' : '15'), notes = el('div'), yes = kit.writer.consent()
    const go = button('写一稿', async () => {
      if (!about.value.trim()) throw Error('请写一句想讲什么。')
      if (kit.severe(about.value)) throw Error('这句话包含高风险内容，请先修改' + kit.worst(about.value))
      const before = line.value
      lock(true)
      go.textContent = '正在写…'
      try {
        const { text, risks } = await kit.writer.write(about.value.trim(), by.pieces > 1 ? +long.value : 10, yes, signal)
        if (key !== kit.token) return
        line.value = text
        changed()
        notes.replaceChildren(...risks.map((x) => el('p', 'riskNote', x)), ...(before.trim() && before !== text ? [button('换回原来的', () => {
          line.value = before
          changed()
          notes.replaceChildren()
        })] : []))
      } finally {
        lock(false)
        go.textContent = '再写一稿'
      }
    }, 'accent')
    const panel = el('div', 'panel', label('讲什么', about), ...(by.pieces > 1 ? [label('多长', long)] : []), ...(yes ? [yes.node] : []), go, notes)
    panel.hidden = true
    about.oninput = () => { last.about = about.value }
    return [button('帮我写', () => {
      if (!kit.writer.name) return kit.writer.connect(() => open(kit, conn))
      panel.hidden = !panel.hidden
      if (!panel.hidden) about.focus()
    }, 'accent'), panel]
  }
  const make = button('提取形象和声音', prepare(''), 'primary'), [write, panel] = helper()
  const more = el('details', 'more', el('summary', '', '更多选择'), ...[...(can.shapes ? [label('画幅', shape)] : []), ...(can.few ? [label('手势', hands)] : []), ...(can.voices ? [label('声音', voice)] : []), ...(can.rate ? [label('语速', rate)] : []), ...(can.hair ? [label('发型', hair)] : []), ...(can.sharp ? [label('清晰度', sharp)] : [])], atDesk)
  const key = show('AI 口播', el('p', 'meta', '提取视频里的形象和声音，换场景和衣服，说新台词。' + (conn ? '录音片段、画面和台词会发给' + services[conn.service].name + '。' : '视频只交给你自己的工作室，一天后自动清除。')),
    source, el('div', 'line', el('b', '', '台词'), write), panel, line, count,
    el('div', 'line', el('b', '', '样子'), button('照着一条视频的风格', async () => (await import('/artip/style.js')).open(kit, 'talk'), 'accent')),
    room, placeLabel, shownLabel, wear, lookLabel, pose, ...(can.moods ? [mood] : []), ...(can.goods ? [goods] : []), more,
    grant.node, el('div', 'do', status, make), result, el('p', 'meta', conn ? services[conn.service].name : 'LTX-2.5 · Built with Fish Audio'), el('p', 'meta', '示例图由 AI 生成，人物是虚构的。'))
  line.setAttribute('aria-label', '台词')
  // What is chosen stands in sight when the style of a film has filled it in.
  for (const { rail } of [source, room, wear]) rail.scrollLeft = rail.querySelector('[aria-pressed=true]')?.offsetLeft - rail.offsetLeft
  changed()
  dress()
  for (const film of films) face(kit, film).then((url) => source.picture(film.id, url)).catch(() => {})
  kit.cleanup = () => {
    control.abort()
    clear()
    if (job?.tell !== tell) return
    Object.assign(job, { tell: null, end: null })
    if (job.goes) kit.toast('窗口关了，正在做的这一步会做完并留下来')
  }
  // What was made before, or is being made since the sheet was closed.
  if (by.own) loaded ||= stock.get('talk').then((x) => { work ||= x || null })
  Promise.resolve(loaded).then(() => {
    if (key !== kit.token) return
    if (job) {
      lock(true)
      tell(job.text)
      return Object.assign(job, { tell, end(failed) {
        lock(false)
        tell('')
        priced()
        if (failed) kit.error(failed)
        else if (fits()) reveal()
      } })
    }
    priced()
    if (by.own && fits()) reveal()
  })
}

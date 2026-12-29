// How the words of a film look: its subtitles and its title. A look is chosen as a whole. The
// three plain styles of earlier versions are drawn by render.js, so that old drafts give the
// films they always gave.

const plain = '"PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans SC","Noto Sans CJK SC","Source Han Sans SC","Microsoft YaHei",sans-serif'
// Two display fonts under the Open Font License, whole and unchanged, see NOTICE.txt. They are
// only loaded for a look that is written with them.
const fonts = { bold: '/artip/fonts/douyin-sans-bold.woff2', slant: '/artip/fonts/smiley-sans-oblique.woff2' }
const loading = new Map()
export function loadFont(name) {
  if (!fonts[name]) return Promise.resolve()
  if (!loading.has(name)) loading.set(name, fetch(fonts[name]).then((res) => res.ok ? res.arrayBuffer() : Promise.reject(Error()))
    .then((data) => new FontFace('artip-' + name, data).load()).then((face) => { document.fonts.add(face) })
    .catch(() => {
      loading.delete(name)
      throw Error('这种样式的字体没有载入。请检查网络后再试，或换一种样式。')
    }))
  return loading.get(name)
}

// Sizes are for a film whose shorter side has 1080 points. Strokes go from the outside inwards.
// lit is the colour of what has been said, for looks whose words light up as they are spoken.
// Their names stand in index.html.
export const looks = [
  { id: 'clean', enter: 'fade',
    text: { size: 64, weight: 600, fill: '#fff', accent: '#ffe27a', strokes: [[6, '#00000066']], shadow: [0, 3, 18, '#000000cc'] },
    title: { size: 100, weight: 600, fill: '#fff', accent: '#ffe27a', strokes: [[8, '#00000066']], shadow: [0, 4, 24, '#000000cc'] } },
  { id: 'pop', enter: 'pop',
    text: { font: 'bold', size: 72, fill: '#fff', accent: '#ffe11f', strokes: [[15, '#0b0b10']], shadow: [0, 5, 10, '#00000066'] },
    title: { font: 'bold', size: 118, fill: '#ffe11f', accent: '#fff', strokes: [[22, '#0b0b10']], shadow: [0, 6, 14, '#00000073'] } },
  { id: 'sing', enter: 'fade',
    text: { font: 'bold', size: 72, fill: '#fff', lit: '#c8ff3e', strokes: [[14, '#101418']], shadow: [0, 4, 10, '#00000066'] },
    title: { font: 'bold', size: 116, fill: '#c8ff3e', accent: '#fff', strokes: [[20, '#101418']], shadow: [0, 6, 14, '#00000073'] } },
  { id: 'paper', enter: 'fade',
    text: { size: 58, weight: 600, fill: '#1b1b22', accent: '#e8432e', plate: { fill: '#fffffff2', round: 18, x: 26, y: 15 } },
    title: { size: 88, weight: 600, fill: '#1b1b22', accent: '#e8432e', plate: { fill: '#fffffff2', round: 22, x: 34, y: 20 } } },
  { id: 'glass', enter: 'fade',
    text: { size: 58, weight: 600, fill: '#fff', accent: '#ffd84d', plate: { fill: '#101019b8', round: 18, x: 26, y: 15 } },
    title: { size: 88, weight: 600, fill: '#fff', accent: '#ffd84d', plate: { fill: '#101019c7', round: 22, x: 34, y: 20 } } },
  { id: 'marker', enter: 'fade',
    text: { font: 'bold', size: 68, fill: '#fff', accent: '#17171d', pen: '#ffe534', strokes: [[10, '#00000073']], shadow: [0, 3, 14, '#000000a6'] },
    title: { font: 'bold', size: 104, fill: '#17171d', accent: '#d62d20', pen: '#ffe534', all: true } },
  { id: 'sticker', enter: 'pop',
    text: { font: 'bold', size: 70, fill: '#ff4f79', accent: '#2f7bff', strokes: [[20, '#fff']], shadow: [0, 5, 14, '#00000061'] },
    title: { font: 'bold', size: 112, fill: '#ff4f79', accent: '#2f7bff', strokes: [[30, '#fff']], shadow: [0, 7, 20, '#00000061'] } },
  { id: 'sale', enter: 'pop',
    text: { font: 'bold', size: 78, fill: ['#fffbd1', '#ffd31a'], accent: '#fff', strokes: [[24, '#7d0a0a'], [15, '#d81e1e']], shadow: [0, 6, 10, '#00000066'] },
    title: { font: 'bold', size: 124, fill: ['#fffbd1', '#ffd31a'], accent: '#fff', strokes: [[34, '#7d0a0a'], [22, '#d81e1e']], shadow: [0, 8, 14, '#00000073'] } },
  { id: 'slant', enter: 'slide',
    text: { font: 'slant', size: 80, fill: '#fff', accent: '#3ee6ff', strokes: [[8, '#0c1020']], shadow: [5, 5, 0, '#0c1020'] },
    title: { font: 'slant', size: 132, fill: '#fff', accent: '#3ee6ff', strokes: [[10, '#0c1020']], shadow: [8, 8, 0, '#0c1020'] } },
  { id: 'gala', enter: 'fade',
    text: { font: 'bold', size: 64, fill: ['#fff3c4', '#ffcf5c'], accent: '#fff', plate: { fill: ['#d3202a', '#a90f1c'], edge: [4, '#ffd98a'], round: 40, x: 38, y: 15 } },
    title: { font: 'bold', size: 100, fill: ['#fff3c4', '#ffc94a'], accent: '#fff', strokes: [[26, '#8c0b16'], [14, '#c81824']], shadow: [0, 7, 16, '#00000073'] } },
]
export const lookOf = (id) => looks.find((x) => x.id === id)
// The styles of earlier versions: how they look in the row of small pictures, and the look of a
// title beside them.
const elder = {
  white: { title: 'clean', text: { size: 56, weight: 700, fill: '#fff', strokes: [[10, '#090914']] } },
  yellow: { title: 'pop', text: { size: 56, weight: 700, fill: '#ffdc43', strokes: [[10, '#090914']] } },
  panel: { title: 'glass', text: { size: 56, weight: 700, fill: '#fff', strokes: [[10, '#090914']], plate: { fill: '#111018cb', round: 0, x: 20, y: 9 } } },
}

// ---- text
// Numbers with their unit and words in quotation marks get the second colour. A number behind
// Latin letters belongs to a name. A single 一 and 十分 are mostly no numbers at all.
const counted = /[第约近]?[¥￥$]?\d+(?:[.,:：/]\d+)*(?:[-~～至到]\d+(?:\.\d+)?)?(?: ?多?[百千万亿]*(?:个(?:半|月|小时)?|分钟|小时|公里|公斤|千米|厘米|毫米|毫升|平方米|平米|美元|块钱|[%％‰℃°元块角分秒点年月日号天周岁次倍折成度条件只位名家款种步招项组集期页章节句字遍台部本张套瓶杯盒包袋支颗粒片层楼级斤克吨米寸升站题课人])|多?[百千万亿]+| ?[A-Za-z]{1,3}(?![A-Za-z]))?/g
const spelt = /百分之[零一二两三四五六七八九十百]+|(?:[二两三四五六七八九十百千][零一二三四五六七八九十百千万]*|一[十百千万][零一二三四五六七八九十百千万]*)(?:个(?:月|小时)|分钟|小时|公里|公斤|块钱|[年天岁次倍折元块斤步招])/g
const quoted = /“[^”\n]{1,24}”|「[^」\n]{1,24}」|『[^』\n]{1,24}』|"[^"\n]{1,24}"/g
export function accents(text) {
  const found = [counted, spelt, quoted].flatMap((words) => Array.from(text.matchAll(words), (m) => [m.index, m.index + m[0].length]))
    .filter(([from]) => !/[A-Za-z][ -]?$/.test(text.slice(0, from)))
  return found.sort((a, b) => a[0] - b[0]).reduce((all, [from, to]) => {
    if (all.length && from <= all.at(-1)[1]) all.at(-1)[1] = Math.max(to, all.at(-1)[1])
    else all.push([from, to])
    return all
  }, [])
}

// Words as the browser knows them. A run of Latin letters, digits and signs is one word.
const segmenter = globalThis.Intl?.Segmenter && new Intl.Segmenter('zh', { granularity: 'word' })
const split = (text) => (text.match(/[!-~]+|[^!-~]+/g) || []).flatMap((x) => /^[!-~]/.test(x) ? x.split(/(")/).filter(Boolean)
  : segmenter ? Array.from(segmenter.segment(x), (y) => y.segment) : Array.from(x))
const clings = /^(?:[，。！？、；：,.!?;:…”’」』）》)\]~%％—]+|[的了吗呢吧啊呀嘛着过们地得]|\s+)$/u // to the word before it
const opens = /^[“‘「『（《(\[]$/u // belongs to the word behind it, as these do before a number:
const leads = /^(?:前|后|头|近|约|超|满|共|仅|第|每|达|至|到|减|降|省|涨|送)$/
const counts = /^[“‘「『（《(\[]?(?:[第每这那哪几上下头]|[第每这那]?[零一二两三四五六七八九十百千万亿几半]+)$/ // so does a numeral or a pointer: 五|个, 这|家
const measures = /[第每这那零一二两三四五六七八九十百千万亿几半]个$/ // takes a single character behind it along: 五个|坑
// Words that begin a line well, words that end one badly, and verbs of one character, which do both.
const words = (text) => new Set(text.split(' '))
const heads = words('但 但是 而 而且 以及 因为 所以 如果 然后 或者 不过 可是 虽然 只要 只有 就 还 也 都 才 又 再 很 最 更 太 真 不 没 是 会 能 要 当 在 把 被 让 给 用 从 对 为了 跟 和 与 真的 到底 究竟 已经 正在 终于 总是 千万 一定 马上 赶紧 非常 特别')
const stubs = words('在 把 被 给 和 与 跟 对 从 向 很 不 没 也 就 都 才 还 又 再 最 更 太 真 是 有 让 用 到 为 比 将 会 能 要 想 来 去 我 你 他 她 它 为了 因为 如果 但是 而且 所以 或者 一个 这个 那个 这是 就是 不是 没有 可以 需要 告诉 帮 教 请 祝 欢迎 感谢 谢谢 提醒 叫 变成 成为 关于 对于 通过 根据 除了 跟着 随着 按照 经过 真的 到底 究竟 已经 正在 终于 总是 千万 一定 马上 赶紧 非常 特别 能不能 会不会 要不要 是不是 有没有 怎么 为什么')
const verbs = words('做 买 卖 吃 喝 看 听 说 读 写 学 拿 放 打 走 跑 坐 站 躺 睡 穿 洗 切 炒 煮 蒸 炸 加 选 拍 讲 玩 住 种 赚 花 换 踩 泡 挑 等 找 送 装 开 关 画 唱 养')
const starts = (word) => heads.has(word) || verbs.has(word) || /^第./.test(word), leans = (word) => stubs.has(word) || /^[我你他她它][会能要想是有在就也都]$/.test(word)
// The browser's words are short. One of a single character is mostly a part of its neighbour, as
// 茶 in 龙井|茶, and two in a row are mostly one word, as 炒|制.
const lone = (word) => /^[^A-Za-z0-9][的们]?$/u.test(word) && !starts(word[0]) && !leans(word[0]) && !counts.test(word[0])
const paired = (before, word) => counts.test(before) || (lone(word) && (measures.test(before) || verbs.has(before) || (before.length === 1 && lone(before))))
const silent = /[\s，。！？、；：,.!?;:…“”‘’「」『』（）《》()\[\]"'~～—·\-\p{Extended_Pictographic}\u200d\ufe0f]/gu
// How much of the time a word takes: one for a character or a digit, less for a Latin letter.
const weigh = (text) => Array.from(text.replace(silent, '')).reduce((n, x) => n + (/[A-Za-z]/.test(x) ? .4 : 1), 0)

// Words that are not taken apart, each with its width and what stands behind it: nothing, a
// comma or the end of a sentence. Full stops and commas are not shown, as subtitles have it.
function atoms(text, wide, size) {
  const marked = accents(text), quotes = Array.from(text.matchAll(quoted), (m) => [m.index, m.index + m[0].length]), list = []
  let at = 0, open = false, quote = false
  for (const word of split(text)) {
    const from = at, last = list.at(-1), number = marked.find(([a, b]) => from < b && from + word.length > a && !/["“「『]/.test(text[a]))
    at += word.length
    if (word === '"') quote = !quote
    const joined = open || clings.test(word) || (word === '"' && !quote) || (last && paired(last.text, word)) || (number && ((last?.number === number && last.text.length < 12) || leads.test(last?.text)))
    if (last && joined && !last.text.includes('\n')) Object.assign(last, { text: last.text + word, number: number || last.number, acts: last.acts || verbs.has(last.text) })
    else list.push({ text: word, from, number })
    open = opens.test(word) || (word === '"' && quote)
  }
  return list.flatMap(({ text: whole, from, acts }) => {
    const said = whole.trimEnd(), shown = said.replace(/[，。、；：,;:]+$/u, '').replace(/([^A-Za-z0-9.])\.$/u, '$1')
    if (!shown.trim()) return []
    const stop = whole.includes('\n') || /(?:[。！？!?；;…]|[A-Za-z]\.)["”’」』）)]*$/u.test(said) ? 2 : /[，、：,:—]$/u.test(said) ? 1 : 0
    const word = said.replace(silent, '')
    return [{ from, shown, stop, weight: weigh(said), width: wide(shown), gap: said !== shown ? size * .5 : /\s$/u.test(whole) ? size * .28 : 0, listed: said.endsWith('、'),
      starts: acts || starts(word), leans: leans(word), lone: lone(word) || verbs.has(word), of: word.endsWith('的') }]
  }).map((x, k, all) => ({ ...x, after: behind(all[k - 1], x, all[k + 1], quotes) }))
}
// What it costs to end a line behind a word: little at a stop, more inside a clause, most where
// two words belong together, as in a quotation, in a name or behind 的.
function behind(before, x, next, quotes) {
  if (x.stop || !next) return x.listed ? 1.4 : x.stop === 1 ? .1 : 0
  const end = x.leans ? 3.3 : x.of ? .8 : x.lone && !next.starts && !next.leans ? 1.5 : 0
  const listing = before?.listed && /^[和与及或]$/.test(next.shown) // the last of 香蕉、榴莲和荔枝
  const begin = listing ? 1.5 : next.starts ? -.6 : (next.lone ? 1.5 : 0) + (before?.of ? .9 : 0) + (/^\d/.test(next.shown) ? 1.2 : 0)
  const inside = quotes.some(([a, b]) => next.from > a && next.from < b) ? 6 : /[!-~]$/.test(x.shown) && /^[!-~]/.test(next.shown) ? 1 : 0
  return 1.7 + end + begin + inside
}
// The same for a text that was heard, which has no signs: what it costs to end a line before a place
// in it. A place that is missing here lies inside a word. A clause often begins with who or when.
export function seams(text) {
  const list = atoms(text, (x) => x.length, 1)
  return new Map(list.slice(1).map((x, k) => [x.from, list[k].after - (/^(?:[我你您他她它咱]|[今昨明每][天晚年]|现在)/.test(x.shown) && !list[k].leans ? .8 : 0)]))
}
// A word that is wider than the line is cut anywhere but before its last character.
function fitting(list, most, wide) {
  return list.flatMap((x) => {
    if (x.width <= most) return [x]
    const out = [], letters = Array.from(x.shown)
    for (let i = 0, from = x.from; i < letters.length;) {
      let n = 1
      while (i + n < letters.length && wide(letters.slice(i, i + n + 1).join('')) <= most) n++
      if (i + n === letters.length - 1 && n > 2) n--
      const shown = letters.slice(i, i + n).join(''), last = i + n >= letters.length
      out.push({ ...x, from, shown, weight: weigh(shown), width: wide(shown), ...(last ? {} : { stop: 0, gap: 0, after: 1.7 }) })
      from += shown.length
      i += n
    }
    return out
  })
}
const span = (list, i, j) => {
  let n = 0
  for (let k = i; k < j; k++) n += list[k].width + (k < j - 1 ? list[k].gap : 0)
  return n
}
const count = (list, i, j) => list.slice(i, j).reduce((n, x) => n + Array.from(x.shown.replace(silent, '')).length, 0)

// Cuts a text into pages of one or two lines. Every page costs something, and so do a second line
// (more beside a title), a break inside a clause, a stop inside a page and a short line. A line that
// is wider than what fits is drawn smaller, which costs as well. The cheapest way is taken, so
// that a page is a clause where that fits and no character is alone.
export function pages(text, wide, size, most, second = 1.5, fits = most) {
  const list = fitting(atoms(text, wide, size), most, wide), n = list.length
  const best = [0], from = [0], cut = [0]
  for (let j = 1; j <= n; j++) {
    best[j] = Infinity
    for (let i = j - 1; i >= 0 && span(list, i, j) <= 2 * most + size; i--) {
      // A page that begins or ends inside a clause holds nothing but that clause.
      const torn = (i > 0 && !list[i - 1].stop) || (j < n && !list[j - 1].stop), letters = count(list, i, j), whole = span(list, i, j)
      const shrunk = (n) => Math.max(0, n / fits - 1) * 5
      const stops = (a, b, hard) => list.slice(a, b - 1).reduce((sum, x) => sum + (x.stop === 2 ? 5 : x.stop ? (x.listed ? [.15, .5] : [.4, 4])[+hard] : 0), 0)
      let line = i, cost = 1 + (j < n ? list[j - 1].after : 0) + (letters < 2 && n > 1 ? 9 : letters < 3 ? 1.2 : 0) + (torn ? Math.max(0, 5 - letters) * .6 + (whole / most) ** 2 * .5 : 0)
      if (whole <= most) cost += stops(i, j, torn) + shrunk(whole)
      else {
        let two = Infinity
        for (let k = i + 1; k < j; k++) {
          const a = span(list, i, k), b = span(list, k, j), short = Math.min(count(list, i, k), count(list, k, j)), { stop, after } = list[k - 1]
          const price = a > most || b > most ? Infinity : second + after * .6 + (stop === 2 ? 5 : 0) + stops(i, k, torn || !stop) + stops(k, j, torn || !stop) + Math.abs(a - b) / most * .8 + shrunk(Math.max(a, b)) + (short < 2 ? 50 : short < 3 ? .8 : 0)
          if (price < two) [two, line] = [price, k]
        }
        cost += two
      }
      if (best[i] + cost < best[j]) [best[j], from[j], cut[j]] = [best[i] + cost, i, line]
    }
  }
  const out = []
  for (let j = n; j > 0; j = from[j]) {
    const i = from[j], k = cut[j], lines = k > i ? [[i, k], [k, j]] : [[i, j]]
    out.unshift({ lines: lines.map(([a, b]) => list.slice(a, b)), weight: list.slice(i, j).reduce((sum, x) => sum + x.weight, 0), stop: list[j - 1].stop })
  }
  return out
}
// The pieces of a line in one colour each, with their place. air is the room that a second
// colour needs on both sides, for the stroke of a highlighter behind it.
function runs(line, marked, wide, air = 0) {
  const list = []
  let x = 0
  for (const [k, atom] of line.entries()) {
    for (let i = 0; i < atom.shown.length;) {
      const from = atom.from + i, inside = marked.find(([a, b]) => from >= a && from < b), edge = inside ? inside[1] : Math.min(...marked.map(([a]) => a).filter((a) => a > from), Infinity)
      const text = atom.shown.slice(i, i + edge - from), last = list.at(-1), joined = last && last.inside === inside && (i || !line[k - 1].gap)
      if (joined) last.text += text
      else {
        if (last && (inside || last.inside)) x += air
        list.push({ text, x, inside, accent: !!inside })
      }
      list.at(-1).width = wide(list.at(-1).text)
      x = list.at(-1).x + list.at(-1).width
      i += text.length
    }
    if (k < line.length - 1) x += atom.gap
  }
  return { list, width: x }
}

// ---- time
// Fiftieths of a second in which somebody speaks: louder than a share of the loud ones, so that
// a room that is not quite silent is still a pause. Gaps inside words do not count.
export function voiced(sound) {
  const step = sound.sampleRate / 50, n = Math.floor(sound.length / step), level = new Float32Array(n)
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const data = sound.getChannelData(c)
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (let j = Math.floor(i * step), end = Math.floor((i + 1) * step); j < end; j += 2) sum += data[j] * data[j]
      level[i] = Math.max(level[i], Math.sqrt(sum * 2 / step))
    }
  }
  const order = level.slice().sort(), loud = order[Math.floor(n * .95)] || 0
  const low = Math.max(.003, loud * .12, Math.min(loud * .3, 2 * order[Math.floor(n * .05)])), said = level.map((x) => x > low ? 1 : 0)
  for (let i = 1, last = -99; i < n; i++) {
    if (said[i] && i - last > 1 && i - last <= 7) said.fill(1, last + 1, i)
    if (said[i]) last = i
  }
  return said
}
// What is heard when: a cut with its line, a part of a speaking clip, or the whole text.
function spans(script, seconds, cuts, visual) {
  if (cuts) return cuts.map((c) => ({ text: c.text, from: c.from / 30, to: c.to / 30 }))
  const rows = script.split('\n').map((x) => x.trim()).filter(Boolean), parts = visual?.talk && visual.parts
  if (parts?.length !== rows.length) return [{ text: script.trim(), from: 0, to: seconds }]
  return rows.map((text, i) => ({ text, from: Math.min(parts[i].start, seconds), to: Math.min(parts[i + 1]?.start ?? seconds, seconds) })).filter((x) => x.to > x.from)
}
// Within that the pages follow each other by the number of their characters, counted over the
// time in which somebody speaks. A page that begins behind a stop waits for the voice after it.
function timed(list, { from, to }, said) {
  const total = list.reduce((n, x) => n + x.weight, 0) || 1, a = Math.floor(from * 50), b = Math.max(a + 1, Math.round(to * 50))
  const sum = [0]
  for (let i = a; i < b; i++) sum.push(sum.at(-1) + (said ? said[i] || 0 : 1))
  if (!sum.at(-1)) for (let i = 0; i < sum.length; i++) sum[i] = i
  const all = sum.at(-1)
  let before = 0
  const starts = list.map((page, k) => {
    let i = sum.findIndex((x) => x >= all * before / total)
    before += page.weight
    if (!k) return from
    while (said && i < b - a - 1 && !said[a + i]) i++ // not in the middle of a pause
    if (said && list[k - 1].stop) for (let d = 0, most = list[k - 1].stop === 2 ? 25 : 15; d <= most; d++) {
      const near = [i + d, i - d].find((at) => at > 5 && at < b - a && said[a + at] && !said[a + at - 1] && !said[a + at - 4])
      if (near) { i = near; break }
    }
    return from + i / 50
  })
  for (let k = 1; k < starts.length; k++) starts[k] = Math.max(starts[k], starts[k - 1] + .1)
  return list.map((page, k) => {
    const start = starts[k], end = starts[k + 1] ?? to, i = Math.round((start - from) * 50), j = Math.min(b - a, Math.round((end - from) * 50)), n = sum[j] - sum[i]
    // The share of its words that has been said by the time t.
    return { ...page, from: start, to: end, share: (t) => n > 0 ? Math.min(1, Math.max(0, (sum[Math.min(j, Math.max(i, Math.floor((t - from) * 50)))] - sum[i] + (said && !said[Math.floor(t * 50)] ? 0 : (t * 50) % 1)) / n)) : 1 }
  })
}

// ---- drawing
const unit = (ctx) => Math.min(ctx.canvas.width, ctx.canvas.height) / 1080
const font = (style, size) => (style.weight || 400) + ' ' + size + 'px ' + (style.font ? '"artip-' + style.font + '",' : '') + plain
// The box that a line of Chinese characters fills, seen from its base line.
const up = .86, down = .12
// Full-width quotation marks and the like carry half a blank, which is left out at the edges of
// a line and of a colour. How much it is depends on the font and is seen on the drawn sign, because
// Safari only tells the full width. Returns shares of the letters' size.
const blanks = new Map()
function blank(font, sign) {
  const shown = font.replace(/[\d.]+px/, '80px'), key = shown + sign
  if (!blanks.has(key)) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })
    canvas.width = canvas.height = 100
    ctx.font = shown
    ctx.fillText(sign, 10, 80)
    const { data } = ctx.getImageData(0, 0, 100, 100), inked = Array.from({ length: 100 }, (_, x) => x).filter((x) => Array.from({ length: 100 }, (_, y) => data[(y * 100 + x) * 4 + 3]).some((ink) => ink > 40))
    blanks.set(key, inked.length ? [(inked[0] - 10) / 80, (10 + ctx.measureText(sign).width - inked.at(-1) - 1) / 80] : [0, 0])
  }
  return blanks.get(key)
}
// The width without such a blank and how far the text moves to the left.
function measure(ctx, text, size) {
  const { width } = ctx.measureText(text), [first] = text, last = text.at(-1)
  const left = /[“‘「『（《]/u.test(first) ? Math.max(0, blank(ctx.font, first)[0] - .06) * size : 0
  return { left, width: width - left - (/[！？”’」』）》]/u.test(last) ? Math.max(0, blank(ctx.font, last)[1] - .06) * size : 0) }
}
const ruler = (ctx, style, size) => (text) => {
  ctx.font = font(style, size)
  ctx.textAlign = 'left' // the film's canvas is set to the middle, which would move the edges
  return measure(ctx, text, size).width
}
function colour(ctx, fill, top, bottom) {
  if (typeof fill === 'string') return fill
  const across = ctx.createLinearGradient(0, top, 0, bottom)
  fill.forEach((x, i) => across.addColorStop(i / (fill.length - 1), x))
  return across
}
function shade(ctx, shadow, k) {
  const [x, y, blur, tint] = shadow || [0, 0, 0, 'transparent']
  Object.assign(ctx, { shadowOffsetX: x * k, shadowOffsetY: y * k, shadowBlur: blur * k, shadowColor: tint })
}
function round(ctx, x, y, width, height, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, Math.min(r, height / 2))
}
// How far a line reaches beyond its characters: outline, plate and shadow.
const reach = (style, k) => k * (Math.max(style.strokes?.[0]?.[0] / 2 || 0, style.plate?.x || 0, style.pen ? 14 : 0) + Math.abs(style.shadow?.[0] || 0) + (style.shadow?.[2] || 0) + (style.plate?.edge?.[0] || 0) + 4)
const lineHeight = (style, size, k) => size * 1.22 + k * (style.plate ? style.plate.y * 2 : style.strokes ? style.strokes[0][0] * .5 : 0) + (style.pen ? k * 8 : 0)

// Draws one line with its left end at x and its base line at y. lit gives everything the colour
// of what has been said.
function line(ctx, style, size, k, { list, width }, x, y, lit) {
  const top = y - up * size, bottom = y + down * size, dark = style.shadow
  ctx.font = font(style, size)
  ctx.textAlign = 'left'
  list = list.map((run) => ({ ...run, left: measure(ctx, run.text, size).left }))
  ctx.lineJoin = 'round'
  shade(ctx, dark, k)
  if (style.plate) {
    const { fill, edge, round: r, x: px, y: py } = style.plate
    round(ctx, x - px * k, top - py * k, width + 2 * px * k, bottom - top + 2 * py * k, r * k)
    ctx.fillStyle = colour(ctx, fill, top - py * k, bottom + py * k)
    ctx.fill()
    if (edge) {
      ctx.lineWidth = edge[0] * k
      ctx.strokeStyle = edge[1]
      ctx.stroke()
    }
  }
  if (style.all) pen(ctx, style, size, k, x, width, y)
  const outline = ([thick, tint]) => {
    ctx.lineWidth = thick * k
    ctx.strokeStyle = tint
    for (const run of list) if (!style.pen || style.all || !run.accent) ctx.strokeText(run.text, x + run.x - run.left, y)
  }
  if (style.strokes) {
    const [outer, ...inner] = style.strokes
    outline(outer)
    shade(ctx)
    if (outer[1].length < 8) outline(outer) // over the shadow that one piece throws on the rim of another
    inner.forEach(outline)
  }
  if (style.strokes || style.plate || style.all) shade(ctx)
  if (style.pen && !style.all) for (const run of list) if (run.accent) pen(ctx, style, size, k, x + run.x, run.width, y)
  for (const run of list) {
    ctx.fillStyle = colour(ctx, lit ? style.lit : run.accent && style.accent || style.fill, top, bottom)
    ctx.fillText(run.text, x + run.x - run.left, y)
  }
  shade(ctx)
}
// A stroke of a highlighter behind the words, a little uneven as a hand draws it.
function pen(ctx, style, size, k, x, width, y) {
  const top = y - size * .87, bottom = y + size * .16, out = 12 * k, lean = 5 * k
  ctx.beginPath()
  ctx.moveTo(x - out + lean, top + 2 * k)
  ctx.lineTo(x + width + out + lean, top - 3 * k)
  ctx.lineTo(x + width + out - lean, bottom + k)
  ctx.lineTo(x - out - lean, bottom + 4 * k)
  ctx.closePath()
  ctx.fillStyle = style.pen
  ctx.fill()
}
// Some lines as a picture of their own, so that a film draws them once and not for every frame.
// fit makes everything smaller. side is where shorter lines stand.
function sheet(lines, style, size, k, { lit, side, fit = 1 } = {}) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), widest = Math.max(...lines.map((x) => x.width))
  const out = Math.ceil(reach(style, k)), high = lineHeight(style, size, k), left = (i) => out + (widest - lines[i].width) * ({ left: 0, right: 1 }[side] ?? .5)
  canvas.width = Math.ceil((widest + 2 * out) * fit)
  canvas.height = Math.ceil((high * lines.length + 2 * out) * fit)
  ctx.scale(fit, fit)
  lines.forEach((x, i) => line(ctx, style, size, k, x, left(i), out + high * i + (high - size * (up + down)) / 2 + up * size, lit))
  return { canvas, out: out * fit, high: high * fit, wide: widest * fit, lines: lines.map((x, i) => ({ width: x.width * fit, left: left(i) * fit })) }
}
const ease = (x) => 1 - (1 - x) ** 3
const steps = {
  fade: (e) => ({ alpha: e, y: (1 - e) * 10, scale: 1 }),
  pop: (e) => ({ alpha: Math.min(1, .35 + e), y: 0, scale: .9 + .1 * e }),
  slide: (e) => ({ alpha: e, x: (e - 1) * 34, y: 0, scale: 1 }),
}
// Draws a sheet with the middle of its text at x and its lower edge at bottom.
function lay(ctx, sheet, x, bottom, move = { alpha: 1, y: 0, scale: 1 }, share) {
  const { canvas, out } = sheet, width = canvas.width * move.scale, height = canvas.height * move.scale
  ctx.save()
  ctx.globalAlpha *= move.alpha
  const left = x - width / 2 + (move.x || 0), top = bottom - (canvas.height - out) + (canvas.height - height) / 2 + move.y
  ctx.drawImage(canvas, left, top, width, height)
  // What has been said is drawn over it, as far as the voice has come.
  if (sheet.lit && share > 0) {
    let said = share * sheet.lines.reduce((n, l) => n + l.width, 0)
    for (const [i, l] of sheet.lines.entries()) {
      const part = Math.min(l.width, said)
      if (part <= 0) break
      said -= part
      const from = i ? l.left - 2 : 0, width = l.left + part - from, y = i ? out + sheet.high * i : 0, height = (i === sheet.lines.length - 1 ? canvas.height : out + sheet.high * (i + 1)) - y
      ctx.drawImage(sheet.lit.canvas, from, y, width, height, left + from * move.scale, top + y * move.scale, width * move.scale, height * move.scale)
    }
  }
  ctx.restore()
}

// ---- places
// How much of a tall screen the platforms cover with their own signs, in points of 1080 x 1920.
// None of them publishes numbers. These were measured and published by others in 2026:
//   抖音 and 小红书  https://pireel.com/en/tools/short-form-safe-zone-checker (December 26)
//   视频号  https://sikaoa.com/post/1778057857278/ (May 6) and https://www.mtbyy.com/1242.html
//   (October 7), which also says that subtitles should not stand below line 1450
export const platforms = [
  { name: '抖音', top: 260, bottom: 470, right: 175 }, { name: '小红书', top: 240, bottom: 410, right: 165 }, { name: '视频号', top: 154, bottom: 450, right: 100 },
]
const most = (side) => Math.max(...platforms.map((x) => x[side]))
// The same on a film: it is shown as wide or as high as the screen allows.
function covered(width, height) {
  const k = Math.min(1080 / width, 1920 / height), x = (1080 - width * k) / 2, y = (1920 - height * k) / 2
  return { top: Math.max(0, most('top') - y) / k, bottom: Math.max(0, most('bottom') - y) / k, right: Math.max(0, most('right') - x) / k }
}
// Grey areas for the page, never for the film.
export function drawCovered(ctx) {
  const { width, height } = ctx.canvas, k = unit(ctx), { top, bottom, right } = covered(width, height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, width, top)
  ctx.rect(0, height - bottom, width, bottom)
  ctx.rect(width - right, top, right, height - top - bottom)
  ctx.fillStyle = '#6d6d78b8'
  ctx.fill()
  ctx.font = '600 ' + 38 * k + 'px ' + plain
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  if (top) ctx.fillText('搜索和栏目', width / 2, top - 60 * k)
  if (bottom) ctx.fillText('账号、文案和音乐', width / 2, height - bottom / 2)
  for (const [i, word] of ['头像', '点赞', '评论', '收藏', '分享'].entries()) ctx.fillText(word, width - right / 2, height - bottom - (5 - i) * Math.min(130 * k, (height - top - bottom) / 6) + 40 * k)
  ctx.restore()
}

// Where the head is: a compact area of skin with dark hair above it. A title needs to know no
// more. In a picture without such an area it goes by the shape of the film alone.
// pixels are RGBA. Returns shares of the width and the height, from the hair down to chin and collar.
export function headIn(pixels, width, height) {
  const n = width * height, short = Math.min(width, height), skin = new Uint8Array(n), dark = new Uint8Array(n), light = (i) => pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]
  // A dark picture is looked at as if it had been lit well.
  const gain = Math.min(2.5, Math.max(1, 600 / (Float32Array.from({ length: n }, (_, i) => light(i)).sort()[Math.floor(n * .95)] || 1)))
  for (let i = 0; i < n; i++) {
    const r = pixels[i * 4] * gain, g = pixels[i * 4 + 1] * gain, b = pixels[i * 4 + 2] * gain, blue = 128 - .1687 * r - .3313 * g + .5 * b, red = 128 + .5 * r - .4187 * g - .0813 * b
    dark[i] = .3 * r + .59 * g + .11 * b < 72 ? 1 : 0
    skin[i] = r > 50 && r > g && g > b * .9 && red > 135 && red < 176 && blue > 78 && blue < 124 && red - blue > 14 ? 1 : 0
  }
  let best
  // A warm wall has the colour of skin as well. An edge between the two ends the area, but how
  // sharp it is depends on the light, so several limits are tried.
  for (const edge of [999, 96, 66, 46]) {
    const free = skin.slice()
    for (let seed = 0; seed < n; seed++) if (free[seed]) {
      const from = Math.floor(seed / width), left = [], right = [], todo = [seed]
      free[seed] = 0
      while (todo.length) {
        const i = todo.pop(), x = i % width, y = (i - x) / width - from
        left[y] = Math.min(left[y] ?? x, x)
        right[y] = Math.max(right[y] ?? x, x)
        for (const j of [x && i - 1, x < width - 1 && i + 1, i - width, i + width]) if (j > 0 && j < n && free[j] && Math.abs(light(i) - light(j)) * gain < edge) {
          free[j] = 0
          todo.push(j)
        }
      }
      const head = headOf(left, right, from)
      if (head && head.worth > (best?.worth || 0)) best = head
    }
  }
  return best
  function headOf(left, right, from) {
    // The chin is as far below the hair as a face is long for its width. A row that is suddenly
    // much wider has run into something behind the head.
    let a = left[0], b = right[0], chin = 1
    for (; chin < left.length && chin < 1.5 * Math.max(b - a + 1, short * .05); chin++) if (chin <= short * .05 || right[chin] - left[chin] <= 1.4 * (b - a)) {
      a = Math.min(a, left[chin])
      b = Math.max(b, right[chin])
    }
    const wide = b - a + 1, middle = (a + b) / 2 / width
    if (chin < wide * 1.05 || wide < short * .07 || wide > width * .7 || a < 1 || b > width - 2 || from < 1 || from > height * .5 || Math.abs(middle - .5) > .28) return
    let hair = 0, over = 0
    for (let y = Math.max(0, Math.round(from - wide * .22)); y < from; y++) for (let x = Math.round(a + wide * .2); x < b - wide * .2; x++) {
      over++
      hair += dark[y * width + x]
    }
    if (!over || hair < over * .4) return
    let crown = from
    for (let n = wide; crown && from - crown < wide && n > wide * .2;) {
      crown--
      n = 0
      for (let x = a; x <= b; x++) n += dark[crown * width + x]
    }
    return { worth: wide * chin * (1.2 - Math.abs(middle - .5)), left: a / width, right: (b + 1) / width, top: crown / height, chin: (from + chin) / height, neck: (from + left.length) / height }
  }
}
// A part of a canvas in small, as the finder wants it.
function small(canvas, x = 0, y = 0, width = canvas.width, height = canvas.height) {
  const copy = document.createElement('canvas'), k = 90 / Math.min(width, height), look = copy.getContext('2d', { willReadFrequently: true })
  copy.width = Math.round(width * k)
  copy.height = Math.round(height * k)
  look.imageSmoothingQuality = 'high'
  look.drawImage(canvas, x, y, width, height, 0, 0, copy.width, copy.height)
  return { data: look.getImageData(0, 0, copy.width, copy.height).data, width: copy.width, height: copy.height }
}
// A title stands still while the head moves. So the clip is looked at in eight moments of the time
// in which the title is shown. They are kept for the next change of the title and for the export.
const seen = new WeakMap()
async function moments({ source, cuts, seconds, titleTime }) {
  if (source?.kind !== 'video') return []
  const parts = cuts ? cuts.map((c) => [c.start / 30, (c.end - c.start) / 30]) : [[0, seconds]], last = titleTime === 'start' ? Math.min(3, seconds) : seconds, key = JSON.stringify([parts, last])
  if (seen.get(source.blob)?.key === key) return seen.get(source.blob).list
  const { Input, BlobSource, ALL_FORMATS, CanvasSink } = await import('./mediabunny.js'), input = new Input({ source: new BlobSource(source.blob), formats: ALL_FORMATS }), list = []
  const inClip = (t) => {
    for (const [from, length] of parts) {
      if (t < length) return from + t
      t -= length
    }
  }
  try {
    const track = await input.getPrimaryVideoTrack(), from = await track.getFirstTimestamp()
    for await (const picture of new CanvasSink(track, { poolSize: 1 }).canvasesAtTimestamps(Array.from({ length: 8 }, (_, i) => from + inClip((i + .5) / 8 * last)))) if (picture) list.push(small(picture.canvas))
  } catch { /* the first picture has to do */ } finally { input.dispose() }
  seen.set(source.blob, { key, list })
  return list
}
// Whether there is nothing but a wall or a sky between two heights, given as shares. Every small
// piece of it has to be even, which a face, hair or a shelf is not.
function calm({ data, width, height }, from, to) {
  const light = (x, y) => [.3, .59, .11].reduce((sum, part, c) => sum + part * data[(y * width + x) * 4 + c], 0), side = 6
  const top = Math.max(0, Math.floor(from * height)), end = Math.min(height - 1, Math.ceil(to * height)), left = Math.round(width * .1), right = Math.round(width * .9)
  let all = 0
  for (let y = top; y < end; y++) for (let x = left; x < right; x++) all += light(x, y)
  const most = all / (end - top) / (right - left) * .25 * side * side
  for (let y = top; y + side <= end; y += 3) for (let x = left; x + side <= right; x += 3) {
    let rough = 0
    for (let j = y; j < y + side; j++) for (let i = x; i < x + side; i++) rough += Math.abs(light(i, j) - light(i + 1, j)) + Math.abs(light(i, j) - light(i, j + 1))
    if (rough > most) return false
  }
  return true
}
// The lower edge of the subtitles. auto keeps them where no platform puts its signs. The other
// places are those of earlier versions: a share of the height for the last base line.
const seats = { low: .82, middle: .54, high: .24 }
function seat(place, { width, height }, size, high) {
  if (seats[place]) return height * seats[place] + down * size + (high - (up + down) * size) / 2
  const { bottom } = covered(width, height)
  return height - Math.max(bottom + 6, width > height ? height * .06 : 0)
}
// Where a title may stand, best room first: in the empty band above a picture that does not fill
// a tall film, above the head, below the chin, or beside the head in a wide film. Never over the
// AI mark in the upper left corner, the subtitles or what a platform covers.
function rooms(ctx, picture, words, others) {
  const { width, height } = ctx.canvas, k = unit(ctx), hidden = covered(width, height), gap = 30 * k, mark = 150 * k
  const scale = Math.min(width / picture.width, height / picture.height), part = { width: picture.width * scale, height: picture.height * scale }
  Object.assign(part, { x: (width - part.width) / 2, y: (height - part.height) / 2 })
  // All that the head reaches while the title is there. A clip that is shown in another shape,
  // with another background for instance, only counts as it is on the film.
  const views = [small(ctx.canvas, part.x, part.y, part.width, part.height), ...others.filter((x) => Math.abs(x.width / x.height * picture.height / picture.width - 1) < .03)]
  const heads = views.map((x) => headIn(x.data, x.width, x.height)).filter(Boolean), reach = (most, side) => most(...heads.map((x) => side(x)))
  const across = (share) => part.x + share * part.width, down = (share) => part.y + share * part.height
  const head = heads.length && { left: across(reach(Math.min, (x) => x.left)), right: across(reach(Math.max, (x) => x.right)), top: down(reach(Math.min, (x) => x.top)),
    chin: down(reach(Math.max, (x) => x.chin)), neck: reach(Math.max, (x) => Math.min(down(x.neck), down(x.chin) + 230 * k)) }
  if (width > height) {
    const left = width * .035, end = width - Math.max(hidden.right, left), band = part.x - gap - left, a = band > 300 * k ? band : Math.min(head ? head.left : width * .36, width * .5) - gap - left, b = end - (head ? head.right : end) - gap, y = mark + gap, high = 300 * k
    return [a >= b ? { x: left, y, width: a, height: high, side: 'left' } : { x: end - b, y, width: b, height: high, side: 'right' }]
  }
  const middle = { x: hidden.right, width: width - 2 * hidden.right }, top = Math.max(hidden.top, mark) + 10 * k
  if (part.y - gap - top > 110 * k) return [{ ...middle, y: top, height: part.y - gap - top, at: 1 }]
  // Without a head that is known: below where even the face of a selfie ends.
  const chin = head ? head.chin + 40 * k : height * .56, collar = head ? head.neck + gap : chin, last = height - hidden.bottom, above = Math.min(words.top - gap, last)
  const free = [[chin, above], [Math.max(chin, words.bottom + gap), last]].filter(([a, b]) => b - a > 90 * k)
  // A face that fills the film leaves a narrow strip, which is still better than no title.
  const list = (free.length ? free : [[above - 90 * k, above]]).map(([a, b]) => ({ ...middle, y: a, height: b - a, from: collar }))
  // Above the head only where a head is known in most moments and nothing else is there in any.
  const hair = head ? Math.min(head.top, words.top) - 2 * gap : 0, share = (y) => (y - part.y) / part.height
  return hair - top > 110 * k && heads.length > views.length * .6 && views.every((x) => calm(x, share(top), share(hair))) ? [{ ...middle, y: top, height: hair - top, at: .5 }, ...list] : list
}
function subtitles(ctx, { text: style, enter }, { place, script, cuts, visual, seconds, sound, title }) {
  const { width, height } = ctx.canvas, k = unit(ctx), size = style.size * k * (width > height ? .9 : 1), wide = ruler(ctx, style, size)
  const room = width - 2 * covered(width, height).right - 2 * k * (style.plate?.x || style.strokes?.[0]?.[0] / 2 || 0), said = sound && voiced(sound)
  ctx.save()
  const shown = spans(script, seconds, cuts, visual).flatMap((x) => {
    const marked = accents(x.text)
    // Letters may get a sixth smaller for a whole clause. More than seventeen are too many for a glance.
    const most = Math.min(room * 1.2, size * 17)
    return timed(pages(x.text, wide, size, most, title ? 6 : 1.5, Math.min(room, most)), x, said).map((page) => ({ ...page, lines: page.lines.map((l) => runs(l, marked, wide, style.pen ? size * .2 : 0)) }))
  })
  ctx.restore()
  if (shown.length > Math.max(3, seconds * 3)) throw Error('文案过长，请增加时长或精简字幕。')
  let now, drawn
  // The longest line decides how large the letters are, so that they are the same on every page.
  const fit = Math.min(1, room / Math.max(1, ...shown.flatMap((x) => x.lines.map((l) => l.width)))), high = lineHeight(style, size, k) * fit, bottom = seat(place, ctx.canvas, size * fit, high)
  return { top: bottom - high * Math.max(1, ...shown.map((x) => x.lines.length)), bottom, draw(t, still) {
    const page = shown.findLast((x) => t >= x.from) || shown[0]
    if (!page) return
    if (page !== now) {
      now = page
      drawn = sheet(page.lines, style, size, k, { fit })
      if (style.lit) drawn.lit = sheet(page.lines, style, size, k, { fit, lit: true })
    }
    // Nothing moves in at the very beginning, because the first picture is the cover of the film.
    const e = still || page === shown[0] ? 1 : Math.min(1, (t - page.from) / .18), move = e < 1 ? steps[enter](ease(e)) : undefined
    lay(ctx, drawn, width / 2, bottom, move, still ? .5 : page.share(t))
  } }
}

// The largest letters with which a title fits into its room, in one line or in two.
function headline(ctx, style, text, room) {
  const k = unit(ctx), wide = ruler(ctx, style, 100), marked = accents(text), list = atoms(text, wide, 100), n = list.length, side = 2 * k * (style.plate?.x || (style.pen ? 14 : 0) || style.strokes?.[0]?.[0] / 2 || 0)
  let best
  for (let c = 0; c < n; c++) {
    const rows = c ? [[0, c], [c, n]] : [[0, n]], widest = Math.max(...rows.map(([i, j]) => span(list, i, j)))
    let size = Math.min(style.size * k, (room.width - side) / widest * 100)
    size *= Math.min(1, room.height / (rows.length * lineHeight(style, size, k)))
    const last = list[c - 1], worth = size * (!c ? 1.12 : last.stop ? 1.35 : Math.max(.5, 1.12 - last.after * .07)) * (rows.some(([i, j]) => count(list, i, j) < 2) && n > 1 ? .3 : 1)
    if (!best || worth > best.worth) best = { worth, size, rows }
  }
  if (!best) return { size: 0 } // nothing but signs
  const { size, rows } = best, set = atoms(text, ruler(ctx, style, size), size)
  if (!marked.length && rows[1]) { // without a number each line has a colour of its own, white first
    const cut = set[rows[1][0]].from
    marked.push(style.accent === '#fff' ? [0, cut] : [cut, text.length])
  }
  const lines = rows.map(([i, j]) => runs(set.slice(i, j), marked, ruler(ctx, style, size), style.pen && !style.all ? size * .2 : 0))
  return { lines, size }
}

// Those two lines, drawn once for all frames.
function poster(ctx, style, text, picture, words, others) {
  ctx.save() // measuring changes the font
  const k = unit(ctx), options = rooms(ctx, picture, words, others).map((x) => ({ room: x, ...headline(ctx, style, text, x) }))
  ctx.restore()
  const best = options.find((x) => x.size > 60 * k) || options.sort((a, b) => b.size - a.size)[0]
  if (!best.size) return () => {}
  const { room: at, lines, size } = best, drawn = sheet(lines, style, size, k, { side: at.side }), high = drawn.high * lines.length
  const spare = at.height - high, y = at.at ? at.y + spare * at.at : Math.min(Math.max(at.y, at.from ?? 0), at.y + spare)
  return () => lay(ctx, drawn, at.side === 'left' ? at.x + drawn.wide / 2 : at.side === 'right' ? at.x + at.width - drawn.wide / 2 : at.x + at.width / 2, y + high)
}

// What is written on a film with a look: a function that paints it over a picture that is on the
// canvas already, for the time t. still is for a single picture, where nothing is on its way.
export async function dress(ctx, film) {
  const look = lookOf(film.font), head = film.title?.trim() && (look || lookOf(elder[film.font]?.title || 'clean')).title
  await Promise.all([look?.text.font, head?.font].map(loadFont))
  const { height } = ctx.canvas, old = height * (seats[film.place] || .745) // where render.js puts the plain styles
  const words = look ? subtitles(ctx, look, film) : film.font === 'off' ? { top: height, bottom: height } : { top: old - 140, bottom: old + 30 }
  const others = head ? await moments(film) : []
  let banner
  return (t, picture, still) => {
    if (head && (t < 3 || film.titleTime !== 'start')) {
      banner ??= poster(ctx, head, film.title.trim(), picture, words, others)
      ctx.save()
      if (film.titleTime === 'start' && !still) ctx.globalAlpha = Math.min(1, (3 - t) / .3)
      banner()
      ctx.restore()
    }
    words.draw?.(t, still)
  }
}

// A title that can still be read when the cover is one of many small ones. The lists of the
// platforms cut an upright cover to 3:4, so it stays in that part, below the face if there is room.
export async function cover(ctx, id, text) {
  const { width, height } = ctx.canvas, tall = height > width, title = (lookOf(id) || lookOf('pop')).title, style = { ...title, size: title.size * 1.45 }
  await loadFont(style.font)
  if (!text.trim()) return
  const view = small(ctx.canvas), head = headIn(view.data, view.width, view.height), cut = tall ? Math.min(height, width * 4 / 3) : height
  const last = (height + cut) / 2 - cut * .06, from = Math.min(Math.max(head ? (head.chin + .02) * height : 0, height * (tall ? .5 : .55)), last - height * .16)
  ctx.save()
  const k = unit(ctx), { lines, size } = headline(ctx, style, text.trim(), { width: width * .88, height: last - from })
  ctx.restore()
  if (!size) return
  const drawn = sheet(lines, style, size, k), high = drawn.high * lines.length
  lay(ctx, drawn, width / 2, Math.min(last, from + (last - from + high) / 2))
}

// The look as a small picture: the first line of the text on a piece of the film.
export async function sample(canvas, id, text, film) {
  const ctx = canvas.getContext('2d'), { width, height } = canvas, style = (lookOf(id) || elder[id])?.text
  if (film) {
    const part = film.width * .7, high = part * height / width
    ctx.drawImage(film, (film.width - part) / 2, Math.min(film.height * .7 - high / 2, film.height - high), part, high, 0, 0, width, height)
  } else {
    ctx.fillStyle = '#5b5670'
    ctx.fillRect(0, 0, width, height)
  }
  if (!style) return
  await loadFont(style.font)
  const wide = ruler(ctx, style, style.size), [page] = pages(text, wide, style.size, style.size * 5.6), [first] = page?.lines || []
  if (!first) return
  const line = runs(first, accents(text), wide, style.pen ? style.size * .2 : 0), fit = Math.min(1, (width * .86 - 2 * (style.plate?.x || 0)) / line.width), drawn = sheet([line], style, style.size, 1, { fit })
  if (style.lit) drawn.lit = sheet([line], style, style.size, 1, { fit, lit: true })
  lay(ctx, drawn, width / 2, height / 2 + drawn.high / 2, undefined, .5)
}

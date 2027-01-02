// After the export: a cover with a title from the film, the words that go with it, and the way to
// another app. ArtIP publishes nothing by itself.
import { cover, looks, lookOf, sample } from './look.js'
import { firstSentence } from './finish.js'
import { markText, another } from './policy.js'

const fps = 30, spread = [.03, .14, .26, .38, .5, .62, .74, .86, .96]
// Other moments for each time that other pictures are asked for.
const spreadOf = (turn) => turn ? spread.map((x) => +((x + turn * .618) % 1).toFixed(3)).sort((a, b) => a - b) : spread
// The clearest of some pictures, not all from one moment.
async function clearest(kit, frames, signal) {
  const small = document.createElement('canvas'), found = []
  small.width = small.height = 96
  const pen = small.getContext('2d', { willReadFrequently: true })
  for await (const { canvas } of frames) {
    signal.throwIfAborted()
    const side = Math.min(canvas.width, canvas.height) * .56, copy = document.createElement('canvas'), scale = Math.min(1, 1920 / Math.max(canvas.width, canvas.height))
    pen.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) * .4, side, side, 0, 0, 96, 96)
    copy.width = Math.round(canvas.width * scale)
    copy.height = Math.round(canvas.height * scale)
    copy.getContext('2d').drawImage(canvas, 0, 0, copy.width, copy.height)
    found.push({ copy, at: found.length, score: kit.frameQuality(pen.getImageData(0, 0, 96, 96).data, 96, 96) })
  }
  const [best] = found.sort((a, b) => b.score - a.score)
  return Object.assign(found.slice(0, 5).sort((a, b) => a.at - b.at).map((x) => x.copy), { best: best?.copy })
}
// Pictures from the material have neither subtitles nor a mark. The person stands in the room of the film.
// corner is what a cover made from them has to say: whether AI has made the picture or the room, not the voice.
async function fromMaterial(kit, visual, { recipe = {} }, signal, tell, moments) {
  if (recipe.backdrop && !kit.rooms[recipe.backdrop] && !kit.get(recipe.backdrop)) throw Error('背景图片已经删除。')
  const { stills, filmFacts, opening, markedMP4, markedPicture, markWords } = await import('/artip/render.js')
  const scene = recipe.backdrop ? await (await import('/artip/backdrop.js')).scene(kit, recipe, signal, tell) : undefined
  try {
    const image = visual.kind === 'image', made = visual.design || await (image ? markedPicture : markedMP4)(visual.blob), corner = made || scene ? markWords(made, false, scene) : ''
    if (image && scene) return { corner, list: [(await opening(visual, { ...recipe, scene })).canvas] }
    if (image) {
      const bitmap = await createImageBitmap(visual.blob), canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height })
      canvas.getContext('2d').drawImage(bitmap, 0, 0)
      bitmap.close()
      return { corner, list: [canvas] }
    }
    const { seconds } = await filmFacts(visual.blob), long = Math.min(seconds, +recipe.seconds || seconds)
    const shares = moments.map(recipe.cuts ? (x) => { const c = recipe.cuts[Math.floor(x * recipe.cuts.length)]; return (c.start + c.end) / 2 / fps / seconds } : (x) => x * long / seconds)
    return { corner, list: await clearest(kit, stills(visual.blob, [...new Set(shares)].filter((x) => x >= 0 && x < 1).sort((a, b) => a - b), scene, recipe), signal) }
  } finally { scene?.close() }
}
function fill(ctx, picture) {
  const { width, height } = ctx.canvas, scale = Math.max(width / picture.width, height / picture.height), w = picture.width * scale, h = picture.height * scale
  ctx.drawImage(picture, (width - w) / 2, (height - h) * .4, w, h)
}
// The first words of a post: the title, then what is said first.
export function starting(title, script) {
  const said = script.replace(/\s*\n\s*/g, '，').replace(/([。！？!?，、；])，/g, '$1').trim(), rest = said.startsWith(title) ? said.slice(title.length).replace(/^[，。！？!?、\s]+/, '') : said
  const short = [...rest].slice(0, 80).join(''), end = Math.max(...['。', '！', '？', '，'].map((x) => short.lastIndexOf(x)))
  return [title, rest.length > 80 && end > 20 ? short.slice(0, end + 1).replace(/，$/, '。') : short].filter(Boolean).join('\n')
}

export async function open(kit, job) {
  const { el, button, show, body } = kit, control = new AbortController(), { signal } = control, { recipe = {}, script = '' } = job
  const wide = recipe.orientation === 'landscape', canvas = Object.assign(el('canvas', 'cover'), { width: wide ? 1920 : 1080, height: wide ? 1080 : 1920 }), ctx = canvas.getContext('2d')
  const title = Object.assign(el('input'), { maxLength: 24, value: recipe.title || firstSentence(script), placeholder: '封面上的大字，可以不填' })
  const status = el('p', 'tip', '正在从成片里挑画面…'), shots = el('div', 'rail'), styles = el('div', 'rail looks'), words = Object.assign(el('textarea'), { rows: 6, maxLength: 1000, value: starting(recipe.title || firstSentence(script), script) })
  const name = 'ArtIP-' + job.created, film = new File([job.blob], name + '.mp4', { type: 'video/mp4' })
  const remind = Object.assign(el('p', 'tip', '发布到抖音、小红书、视频号时，请勾选“内容由 AI 生成”。'), { hidden: true })
  let picture, look = lookOf(recipe.font) ? recipe.font : 'pop', corner, marked, render, turn = 0, before = words.value, filmByAI, wordsByAI = !!recipe.ai
  const wrote = (text, ai) => {
    before = text
    wordsByAI = ai
    remind.hidden = !filmByAI && !wordsByAI
  }
  status.setAttribute('role', 'status')
  canvas.setAttribute('aria-label', '封面')
  const paint = async () => {
    const now = ++turn, draft = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }), pen = draft.getContext('2d')
    fill(pen, picture)
    await cover(pen, look, title.value).catch((err) => { if (now === turn) kit.error(err) })
    if (corner) render.drawMark(pen, canvas.width, canvas.height, corner)
    if (now === turn) ctx.drawImage(draft, 0, 0)
  }
  const choose = (rail, tile) => { for (const b of rail.children) b.setAttribute('aria-pressed', String(b === tile)) }
  let written = '' // what stands in the pictures already
  const tiles = () => { for (const tile of styles.children) sample(tile.firstChild, tile.look, title.value || '标题', written ? undefined : picture).catch(() => {}) }
  // A moment after the last letter the small covers follow the title, and what the lists say stands below the text.
  const soon = (work) => { let wait; return () => { clearTimeout(wait); wait = setTimeout(work, 400) } }
  const said = el('div'), titled = soon(() => { tiles(); said.replaceChildren(...hints(title.value)) }), worded = soon(() => notes.replaceChildren(...hints(words.value)))
  title.oninput = () => {
    if (picture) paint()
    titled()
  }
  // Both texts go out with the film, so they are looked at like its own: the worst is stopped, the rest is named.
  const allowed = (text, what) => { if (kit.severe(text)) throw Error(what + '包含高风险内容，请先修改' + kit.worst(text)) }
  const hints = (text) => [...new Set(kit.review(text).map((x) => '“' + x.word + '”：' + x.reason + (x.replacement ? '可以改成“' + x.replacement + '”。' : '')))].slice(0, 6).map((x) => el('p', 'riskNote', x))
  const save = button('保存封面', async () => {
    allowed(title.value, '标题')
    const shown = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', .94))
    const url = URL.createObjectURL(marked ? await render.markPicture(shown) : shown), link = kit.download(url, name + '-封面.jpg')
    body.append(link)
    try { link.click() } finally { link.remove() }
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }, 'primary')
  save.disabled = true
  const yes = kit.writer.name && kit.writer.consent(), ask = button('AI 写标题和话题', async () => {
    if (!kit.writer.name) return kit.writer.connect(() => open(kit, job))
    ask.textContent = '正在写…'
    try {
      const { text, risks } = await kit.writer.titles(script, +recipe.seconds || 10, yes, signal)
      if (key !== kit.token) return
      words.value = text
      wrote(text, true)
      notes.replaceChildren(...risks.map((x) => el('p', 'riskNote', x)), ...hints(text))
    } finally { ask.textContent = 'AI 写标题和话题' }
  }, 'accent'), notes = el('div')
  let more
  const others = button('换一批', () => more(), 'accent'), choice = Object.assign(el('div', 'line', el('b', '', '画面'), others), { hidden: true })
  const key = show('封面和发布', canvas, status, choice, shots, el('label', '', '封面标题', title), said, styles, save,
    el('div', 'line', el('b', '', '发布文字'), ask), words, notes, ...(yes ? [yes.node] : []), button('复制文字', async () => {
      allowed(words.value, '发布文字')
      await navigator.clipboard.writeText(wordsByAI ? markText(words.value) : words.value)
      kit.toast(wordsByAI ? '已复制，最后一行写明内容由 AI 生成' : '已复制')
    }), remind,
    ...(navigator.canShare?.({ files: [film] }) ? [button('分享视频到其他应用', () => navigator.share({ files: [film] }).catch((err) => { if (err.name !== 'AbortError') throw Error('没有分享出去，请先下载视频。') }), 'primary')] : []),
    kit.download(kit.src(job), film.name, '下载视频'))
  words.setAttribute('aria-label', '发布文字')
  words.onpaste = (e) => e.stopPropagation() // here a text keeps its mark
  words.oninput = () => {
    wrote(words.value, wordsByAI && !another(before, words.value))
    worded()
  }
  kit.cleanup = () => control.abort()
  try {
    render = await import('/artip/render.js')
    const visual = kit.get(job.visual)
    filmByAI = await render.markedMP4(job.blob)
    const own = (tell, batch = 0) => fromMaterial(kit, visual, job, signal, tell, spreadOf(batch)), finished = (batch = 0) => clearest(kit, render.stills(job.blob, spreadOf(batch)), signal)
    let why = '原素材已经删除。', batch = 0, found = visual && await own((text) => { status.textContent = text }).catch((err) => { why = err.message })
    signal.throwIfAborted()
    const ofFilm = !found?.list.length
    if (ofFilm) {
      // The film has its own mark in the corner.
      found = { list: await finished(), marked: filmByAI }
      written = [recipe.font !== 'off' && '字幕', recipe.title?.trim() && '标题'].filter(Boolean).join('和')
      if (written) title.value = ''
    }
    if (key !== kit.token) return
    if (!found.list.length) throw Error('没有取到画面，请直接下载视频。')
    ;({ corner, marked = !!corner } = found)
    wrote(words.value, wordsByAI)
    const offer = (list) => shots.replaceChildren(...list.map((x) => {
      const small = Object.assign(el('canvas'), { width: wide ? 240 : 135, height: wide ? 135 : 240 }), tile = button(small, () => {
        picture = x
        choose(shots, tile)
        return paint()
      })
      fill(small.getContext('2d'), x)
      tile.setAttribute('aria-pressed', String(x === picture))
      return tile
    }))
    picture = found.list.best || found.list[0]
    offer(found.list)
    choice.hidden = found.list.length < 2
    more = async () => { // the chosen one stays, and stands first
      others.textContent = '正在挑…'
      try {
        const list = ofFilm ? await finished(++batch) : (await own((text) => { others.textContent = text }, ++batch)).list
        if (key === kit.token) offer([picture, ...list])
      } finally { others.textContent = '换一批' }
    }
    await paint()
    if (found.corner === undefined) status.textContent = why + '画面取自成片' + (written ? '，上面已有' + written + '，封面标题先空着。' : '。')
    else status.remove()
    save.disabled = false
    const called = Object.fromEntries(Array.from(document.getElementById('font').options, (x) => [x.value, x.text]))
    for (const { id } of looks) {
      const small = Object.assign(el('canvas'), { width: 300, height: 180 }), tile = button(small, () => {
        look = id
        choose(styles, tile)
        return paint()
      })
      tile.append(called[id])
      tile.setAttribute('aria-pressed', String(id === look))
      tile.look = id
      styles.append(tile)
    }
    tiles()
  } catch (err) {
    if (key !== kit.token) return
    status.remove()
    throw err
  }
}

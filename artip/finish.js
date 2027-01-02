// The step 成片 before the export: the first picture of the film as it will be, the looks to
// choose from, the title and the music. Whatever is tapped is seen in the picture at once.
import { sample, drawCovered } from './look.js'
import { loops, tuneOf, checkTune } from './music.js'
import { trouble } from './trouble.js'

const $ = (id) => document.getElementById(id), kinds = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac' }
let kit, first, turn = 0, seen = '', stop

export async function show(tools) {
  if (!kit) begin(tools)
  stop?.()
  tunes()
  await refresh()
  const row = $('looks'), chosen = row.querySelector('[aria-pressed=true]')
  if (chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2
}
function begin(tools) {
  kit = tools
  for (const id of ['place', 'title', 'titleTime', 'orientation', 'covered']) $(id).addEventListener('input', refresh)
  $('looks').append(...Array.from($('font').options, (x) => {
    const picture = Object.assign(document.createElement('canvas'), { width: 300, height: 180 }), tile = kit.el('button', '', picture, x.text)
    tile.dataset.look = x.value
    tile.onclick = () => put('font', x.value)
    return tile
  }))
  $('titleFrom').onclick = () => {
    const text = firstSentence(kit.draft().script)
    if (text) put('title', text)
    else kit.toast('请先在第一步填写文案')
  }
  $('musicAdd').append(kit.picker('+ 导入音乐', 'audio/*,.mp3,.m4a,.wav,.aac', false, (file) => kit.withRole(() => bring(file))))
  $('music').addEventListener('input', summary)
  $('loudness').addEventListener('input', () => { stop?.(); trial() })
}
// Changes a setting as if somebody had typed it.
function put(id, value) {
  $(id).value = value
  $(id).dispatchEvent(new Event('input'))
  if (id === 'font') kit.draft().script.trim() ? refresh() : summary()
}
// The summary before the export names the music, and without a text what the film consists of.
const summary = () => kit.setStage(3, false)
// A greeting and a name come first in most texts and say nothing as a title.
const greeting = /^(?:(?:大家|各位|(?:各位)?(?:朋友|家人|老铁|姐妹|宝子|同学|家长|老师|老板)们?|[你您]们?)(?:早上|上午|中午|下午|晚上)?好[呀啊哇]?|哈喽|嗨|hello|hi|欢迎(?:来到|光临)[^，,。！？!?\n]*|我(?:是|叫)(?![一个做])[^，,。！？!?\n]{1,6})(?=[，,。！？!?、\s]|$|我[是叫]|欢迎)[，,。！？!?、\s]*/iu
export function firstSentence(text) {
  let rest = text.trim()
  for (let next; (next = rest.replace(greeting, '').trim()) && next !== rest;) rest = next
  const [line = ''] = /[^。！？!?；;\n]+[！？!?]?/u.exec(rest) || [], letters = Array.from(line.trim())
  if (letters.length <= 24) return letters.join('')
  const short = letters.slice(0, 24).join(''), comma = Math.max(...['，', '、', ',', '：'].map((x) => short.lastIndexOf(x)))
  return comma > 3 ? short.slice(0, comma) : short
}

// ---- the picture
async function refresh() {
  const now = ++turn, d = kit.draft(), visual = kit.get(d.visual), box = $('shown'), text = d.script.trim() || '字幕会显示在这里'
  box.classList.toggle('wide', d.orientation === 'landscape')
  for (const tile of $('looks').children) {
    tile.hidden = tile.dataset.look !== d.font && !!$('font').querySelector('option[value="' + tile.dataset.look + '"][data-old]')
    tile.setAttribute('aria-pressed', tile.dataset.look === d.font)
  }
  let note = advice(d.title)
  try {
    if (visual) {
      const { opening, preview } = await import('/artip/render.js'), key = [visual.id, d.orientation, d.backdrop, ...(d.backdrop ? [d.seconds, JSON.stringify(d.cuts)] : [d.cuts?.[0]?.start])].join()
      // Several changes may wait for the same first picture. It is made once.
      if (first?.key !== key) {
        const mine = first = { key }, make = async () => {
          const scene = d.backdrop && await behind(d, now)
          return Object.assign(mine, await opening(visual, { ...d, scene }).finally(() => scene?.close()))
        }
        mine.made = make().finally(() => { if (first === mine && !mine.canvas) first = null })
      }
      const made = await first.made
      if (now !== turn) return
      const draw = (more) => preview(visual, { ...d, scene: !!d.backdrop, script: text, audio: soundOf(d, visual), song: kit.get(d.music), ...more }, { ...made, canvas: copy(made.canvas) })
      // Words that do not fit are told below the picture, which then goes without them.
      const canvas = await draw().catch((err) => { note = trouble(err); return draw({ font: 'off', title: '' }) })
      if (now !== turn) return
      if ($('covered').checked) drawCovered(canvas.getContext('2d'))
      const old = box.querySelector('canvas')
      box.replaceChildren(canvas)
      if (old) old.width = old.height = 0 // Safari counts what is not shown any more
    } else {
      first = null
      box.replaceChildren('请先在第二步选择画面')
    }
  } catch (err) {
    if (now !== turn) return
    note = trouble(err)
    box.replaceChildren('暂时无法显示') // never the picture of something else
  }
  $('shownNote').hidden = !note
  $('shownNote').textContent = note
  await tiles(text)
}
// The room behind the person takes some seconds, the first time longer, so the picture says so.
async function behind(d, now) {
  const { scene } = await import('./backdrop.js'), box = $('shown')
  return scene(kit, d, new AbortController().signal, (text) => { if (now === turn && !box.querySelector('canvas')) box.replaceChildren(text) })
}
// A title is held to the rules for the text. The export stops at what must not be published.
function advice(title) {
  const hits = kit.review(title), hit = hits.find((x) => x.blocked) || hits[0]
  if (hit?.blocked || kit.severe(title)) return '标题包含高风险内容，请先修改。'
  return hit ? '标题里的“' + hit.word + '”：' + hit.reason : ''
}
const soundOf = (d, visual) => d.speaker === 'original' ? visual : kit.get(d.speaker)
function copy(canvas) {
  const twin = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height })
  twin.getContext('2d').drawImage(canvas, 0, 0)
  return twin
}
// The small pictures only change with the first words and with the film behind them. They are
// drawn side by side, so that none waits for a font that only another one needs.
async function tiles(text) {
  const key = text.slice(0, 40) + first?.key
  if (seen === key) return
  seen = key
  await Promise.all(Array.from($('looks').children, (tile) => sample(tile.querySelector('canvas'), tile.dataset.look, text, first?.canvas)
    .catch(() => { seen = '' }))) // tried again at the next change
}
// A film that is played or shown large, with a switch for what the platforms cover. The grey
// areas lie over it on the page and never get into the film.
export function framed({ el }, media, tall) {
  const covers = Object.assign(el('canvas', 'covers'), { width: tall ? 1080 : 1920, height: tall ? 1920 : 1080, hidden: true }), box = Object.assign(el('input'), { type: 'checkbox' })
  drawCovered(covers.getContext('2d'))
  covers.setAttribute('aria-hidden', 'true')
  box.onchange = () => { covers.hidden = !box.checked }
  box.checked = $('covered').checked
  box.onchange()
  return [el('div', 'framed', media, covers), el('label', 'consent', box, '显示平台按钮会挡住的地方')]
}

// ---- the music
function tunes() {
  const d = kit.draft(), own = kit.assets('music'), group = (label, rows) => {
    const list = Object.assign(document.createElement('optgroup'), { label })
    list.append(...rows.map(([value, name]) => new Option(name, value)))
    return list
  }
  $('music').replaceChildren(new Option('不加配乐', ''), ...(own.length ? [group('导入的音乐', own.map((x) => [x.id, x.name]))] : []), group('自带的音乐', loops.map((x) => ['loop:' + x.id, x.name])))
  $('music').value = d.music
  if ($('music').selectedIndex < 0) {
    $('music').value = d.music = ''
    kit.toast('选用的配乐已不在素材里，已改为不加配乐')
  }
  trial()
}
async function bring(file) {
  const kind = file.type.startsWith('audio/') ? file.type : kinds[/\.(\w+)$/.exec(file.name)?.[1]?.toLowerCase()], role = kit.active, d = kit.draft()
  if (!kind) throw Error('请选择 mp3、m4a、wav 或 aac 音乐文件。')
  await checkTune(file)
  const made = await (await import('/artip/render.js')).markedSound(file)
  const item = { id: kit.uid(), role, kind: 'music', name: file.name, created: Date.now(), blob: file.type === kind ? file : new File([file], file.name, { type: kind }), ...(made ? { design: true } : {}) }
  await kit.save(item)
  d.music = item.id
  kit.draw()
  kit.toast(made ? '已保存。这是 AI 生成的音乐，用它导出的成片会写明' : '音乐已保存到本机')
}
// The sound of the film as it will be, without waiting for its pictures.
function trial() {
  const chosen = $('music').value, player = document.createElement('audio')
  let address
  $('loudness').disabled = !chosen
  $('recap').querySelector('.tune')?.remove()
  if (chosen) $('recap').querySelector('small')?.append(kit.el('span', 'tune', ' · 配乐 ' + (kit.get(chosen) || loops.find((x) => 'loop:' + x.id === chosen)).name))
  $('musicTry').replaceChildren(...(chosen ? [kit.button('试听效果', async () => {
    const d = kit.draft(), visual = kit.get(d.visual), audio = d.speaker === 'mute' ? null : soundOf(d, visual), issue = kit.voiceIssue(d, audio)
    if (!visual) throw Error('请先选择形象或视频')
    if (issue) throw Error(issue)
    const { render } = await import('/artip/render.js')
    const { master } = await render({ visual, audio, wave: kit.wave, seconds: +d.seconds, portrait: true, script: d.script.trim(), font: 'off', cuts: d.cuts, tune: await tuneOf(kit.get(chosen) || chosen, d.loudness), listen: true, signal: new AbortController().signal })
    if (!player.isConnected) return
    if (address) URL.revokeObjectURL(address)
    player.src = address = URL.createObjectURL(master)
    player.hidden = false
    await player.play().catch(() => {}) // some browsers want a second tap
  }), player] : []))
  player.controls = player.hidden = true
  player.controlsList?.add('nodownload') // the voice may be one by AI
  stop = () => {
    player.pause()
    if (address) URL.revokeObjectURL(address)
  }
}

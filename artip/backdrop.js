// The card 换背景 in the step 镜头, and the room behind the person for an export. The choice
// belongs to the draft: the name of a room, or the id of a picture of one's own.
import { kept } from './load.js'
import { openScene, cover } from './cutout.js'
import { unreadable } from './trouble.js'

// Where the person stands depends on the part of the film that is shown, not on the room.
const film = (d) => JSON.stringify([d.visual, d.orientation, d.seconds, d.cuts?.map(({ start, end }) => [start, end])])
const wide = (d) => d.orientation === 'landscape'
async function room(kit, d) {
  let blob = kit.get(d.backdrop)?.blob
  if (!blob) {
    const res = await fetch('/artip/rooms/' + d.backdrop + (wide(d) ? '-wide' : '') + '.jpg').catch(() => null)
    if (!res?.ok) throw Error('场景图片没有载入，请检查网络后重试。')
    blob = await res.blob()
  }
  const picture = await createImageBitmap(blob)
  try { return cover(picture, wide(d) ? 1920 : 1080, wide(d) ? 1080 : 1920) }
  finally { picture.close() }
}
async function set(kit, d, signal, tell) {
  tell('正在准备换背景…')
  const behind = await room(kit, d)
  signal.throwIfAborted()
  return openScene(behind, film(d), signal, (share) => tell(share < 1 ? '首次使用，正在下载换背景组件 ' + Math.floor(share * 100) + '%' : '正在准备换背景…', share))
}

// work is a look that is being made, shown the last one that was finished.
let work, shown, ready = false, drawn
// The room for a preview or an export. A look that is still being made gives way.
export function scene(...of) {
  work?.stop.abort()
  work = null
  return set(...of)
}
async function look(kit) {
  const d = kit.draft(), visual = kit.get(d.visual), stop = new AbortController(), key = film(d) + d.backdrop
  if (work?.key === key) return
  work?.stop.abort()
  const mine = work = { key, stop, line: kit.el('p', 'meta'), bar: kit.el('progress') }
  mine.line.setAttribute('role', 'status')
  open(kit)
  try {
    const { preview } = await import('/artip/render.js')
    const behind = await set(kit, d, stop.signal, (text, share) => {
      mine.line.textContent = text
      if (share < 1) mine.bar.value = share
      else mine.bar.removeAttribute('value')
    })
    const canvas = await preview(visual, { ...d, title: '', seconds: Math.max(1, Math.min(60, +d.seconds || 10)), font: 'off', scene: behind }).finally(() => behind.close())
    if (work === mine) shown = { key, canvas }
  } catch (err) {
    if (work !== mine) return
    // What did not work is not left behind as a choice that stops the export later. But when
    // something else needed the memory, the choice stays and the look can be asked for again.
    const gone = err.name === 'AbortError'
    if (!gone || stop.signal.aborted) delete d.backdrop
    if (!gone) kit.error(err)
  } finally {
    if (work === mine) {
      work = null
      kit.creation()
    }
  }
}
// A picture of one's own is kept with the role, no larger than a film needs it.
async function keep(kit, file) {
  const role = kit.active, picture = await createImageBitmap(file).catch(() => { throw Error(unreadable('image', file.name)) })
  const share = Math.min(1, 1920 / Math.min(picture.width, picture.height), 4096 / Math.max(picture.width, picture.height))
  const canvas = new OffscreenCanvas(Math.round(picture.width * share), Math.round(picture.height * share)), ctx = canvas.getContext('2d', { alpha: false })
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const { markedPicture, markPicture } = await import('/artip/render.js'), made = await markedPicture(file) // drawing it anew takes the mark of AI away
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: .9 }), id = kit.uid()
  await kit.save({ id, role, kind: 'image', backdrop: true, ...(made ? { design: true } : {}), name: '背景-' + file.name.replace(/\.[^.]*$/, '') + '.jpg', created: Date.now(), blob: made ? await markPicture(blob) : blob })
  return id
}

export function open(kit) {
  const { el, button } = kit, card = document.getElementById('backdrop'), d = kit.draft(), visual = kit.get(d.visual)
  card.hidden = !!window.ArtIPSpeech || !visual || (visual.kind === 'video' && !!visual.design)
  const key = card.hidden ? '' : film(d) + (d.backdrop || '')
  if (work && work.key !== key) {
    work.stop.abort()
    work = null
  }
  if (card.hidden) return
  kept('person').then((yes) => {
    if (yes === ready) return
    ready = yes
    open(kit)
  })
  const own = kit.backdrops(), state = JSON.stringify([key, own.map((x) => x.id), !!work, shown?.key, ready])
  if (state === drawn && card.firstChild) return reveal(card)
  drawn = state
  // A work that is opened again brings another draft with the same settings, for which nothing is drawn anew.
  const choose = (id, d = kit.draft()) => {
    if (id) d.backdrop = id
    else delete d.backdrop
    kit.creation()
    if (id && kit.draft() === d) look(kit)
  }
  const choice = (id, name, picture) => {
    const b = button(picture, () => choose(id), 'pic')
    b.append(el('small', '', name))
    b.setAttribute('aria-pressed', (d.backdrop || '') === id)
    return b
  }
  const picture = (src) => Object.assign(el('img'), { src, alt: '', loading: 'lazy' })
  const rail = el('div', 'rail', choice('', '原背景', kit.icon('image')),
    ...Object.entries(kit.rooms).map(([id, name]) => choice(id, name, picture('/artip/rooms/' + id + '.jpg'))),
    ...own.map((x) => choice(x.id, '自己的图片', picture(kit.src(x)))),
    kit.picker('+ 自己的图片', 'image/*', false, async (file) => {
      const d = kit.draft()
      choose(await keep(kit, file), d)
    }))
  const known = shown?.key === key && d.backdrop
  card.replaceChildren(el('div', 'line', el('b', '', '换背景'), el('small', '', '人物不变，换一个场景')), rail,
    ...(work ? [work.line, work.bar, button('取消', () => work?.stop.abort())]
      : known ? [shown.canvas, el('p', 'meta', '成片的第一幅画面，左上角带 AI 标识。')]
        : d.backdrop ? [button('看效果', () => look(kit))] : []),
    ...(ready ? [] : [el('p', 'meta', '首次使用需下载约 20 MB，之后一般不用再下载。')]),
    ...(known || work ? [] : [el('p', 'meta', '换背景在这台设备上完成，画面不会上传。人物清楚、光线均匀时效果最好，手里和桌上的东西可能不完整。')]))
  rail.scrollLeft = card.dataset.left || 0
  rail.onscroll = () => { card.dataset.left = rail.scrollLeft }
  reveal(card)
}
// The row shows what is chosen. The page itself stays where it is.
function reveal(card) {
  const chosen = card.querySelector('[aria-pressed=true]'), rail = chosen.parentElement
  const it = chosen.getBoundingClientRect(), row = rail.getBoundingClientRect()
  if (it.left < row.left) rail.scrollLeft += it.left - row.left
  else if (it.right > row.right) rail.scrollLeft += it.right - row.right
}

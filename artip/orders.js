// Films that are made with the key of a visitor are ordered, followed and fetched here. An order is
// written down before it is sent: for which piece of which film, to which account, when and for what
// price. The number of its task is added when the answer comes. So a broken line, a closed sheet or a
// page that is loaded again lose nothing, and nothing is paid twice. The films stand in the list that
// app.js keeps. What a piece is made from, and its clip when it is finished, lie beside the library
// until the film is saved.
import { startTalk, startFilm, findFilm, filmState, fetchFilm, passing, services, settled, yuan } from './services.js'

// ---- the place beside the library. Nothing in it is shown there or goes into a backup.
let base
const opened = () => base ||= new Promise((resolve, reject) => {
  const q = indexedDB.open('ArtIP-orders', 1)
  q.onupgradeneeded = () => q.result.createObjectStore('goods', { keyPath: 'id' })
  q.onsuccess = () => {
    q.result.onversionchange = () => { q.result.close(); base = null }
    resolve(q.result)
  }
  q.onerror = () => { base = null; reject(q.error) }
})
const inside = async (mode, run) => {
  const t = (await opened()).transaction('goods', mode), q = run(t.objectStore('goods'))
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve(q?.result)
    t.onabort = () => reject(t.error)
  })
}
export const stock = {
  put: (x) => inside('readwrite', (s) => s.put({ created: Date.now(), ...x })).catch(() => { throw Error('浏览器的存储空间不够。请先备份并释放空间，再试一次。') }),
  get: (id) => inside('readonly', (s) => s.get(id)).catch(() => undefined),
  drop: (ids) => inside('readwrite', (s) => { for (const id of ids) s.delete(id) }).catch(() => {}),
  clear: () => inside('readwrite', (s) => s.clear()).catch(() => {}),
}
// What nobody has come back for goes after a week. A clip that was paid stays as long as its film stands in the list.
export async function tidy(kit) {
  const used = kit.tasks.list().flatMap((x) => x.pieces?.map((p) => place(p.key)) || [])
  await stock.drop((await inside('readonly', (s) => s.getAll())).filter((x) => x.created < Date.now() - 7 * 86400000 && !used.includes(x.id)).map((x) => x.id))
}

// ---- the list
const place = (key) => 'order:' + key
// A row of an earlier version has only the numbers.
const whole = (x) => x && (x.pieces?.[0]?.key ? x : { ...x, pieces: (x.pieces || [x]).map((p) => ({ key: p.id, id: p.id, seconds: +p.seconds, parts: p.parts, sent: x.created })) })
const filmOf = (kit, id) => whole(kit.tasks.list().find((x) => x.id === id && !x.saved))
const elsewhere = '这段视频已经在另一个窗口里保存或移除'
const over = (kit) => {
  kit.close()
  kit.toast(elsewhere)
}
const full = '浏览器存不下任务记录，为免付了费却找不回来，没有提交。请先备份并释放空间，再试一次。'
const keep = (kit, change, why = full) => {
  try { kit.tasks.keep(change) } catch { throw Error(why) }
}
// Two films may share a piece, so what happens to it is noted for both.
const note = (kit, key, more, why = '浏览器的存储空间不够，记不下进度。请先备份并释放空间，再重新查询。') =>
  keep(kit, (rows) => rows.map((x) => !x.own || x.saved ? x : { ...x, pieces: whole(x).pieces.map((p) => p.key === key ? { ...p, ...more } : p) }), why)
// kept: its clip is here. made: it has a number. lost: it was sent, and no number came. open: nothing
// is at work for it.
const state = (x) => x.kept ? 'kept' : x.id ? 'made' : x.sent ? 'lost' : 'open'
const running = new Map() // the films that this window is ordering, and what is said about each
export const busy = (id) => running.has(id)
// The piece that was ordered before for the same voice, picture and words, and its film.
export function find(kit, key) {
  for (const film of kit.tasks.list()) {
    const piece = film.pieces?.find((x) => x.key === key)
    if (piece && (state(piece) !== 'open' || busy(film.id))) return { film, piece }
  }
}
// Writes a film down with what its pieces are made from. A piece that was paid before comes along with
// its number or its clip, and the film that it was ordered for goes, unless more was paid for that one.
export async function begin(kit, film, goods) {
  const went = []
  for (const [i, { key }] of film.pieces.entries()) if (!find(kit, key)) await stock.put({ ...goods[i], id: place(key) })
  keep(kit, (rows) => { // looked up only now, because another window may have ordered a piece meanwhile
    const pieces = film.pieces.map((x) => find(kit, x.key)?.piece || x), keys = pieces.map((x) => x.key)
    return [{ ...film, pieces }, ...rows.filter((x) => {
      const paid = (x.pieces || []).filter((p) => p.key && state(p) !== 'open'), over = !busy(x.id) && paid.length > 0 && paid.every((p) => keys.includes(p.key))
      if (over) went.push(...x.pieces.map((p) => p.key).filter((k) => !keys.includes(k)))
      return !over
    })]
  })
  await stock.drop(went.map(place))
}
// The film leaves the list. rest is what stays in its place.
export async function drop(kit, id, rest = []) {
  const keys = filmOf(kit, id)?.pieces.map((x) => x.key) || []
  kit.tasks.keep((rows) => rows.flatMap((x) => x.id === id ? rest : [x]))
  const used = kit.tasks.list().flatMap((x) => x.pieces?.map((p) => p.key) || [])
  await stock.drop(keys.filter((x) => !used.includes(x)).map(place))
}

// ---- ordering
const makers = {
  // The service keeps the voice for a day. Later it is sent along.
  talk: (conn, { voice: { sound, url, at }, scene: { picture }, words, size, seconds }, more) => startTalk(conn, { picture, sound, url: Date.now() - at < 20 * 3600000 ? url : '', seconds, words, size, ...more }),
  film: (conn, { words, shape, seconds, size, picture }, more) => startFilm(conn, { words, shape, seconds, size, picture, ...more }),
}
const numbers = (kit) => kit.tasks.list().flatMap((x) => x.pieces?.map((p) => p.id) || [x.id]).filter(Boolean)
const gone = (film) => film.talk ? '做这段视频用的声音和画面已经不在这个浏览器里。要再做一次，请从“AI 口播”重新开始。' : '这段视频的描述已经不在这个浏览器里。要再做一次，请从“AI 生成视频”重新写。'
async function order(kit, film, piece, say) {
  const conn = kit.own, put = (more) => note(kit, piece.key, more)
  let sent = false
  try {
    const goods = await stock.get(place(piece.key))
    if (!goods?.how) throw Error(gone(film))
    if (conn?.service !== film.own) throw Error('请先重新连接' + services[film.own].name + '，再来提交。')
    const { id } = await makers[goods.how](conn, goods, { known: numbers(kit), looking: () => say('没有收到回答，正在任务列表里查找…'),
      sending() { note(kit, piece.key, { sent: Date.now(), root: conn.root, why: '', failed: false }, full); sent = true } })
    put({ id })
  } catch (err) {
    // Only an unclear answer leaves it open whether something is at work.
    const open = sent && (!err.kind || err.kind === 'unclear')
    try { put(open ? { why: err.message } : { sent: 0, why: err.message, failed: true }) } catch { /* the list is full, and the sheet says err */ }
    return err
  }
}
// The pieces that have no number, one after the other. The first refusal ends it: what comes behind
// it would be refused as well, or be paid in vain.
async function orderAll(kit, id, run) {
  const say = (text) => { run.text = text; run.tell?.(text) }, keys = (filmOf(kit, id)?.pieces || []).map((x) => x.key)
  for (const [i, key] of keys.entries()) for (let n = 1; ; n++) {
    const film = filmOf(kit, id), piece = film?.pieces.find((x) => x.key === key)
    if (!piece || state(piece) !== 'open') break
    say(keys.length > 1 ? '正在提交第 ' + (i + 1) + ' 段，共 ' + keys.length + ' 段…' : '正在提交…')
    const err = await order(kit, film, piece, say)
    if (!err) break
    // The free queue of Agnes can stay full for hours. Nothing is created then, so the order is given
    // again with growing pauses, as long as somebody has its sheet open.
    if (err.kind !== 'busy' || film.own !== 'agnes') return err
    const end = Date.now() + Math.min(30 * 2 ** (n - 1), 600) * 1000
    run.idle = true // closing the sheet ends it
    for (let left; run.tell && (left = Math.ceil((end - Date.now()) / 1000)) > 0;) {
      say(err.message.replace('，请稍后再试', '') + '已尝试 ' + n + ' 次，' + (left > 90 ? Math.ceil(left / 60) + ' 分钟' : left + ' 秒') + '后自动重试。关闭窗口即停止。')
      await new Promise((next) => setTimeout(next, 1000))
    }
    if (!run.tell) return err
    run.idle = false
  }
}
// Nothing is ordered at the same time in two windows. Speaking films may share a piece.
const alone = (film, work) => globalThis.navigator?.locks ? navigator.locks.request('artip-order-' + (film.talk ? 'talk' : film.id), work) : work()
export const stay = (e) => e.preventDefault()
// Orders what these films still need, also when nobody looks any more. When one of them is refused for
// a reason that is not its own, the next ones are not tried.
export function send(kit, ids) {
  let before = Promise.resolve()
  for (const id of ids) if (!busy(id)) {
    const run = { text: '正在提交…', tell: null }
    running.set(id, run)
    globalThis.addEventListener?.('beforeunload', stay)
    run.done = before = before.then((err) => {
      const film = filmOf(kit, id)
      return err && !['content', 'refused'].includes(err.kind) ? err : film && alone(film, () => orderAll(kit, id, run))
    }).catch((err) => err).finally(() => {
      running.delete(id)
      if (!running.size) globalThis.removeEventListener?.('beforeunload', stay)
      kit.tasks.changed()
      const all = ids.flatMap((x) => filmOf(kit, x)?.pieces || [])
      if (!run.tell && all.length && ids.at(-1) === id) kit.toast(all.every((p) => p.id) ? '已经提交，可以从“AI 生成视频”查看进度' : '提交没有全部完成，请从“AI 生成视频”点开查看')
    })
  }
}
// Looks for the task of an order whose number never came.
async function look(kit, film, piece) {
  if (film.own !== 'bailian') return { why: piece.why || '提交时网页关闭了，不知道有没有开始生成。现在免费，可以重新提交。', looked: true } // it has no list
  const { words } = await stock.get(place(piece.key)) || {}
  try { return { id: await findFilm(account(kit, film, piece), { model: film.model, words, sent: piece.sent, known: numbers(kit) }, [0, 4, 8]), why: '' } }
  catch (err) {
    const early = err.read && Date.now() - piece.sent < settled
    return { why: early ? '任务列表里还没有这段视频。它可能过几分钟才出现，请先不要重新提交，稍后再查一次。' : err.message, looked: !!err.read && !early }
  }
}

// ---- one line about a film for the page 作品
export async function glance(kit, id) {
  const film = filmOf(kit, id), all = film.pieces, which = (x) => all.filter((p) => state(p) === x)
  if (busy(id)) return running.get(id).text
  if (all.some((x) => x.failed)) return '没有拿到视频，点开看原因'
  if (which('lost').length) return '没有收到任务编号，点开查看'
  if (which('open').length) return '还没有' + (which('open').length < all.length ? '全部' : '') + '提交，点开继续'
  const states = await Promise.all(which('made').map((x) => filmState(account(kit, film, x), { id: x.id, model: film.model, created: x.sent || film.created })))
  if (states.some((x) => x.state === 'failed')) return '没有拿到视频，点开看原因'
  const done = which('kept').length + states.filter((x) => x.state === 'done').length
  return done === all.length ? '已经生成好，点开取回并保存' : '生成中' + (all.length > 1 ? '，' + all.length + ' 段里完成了 ' + done + ' 段' : '')
}
function account(kit, film, piece) {
  const conn = kit.own, name = services[film.own].name
  if (conn?.service !== film.own) throw Error('这段视频是用' + name + '提交的。请先重新连接它，再回来查看。')
  if (piece.root && piece.root !== conn.root) throw Error('这段视频是用另一个' + name + '账号提交的。请先连接那个账号，再回来查看。')
  return conn
}

// ---- the sheet of one film
export function watch(kit, id) {
  const { el, button } = kit, control = new AbortController(), { signal } = control
  let film = filmOf(kit, id)
  if (!film) return over(kit)
  if (film.role && film.role !== kit.active && kit.get(film.role)) kit.turn(film.role)
  const { name } = services[film.own], total = film.pieces.length, nth = (x) => total > 1 ? '第 ' + (film.pieces.findIndex((p) => p.key === x.key) + 1) + ' 段' : ''
  const status = el('p', 'tip', '正在查询任务…'), progress = el('progress'), ways = el('div'), later = el('p', 'meta')
  const hint = (there) => { later.textContent = '可以关闭窗口，稍后从“AI 生成视频”继续查看。' + (there && film.own === 'bailian' ? '请在提交后 24 小时内取回，之后会失效。' : '') }
  const waits = () => !!running.get(id)?.idle, sends = () => busy(id) && !waits()
  const tell = (text) => {
    status.textContent = text
    later.hidden = waits()
  }
  const bare = new Set() // the pieces that nobody can order again, because what they are made from is not here
  hint(true)
  status.setAttribute('role', 'status')
  const key = kit.show('AI 视频任务', status, progress, ...(film.advice ? [el('p', 'riskNote', film.advice)] : []), el('p', 'meta', [film.note, film.model, film.seconds + ' 秒'].join(' · ')), ways,
    later, button('返回', () => kit.start('film')), button('移除任务记录', () => {
      if (sends()) throw Error('正在提交，请等提交完再移除。')
      kit.ask('移除任务记录', '只移除这里的记录和已经取回的片段。' + name + '上的任务不会取消，之后也不能再从这里取回视频。', async () => {
        await drop(kit, id)
        kit.close()
      })
    }, 'danger'))
  kit.cleanup = () => {
    control.abort()
    if (sends()) kit.toast('窗口关了，提交还在继续。可以从“AI 生成视频”查看')
  }
  const now = () => {
    const x = filmOf(kit, id)
    if (!x) throw Error(elsewhere)
    film = x
    return film.pieces
  }
  const put = (piece, more) => note(kit, piece.key, more)
  // Asks until the clip is finished. A weak line or a busy service is no end.
  const follow = async (piece, task, i) => {
    for (;;) {
      let pause = 10000 // free accounts of Agnes have 20 requests a minute in all
      now()
      try {
        const { state, share = 0, url, reason } = await filmState(account(kit, film, piece), task, signal), waited = Math.floor((Date.now() - task.created) / 60000)
        if (state === 'done') return url
        if (state === 'failed') throw Object.assign(Error(reason), { final: true })
        if (state === 'working') progress.value = (i + share) / total
        tell((total > 1 ? nth(piece) + '，共 ' + total + ' 段 · ' : '') + (state === 'working' ? '生成中' + (share ? ' ' + Math.round(share * 100) + '%' : '') : '排队中') + (waited ? ' · 已等待 ' + waited + ' 分钟' : ''))
      } catch (err) {
        if (!passing(err)) throw err
        tell(err.message + '稍后自动重新查询。')
        pause = 15000
      }
      await kit.pause(pause, signal)
    }
  }
  const store = async (piece, clip) => {
    await stock.put({ ...await stock.get(place(piece.key)), id: place(piece.key), clip })
    put(piece, { kept: true, why: '', address: '' })
  }
  const take = async (piece, i) => {
    const task = { id: piece.id, model: film.model, created: piece.sent || film.created }
    let address
    try {
      address = await follow(piece, task, i)
      tell('正在取回' + (nth(piece) || '视频') + '并核对文件…')
      await store(piece, await kit.labelled(await fetchFilm(account(kit, film, piece), task, address, signal), signal))
    } catch (err) {
      signal.throwIfAborted()
      // A clip that failed costs nothing, and its piece can be ordered again.
      put(piece, err.final ? { id: '', address: '', sent: 0, failed: true, why: err.message } : { why: err.message, address: err.kind !== 'expired' && address || '' })
    }
  }
  // Brings every piece as far as it can get. What goes wrong with one does not stop the others.
  const bring = async () => {
    const run = running.get(id)
    if (run) {
      run.tell = tell
      tell(run.text)
      signal.addEventListener('abort', () => { if (run.tell === tell) run.tell = null }, { once: true })
      const err = await run.done
      signal.throwIfAborted()
      if (err && !now().some((x) => x.why)) kit.error(err) // the list was full, or another film was refused before this one
    } else await alone(film, () => {}) // another window may be ordering it
    signal.throwIfAborted()
    for (const piece of now()) {
      const here = await stock.get(place(piece.key))
      if (piece.kept && !here?.clip) put(piece, { kept: false })
      if (!here?.how) bare.add(piece.key)
      if (state(piece) === 'lost') {
        tell('正在任务列表里查找没有收到编号的任务…')
        put(piece, await look(kit, film, piece))
      }
      signal.throwIfAborted()
    }
    for (const [i, piece] of now().entries()) if (state(piece) === 'made') await take(piece, i)
    const has = (x) => now().some((p) => state(p) === x)
    hint(has('made') || has('lost'))
    if (film.pieces.every((x) => x.kept)) return finish()
    // The import of a film takes one that is saved by hand for made by AI as long as one is waited for.
    if (total === 1 && film.pieces[0].address) keep(kit, (rows) => rows.map((x) => x.id === id ? { ...x, byHand: true } : x))
    progress.remove()
    const kept = film.pieces.filter((x) => x.kept)
    tell(kept.length ? '已经取回第 ' + kept.map((x) => film.pieces.indexOf(x) + 1).join('、') + ' 段，保存在这个浏览器里，不用再付费。' : film.pieces.some((x) => x.address) ? '视频已经生成好。'
      : has('made') ? '没有取得视频，任务记录仍保留。' : has('lost') ? '还不确定这段视频有没有提交成功。' : '还没有拿到视频。')
    ways.replaceChildren(...needs())
  }
  const clipOf = async (piece) => (await stock.get(place(piece.key))).clip
  const finish = async () => {
    const clips = await Promise.all(film.pieces.map(clipOf))
    const spoken = (starts) => film.pieces.flatMap((x, i) => (x.parts || []).map((p) => ({ text: p.text, start: +(p.start + starts[i]).toFixed(2) })))
    if (total === 1) return kit.inspect({ ...film, parts: spoken([0]) }, clips[0], null, null, ...again(film.pieces[0]))
    tell('正在把 ' + total + ' 段接成一条…')
    progress.removeAttribute('value')
    let joined
    try { joined = await (await import('/artip/render.js')).joinClips(clips.map((x) => x.blob), signal) } catch (err) {
      signal.throwIfAborted()
      progress.remove()
      tell('每一段都已经取回，但没有接成一条。点开一段，可以保存到文件，也可以再做一次。')
      const silent = film.pieces.filter((x, i) => !clips[i].sound), sizes = clips.map((x) => x.width + ' × ' + x.height)
      ways.replaceChildren(el('p', 'riskNote', silent.length && silent.length < total ? silent.map(nth).join('、') + '没有声音，和其他段接不起来。'
        : new Set(sizes).size > 1 ? '画面的大小不一样，接不起来：' + film.pieces.map((x, i) => nth(x) + ' ' + sizes[i]).join('，') + '。' : err.message), ...film.pieces.map((x) => button('看' + nth(x), () => see(x))))
      return
    }
    kit.inspect({ ...film, parts: spoken(joined.starts) }, null, joined, null, ...film.pieces.map((x) => button('看' + nth(x), () => see(x))))
  }
  const price = (list) => '（' + yuan(list.reduce((n, x) => n + (x.price || 0), 0)) + '）'
  // Another take of one piece. The film as it is stays in the list.
  const again = (piece) => bare.has(piece.key) ? [] : [button((nth(piece) || '不满意，') + '再做一次' + price([piece]), async () => {
    const { clip, ...goods } = await stock.get(place(piece.key)) || {}, fresh = { key: kit.uid(), seconds: piece.seconds, price: piece.price, parts: piece.parts }
    if (!goods.how) throw Error(gone(film))
    await stock.put({ ...goods, id: place(fresh.key), created: Date.now() })
    const next = { ...film, id: kit.uid(), created: Date.now(), byHand: undefined, pieces: film.pieces.map((x) => x.key === piece.key ? fresh : x) }
    keep(kit, (rows) => [next, ...rows])
    send(kit, [next.id])
    watch(kit, next.id)
  })]
  // One clip by itself.
  const see = async (piece) => {
    const clip = await clipOf(piece), url = URL.createObjectURL(clip.blob), player = kit.media('video', url), title = nth(piece)
    player.className = 'extract'
    kit.show(title, player, el('p', 'meta', '模型原始输出 · ' + clip.native), kit.takeButton(clip.blob, 'video', 'AI视频-' + title + '-' + film.created + '.mp4'), ...again(piece), button('返回', () => watch(kit, id)))
    kit.cleanup = () => URL.revokeObjectURL(url)
  }
  // What the film still needs: why, and for each piece the way on with its price.
  function needs() {
    const list = film.pieces, which = (x) => list.filter((p) => state(p) === x), named = (some) => total > 1 ? '第 ' + some.map((x) => list.indexOf(x) + 1).join('、') + ' 段' : '', nodes = [], why = new Map()
    const more = (change) => () => {
      change?.()
      kit.cleanup = () => control.abort() // the next sheet is that of the same film
      send(kit, [id])
      watch(kit, id)
    }
    for (const x of list) if (x.why) why.set(x.why, [...why.get(x.why) || [], x])
    for (const [text, some] of why) nodes.push(el('p', 'riskNote', (total > 1 ? named(some) + '：' : '') + text))
    const open = which('open'), lost = which('lost'), unless = (some, node) => some.some((x) => bare.has(x.key)) ? el('p', 'tip', gone(film)) : node
    if (lost.length) nodes.push(button('再查一次', () => watch(kit, id), 'primary'))
    for (const x of lost) if (x.looked) nodes.push(unless([x], button('不等了，重新提交' + named([x]) + price([x]), more(() => put(x, { sent: 0, why: '' })))))
    if (open.length && !lost.length) nodes.push(unless(open, button((open.some((x) => x.failed) ? '重新提交' : '提交') + named(open) + price(open), more(), 'primary')))
    if (open.length && !film.talk && !bare.has(open[0].key)) nodes.push(button('修改描述', async () => kit.filmAgain(film, await stock.get(place(open[0].key)))))
    if (open.length && film.talk) nodes.push(button('修改台词或画面', async () => kit.talkAgain(film, film.talk, await Promise.all(list.map((x) => stock.get(place(x.key)))))))
    for (const x of which('made')) {
      if (!x.address) continue
      const what = nth(x) || '视频'
      nodes.push(el('p', 'tip', '请打开' + what + '，保存到手机或电脑，再从这里导入。'), Object.assign(el('a', 'primary', '打开' + what), { href: x.address, target: '_blank', rel: 'noopener noreferrer' }),
        kit.picker('导入保存好的' + what, 'video/*', false, async (file) => {
          const clip = await kit.labelled(file, signal)
          if (Math.abs(clip.seconds - x.seconds) > 1.5) throw Error('这个文件有 ' + clip.seconds.toFixed(1) + ' 秒，' + what + '应该是 ' + x.seconds + ' 秒。请选刚才保存的那一个。')
          await store(x, clip)
          watch(kit, id)
        }))
    }
    if (which('made').length) nodes.push(button('重新查询', () => watch(kit, id)))
    for (const x of which('kept')) nodes.push(button('看' + nth(x), () => see(x)))
    return nodes
  }
  return bring().catch((err) => {
    if (key !== kit.token) return
    if (!filmOf(kit, id)) return over(kit)
    progress.remove()
    tell('没有取得视频，任务记录仍保留。')
    kit.error(err)
    ways.replaceChildren(button('重新查询', () => watch(kit, id)))
  })
}

import { question, schema, checkAnswer } from './judge.js'

// What a judge that understands the words says to a text: in the sheet 发布前检查, and before a
// speaking clip or a video is made. The lists of words in policy.js work without it.

// The judge of the owner's Mac. The studio asks LM Studio there, and remembers what it said.
async function studio(text, signal) {
  const res = await fetch('/artip/api/check', {
    method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
    headers: { 'Content-Type': 'application/json', 'X-ArtIP-Consent': 'text-check-v1' }, body: JSON.stringify({ text }),
  })
  if (!res.ok) throw Error('本机工作室没有完成检查。')
  const said = await res.json()
  if (!said.judged) throw Error('LM Studio 没有回应。')
  return said
}

// The model that a visitor has connected gets the same question.
const mine = (conn) => async (text, signal) => checkAnswer(await (await import('./services.js')).ask(conn, { system: question, user: text, schema, signal }), text)
const judgeOf = (kit) => kit.studio ? studio : kit.own ? mine(kit.own) : null
// The same words are not judged twice.
const known = new Map()
export async function judge(kit, text, signal) {
  text = text.trim()
  const ask = judgeOf(kit)
  if (!ask || !text) return null
  if (!known.has(text)) known.set(text, await ask(text, signal))
  return known.get(text)
}

// Before something is made. What must not be made stops with the reason, other advice comes back as a line.
export async function before(kit, text, signal) {
  let said
  if (!judgeOf(kit)) return ''
  try { said = await judge(kit, text, signal) } catch {
    signal?.throwIfAborted()
    return '这次只用词表检查过，没有 AI 通读意思。'
  }
  if (said?.decision === 'block') throw Error('内容检查没有通过：' + said.reason.replace(/。?$/, '。') + '请修改后再试。')
  return said?.decision === 'review' ? '提醒：' + said.reason.replace(/。?$/, '。') + (said.better ? '可以改成“' + said.better + '”。' : '') : ''
}

// The part of the sheet 发布前检查. change puts another wording in the place of the quote, stop
// takes the way on out of the sheet.
export async function tell(kit, text, place, { change, stop }) {
  const { el, button } = kit, only = () => place.replaceChildren(el('p', 'meta', '只用词表检查过，没有 AI 通读意思。'))
  if (!judgeOf(kit)) return only()
  place.replaceChildren(el('p', 'meta', 'AI 正在通读整段意思…'))
  let said
  try { said = await judge(kit, text) } catch { return only() }
  if (said.decision === 'allow') return place.replaceChildren(el('p', 'tip', 'AI 通读过整段，没有发现问题。AI 可能看错，事实和授权仍要自己核对。'))
  const blocked = said.decision === 'block', at = said.quote ? text.indexOf(said.quote) : -1, end = at + said.quote.length
  const better = Object.assign(el('input'), { value: said.better, maxLength: 300 })
  place.replaceChildren(el('div', 'review', el('b', '', (blocked ? '高风险 · ' : '') + said.topic + ' · AI 通读'),
    ...(at < 0 ? [] : [el('p', '', text.slice(Math.max(0, at - 10), at), el('mark', '', said.quote), text.slice(end, end + 10))]),
    el('small', 'meta', said.reason),
    ...(at >= 0 && said.better ? [better, button('采用这个说法', () => change(at, end, better.value))] : [])))
  if (blocked) stop()
}

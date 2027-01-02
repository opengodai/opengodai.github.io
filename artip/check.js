import { question, schema, checkAnswer } from './judge.js'
import { trouble } from './trouble.js'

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
  if (ask && text && !known.has(text)) known.set(text, await ask(text, signal))
  return known.get(text)
}
// A film shows its title and its text, so both are read together.
const whole = ({ title = '', script }) => [title, script].map((x) => x.trim()).filter(Boolean).join('\n')
// What was forbidden stays forbidden for exactly these words, also when only one of the two was read.
// The verdict of another sheet counts as well.
export const forbid = (text, reason) => known.set(text.trim(), { decision: 'block', topic: '高风险内容', quote: '', reason, better: '' })
export const refusal = (d) => [whole(d), d.title, d.script].map((x) => known.get(x?.trim())).find((x) => x?.decision === 'block')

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

// What the button for a connected service says, and where the words go then.
const offers = {
  bailian: ['让通义千问通读一遍', '会把标题和文案发给阿里云百炼。'],
  agnes: ['让 Agnes 通读一遍', '会把标题和文案发给 Agnes AI，内容可能用于改进它的模型。'],
}

// The part of the sheet 发布前检查. The owner's Mac reads by itself, a service gets the words only
// when somebody asks for it here. change puts another title or text in the place of the old one,
// stop takes the way on out of the sheet.
export async function tell(kit, d, place, { change, stop }) {
  const { el, button, own } = kit, text = whole(d), only = () => place.replaceChildren(el('p', 'meta', '只用词表检查过，没有 AI 通读意思。'))
  const offer = (err) => {
    const [label, where] = offers[own.service]
    place.replaceChildren(el('div', 'review', button(label, read), el('small', 'meta', where), ...(err ? [el('p', 'error', trouble(err))] : [])))
  }
  const read = async () => {
    place.replaceChildren(el('p', 'meta', 'AI 正在通读整段意思…'))
    let said
    try { said = refusal(d) || await judge(kit, text) } catch (err) { return kit.studio ? only() : offer(err) }
    if (said.decision === 'allow') return place.replaceChildren(el('p', 'tip', 'AI 通读过整段，没有发现问题。AI 可能看错，事实和授权仍要自己核对。'))
    const blocked = said.decision === 'block', field = said.quote && ['title', 'script'].find((x) => d[x]?.includes(said.quote))
    const old = d[field] || '', at = old.indexOf(said.quote), end = at + said.quote.length
    const better = Object.assign(el('input'), { value: said.better, maxLength: 300 })
    place.replaceChildren(el('div', 'review', el('b', '', (blocked ? '高风险 · ' : '') + (field === 'title' ? '标题 · ' : '') + said.topic + ' · AI 通读'),
      ...(field ? [el('p', '', old.slice(Math.max(0, at - 10), at), el('mark', '', said.quote), old.slice(end, end + 10))] : []),
      el('small', 'meta', said.reason),
      ...(field && said.better ? [better, button('采用这个说法', () => change(field, old.slice(0, at) + better.value + old.slice(end), better.value))] : [])))
    if (blocked) stop()
  }
  if (kit.studio || refusal(d) || known.has(text)) return read()
  if (!own) return only()
  offer()
}

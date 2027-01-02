// AI services that somebody uses with a key of their own. The page asks them directly, and
// nothing passes through ArtIP. Written after the official documentation as of 2026-12-29:
// https://help.aliyun.com/zh/model-studio/ and https://wiki.agnes-ai.cn/ . README.md has the
// single pages. The names of the models stand only here, because they change every few months.
const models = {
  bailian: {
    think: 'qwen4-max', quick: 'qwen3.8-flash', picture: 'qwen-image-3.0-pro', enroll: 'voice-enrollment',
    voice: 'qwen-audio-3.1-tts-plus', talk: 'wan2.7-i2v-2026-04-25', film: 'wan3.0-video', hear: 'qwen-audio-3.1-asr-flash',
  },
  agnes: { think: 'agnes-3.0-flash', quick: 'agnes-3.0-flash', picture: 'agnes-image-2.5-flash', film: 'agnes-video-2.5-flash' },
}
// Yuan for a second of film or for a piece, as the price list named them on that day. given is each
// picture to go by, check the look of the judge at a text. What fails costs nothing.
export const prices = {
  bailian: { picture: .25, given: .02, talk: { '720P': .6, '1080P': 1 }, film: { '720P': .6, '1080P': 1.2 }, speech: 1.4 / 10000, check: .002 },
  agnes: { picture: 0, given: 0, film: { '720P': 0 }, check: 0 },
}
export const yuan = (n) => !n ? '免费' : n < .01 ? '不到 0.01 元' : '约 ' + (n < 1 ? n.toFixed(2) : n.toFixed(1)) + ' 元'
// The price list counts a Chinese character twice.
export const speechPrice = (text) => [...text].reduce((n, c) => n + (/\p{Script=Han}/u.test(c) ? 2 : 1), 0) * prices.bailian.speech
export const services = {
  bailian: {
    name: '阿里云百炼', maker: '阿里云', does: ['text', 'look', 'picture', 'talk', 'film', 'hear'],
    keys: 'https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key', valid: /^sk-(?!sp-)[\x21-\x7e]{16,200}$/,
  },
  agnes: {
    name: 'Agnes AI', maker: 'Agnes AI', does: ['text', 'look', 'picture', 'film'],
    keys: 'https://platform.agnes-ai.cn/settings/apiKeys', valid: /^[\x21-\x7e]{16,200}$/,
  },
}
export const model = (service, work) => models[service]?.[work] || ''

// Every account of 百炼 has an address of its own, which stands beside the new key. It takes all
// orders. What becomes of an order is only told at the common address: the other one lets no
// page ask for that.
const bailianHost = /(?:https?:\/\/)?(llm-[a-z0-9]+)\.cn-beijing\.maas\.aliyuncs\.com\S*/i, bailianTasks = 'https://dashscope.aliyuncs.com/api/v1/tasks'
// A key of Agnes belongs to one of two platforms. The second address leads to the
// international one from mainland China as well.
const agnesRoots = ['https://api.agnes-ai.cn', 'https://apihub.agnes-ai.cn', 'https://apihub.agnes-ai.com']

const problem = (kind, message) => Object.assign(Error(message), { name: 'ServiceProblem', kind })
// Asked again a little later, it may be answered.
export const passing = (err) => ['busy', 'network', 'unclear'].includes(err.kind)
const wait = (ms, signal) => new Promise((resolve, reject) => {
  signal?.throwIfAborted()
  const stop = () => { clearTimeout(id); reject(signal.reason) }
  const id = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve() }, ms)
  signal?.addEventListener('abort', stop, { once: true })
})

// What went wrong, in words that say what to do. Both services answer in two shapes. busy says for
// certain that nothing was started. After unclear something may be at work.
function explain(service, status, text) {
  let said = null
  try { said = JSON.parse(text) } catch { /* a page of a gateway */ }
  const inner = said?.error && typeof said.error === 'object' ? said.error : said?.output?.code ? said.output : said || {}
  const word = (x) => typeof x === 'string' || typeof x === 'number' ? String(x) : ''
  const code = word(inner.code || said?.code), message = word(inner.message || said?.message || said?.error)
  const name = services[service].name, both = code + ' ' + message
  const is = (pattern) => pattern.test(both)
  const rows = service === 'bailian' ? [
    [is(/not authorized|workspace|endpoint\.accessdenied/i), 'key', 'API Host 和密钥不是一对。请在百炼控制台创建密钥后，从同一个窗口里重新复制这两项。'],
    [is(/invalid.?api.?key|incorrect api key/i) || status === 401, 'key', '密钥不对。请在百炼控制台重新复制，用华北2（北京）地域的普通密钥，以 sk- 开头。'],
    [is(/unpurchased/i), 'setup', '这个账号还没有开通百炼，或没有完成实名认证。请先打开百炼控制台完成，再回来重试。'],
    [is(/not activated/i), 'setup', '账号里还没有开通需要的模型，请在百炼的模型广场开通后再试。'],
    [is(/arrearage/i), 'balance', '阿里云账户余额不足，请充值后再试。'],
    [is(/freetieronly/i), 'balance', '免费额度已用完，而且开启了“免费额度用完即停”。要继续请在百炼控制台关闭它，之后按用量付费。'],
    [is(/budgetlimit/i), 'balance', '已达到你在百炼设置的预算上限。'],
    [is(/data.?inspection.?failed/i), 'content', '阿里云的内容审核没有通过，请修改文字或换一份素材。'],
    [is(/throttling|limit_|insufficient_quota/i) || status === 429, 'busy', '百炼现在请求太多，请稍后再试。'],
    [is(/^audio\./i) || status === 430, 'sample', '这段录音不能用来提取声音。请换一段 10 至 20 秒、只有一个人说话、没有音乐的录音。'],
    [is(/access.?denied/i) || status === 403, 'setup', '这个密钥没有权限使用需要的模型，请在百炼控制台把密钥的权限改为全部。'],
    [is(/model.?not.?(found|exist)/i) || status === 404, 'model', '百炼没有找到需要的模型，可能已经更换。请更新 ArtIP 后再试。'],
    [is(/media resource|InvalidFile\.DownloadFailed/i), 'refused', '阿里云没有读到发去的图片或声音，什么也没有生成，不收费。请再试一次。'],
    [is(/file duration/i), 'refused', '有一段声音的长度不合要求，要在 2 到 30 秒之间。请改一下台词再试。'],
  ] : [
    [is(/model_not_found|no available channel/i), 'model', 'Agnes 已经不提供需要的模型。请更新 ArtIP 后再试。'],
    [is(/que(ue|ry) is full|video_queue_full/i), 'busy', 'Agnes 的免费队列现在是满的，没有创建任务，请稍后再试。'],
    [is(/insufficient_user_quota/i) || status === 402, 'balance', 'Agnes 账户的额度不足。'],
    [is(/content_|sensitive|moderation|inappropriate/i) || status === 451, 'content', 'Agnes 的内容审核没有通过，请修改文字或换一份素材。'],
    [is(/token status is unavailable/i) || status === 401, 'key', '密钥不对，或者已经删除。请在 Agnes 控制台重新复制。'],
    [is(/unusual activity/i), 'balance', 'Agnes 限制了这个账户，请到 Agnes 控制台查看原因。'],
    [status === 429, 'busy', 'Agnes 现在请求太多，请稍后再试。'],
    [status === 403, 'setup', '这个密钥没有权限使用需要的模型。'],
  ]
  const row = rows.find(([hit]) => hit)
  if (row) return problem(row[1], row[2])
  const unclear = status >= 500 || [408, 409, 499].includes(status)
  return problem(unclear ? 'unclear' : 'refused', name + (unclear ? '暂时出错，请稍后再试。' : '没有接受这次请求，请改一改再试。') + theirs(message))
}
const theirs = (message) => message ? '（服务商的原话：' + message.slice(0, 160) + '）' : ''

// One request. A connection that breaks and a refusal by a gateway look the same to a page. gone is
// what somebody has disconnected since, perhaps in another window.
async function call({ service, key, gone }, url, { body, headers = {}, signal, seconds = 90, read = 'json', seen } = {}) {
  if (gone) throw problem('key', 'AI 服务刚刚断开或换过，这一步没有发出去。请先复制写好的文字，关闭后重新打开再试。')
  const stop = new AbortController(), give = () => stop.abort(signal.reason)
  signal?.throwIfAborted()
  signal?.addEventListener('abort', give, { once: true })
  const clock = setTimeout(() => stop.abort(), seconds * 1000)
  try {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal,
      headers: { Authorization: 'Bearer ' + key, 'Accept-Language': 'en', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (!res.ok) throw explain(service, res.status, await res.text().catch(() => ''))
    seen?.(res)
    if (read === 'events') return await events(res, service)
    if (read === 'blob') return await res.blob()
    const text = await res.text()
    let reply
    try { reply = JSON.parse(text) } catch { throw problem('unclear', services[service].name + '返回了无法识别的结果，请稍后再试。') }
    if (reply.code && reply.message && !reply.output && !reply.data) throw explain(service, 400, text)
    return reply
  } catch (err) {
    signal?.throwIfAborted()
    if (err.name === 'ServiceProblem') throw err
    throw problem('network', stop.signal.aborted ? services[service].name + '没有在限定时间内回应，请稍后再试。' : '连不上' + services[service].name + '，请检查网络后再试。')
  } finally {
    clearTimeout(clock)
    signal?.removeEventListener('abort', give)
  }
}
// A service that is busy is asked again a few times. small is a question that costs next to
// nothing: it is also put again after an unclear answer.
async function patient(run, signal, { pauses = [3, 8, 20], small = false } = {}) {
  for (let n = 0; ; n++) {
    try { return await run() } catch (err) {
      if (!(err.kind === 'busy' || small && err.kind === 'unclear') || n === pauses.length) throw err
      await wait(pauses[n] * 1000, signal)
    }
  }
}
// The order for a clip. It is never given again by itself unless nothing was started for certain.
// After any other failure the clip may be on its way, and then its task is looked for, which is told
// with looking(). sending() is called before each try, known are the numbers that the page has already.
async function order(conn, body, headers, { known = [], looking, sending }) {
  const bailian = conn.service === 'bailian', words = body.input?.prompt
  let sent
  try {
    const reply = await patient(() => {
      sending?.()
      sent = Date.now()
      return call(conn, conn.root + (bailian ? '/api/v1/services/aigc/video-generation/video-synthesis' : '/v1/videos'), { body, headers, seconds: bailian ? 120 : 200 })
    }, undefined, bailian ? {} : { pauses: [] }) // the full queue of Agnes is waited for by whoever orders
    const id = bailian ? reply.output?.task_id : reply.video_id || reply.task_id || reply.id
    if (typeof id !== 'string' || !id) throw problem('unclear', '没有收到任务编号。')
    return { id, model: body.model }
  } catch (err) {
    if (!['unclear', 'network'].includes(err.kind)) throw err
    looking?.()
    return { id: await findFilm(conn, { model: body.model, words, sent, known }), model: body.model }
  }
}
// The page waits two minutes for the answer to an order. What has not become a task a little later never will.
export const settled = 150000
// Looks for a clip whose number has not come, in the list of what the account has ordered within a
// day: https://help.aliyun.com/zh/model-studio/manage-asynchronous-tasks . Only a finished task
// tells its words. Agnes has no list.
export async function findFilm(conn, { model, words, sent, known = [] }, pauses = [3, 7, 15, 30]) {
  const { name } = services[conn.service], same = (text) => text.replace(/\s/g, '') === words?.replace(/\s/g, '')
  if (conn.service !== 'bailian') throw problem('unclear', name + '没有明确回答。任务可能已经创建，但查不到编号。现在免费，可以重新提交。')
  let read = false, several = 0, last
  for (const pause of pauses) try { // a new task may be listed a moment later
    await wait(pause * 1000)
    const rows = []
    let from = sent // by the clock of the service
    for (let page = 1, pages = 1; page <= Math.min(pages, 10); page++) {
      const reply = await call(conn, bailianTasks + '?model_name=' + encodeURIComponent(model) + '&page_size=50&page_no=' + page, { seconds: 30, seen: (res) => { from = sent + (Date.parse(res.headers.get('date')) - Date.now() || 0) } })
      rows.push(...Array.isArray(reply.data) ? reply.data : [])
      pages = reply.total_page || 1
    }
    read = true
    const near = rows.filter((x) => x.gmt_create > from - 30000 && x.gmt_create < from + settled && !known.includes(x.task_id)), open = []
    let waits = false
    for (const { task_id } of near) {
      const { output } = await call(conn, bailianTasks + '/' + encodeURIComponent(task_id), { seconds: 30 }), said = output?.orig_prompt
      if (typeof said !== 'string') {
        open.push(task_id)
        waits ||= !['FAILED', 'CANCELED'].includes(output?.task_status)
      } else if (same(said)) return task_id
    }
    if (open.length === 1) return open[0]
    several = waits ? open.length : 0 // what failed costs nothing
  } catch (err) {
    if (err.name !== 'ServiceProblem') throw err
    last = err
    if (!passing(err)) break
  }
  throw Object.assign(problem('unclear', several ? name + '的任务列表里有 ' + several + ' 个任务可能是这段视频，还分不清是哪一个。请先不要重新提交，等几分钟再查一次。' : read ? name + '没有明确回答，它的任务列表里也没有找到。这段视频可能已经提交并计费，请先在控制台查看，再决定是否重新提交。'
    : '还不知道' + name + '有没有收到这次提交，请先不要重新提交，稍后再查一次。没有查到的原因：' + last.message), { read: read && !several })
}
// Server-sent events: one JSON object after each "data:". An answer without a stream is one object.
async function events(res, service) {
  const text = new TextDecoder(), list = [], reader = res.body.getReader()
  let rest = '', other = ''
  const take = (json) => {
    const item = JSON.parse(json)
    if (item.code && item.message && !item.output) throw explain(service, 400, json)
    list.push(item)
  }
  for (;;) {
    const { done, value } = await reader.read()
    rest += done ? '\n' : text.decode(value, { stream: true })
    const lines = rest.split(/\r?\n/)
    rest = lines.pop()
    for (const line of lines) {
      const data = /^data:\s?(\{.*)$/.exec(line)
      if (data) take(data[1])
      else other += line
    }
    if (done) break
  }
  if (!list.length && other.trim().startsWith('{')) take(other)
  return list
}

// Finds out for free whether a key works, and where. host is the address of an account of 百炼. Both
// are found however they were copied: with their labels, in quotes, or both into one field. What
// belongs to the key must never become part of an address, because addresses are not secret.
export async function check(service, key, host = '', signal) {
  const given = (key + '\n' + host).normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g, ''), account = bailianHost.exec(given)?.[1].toLowerCase()
  if (service === 'bailian') {
    key = /sk-[\w.-]+/.exec(given.replace(RegExp(bailianHost, 'gi'), ' '))?.[0].replace(/[.-]+$/, '') || ''
    if (key.startsWith('sk-sp-')) throw problem('key', '这是订阅套餐的密钥，在这里不能用。请在百炼控制台创建普通的 API Key。')
  } else key = given.match(/[\w.-]{16,}/g)?.at(-1) || ''
  if (!services[service].valid.test(key)) throw problem('key', '没有找到' + services[service].name + '的密钥。' + (service === 'bailian' ? '它以 sk- 开头，' : '') + '请回控制台重新复制。')
  if (service === 'bailian') {
    if (!account) throw problem('key', '请填写 API Host。它和密钥在同一个窗口里，以 llm- 开头，以 maas.aliyuncs.com 结尾。只支持华北2（北京）地域。')
    const root = 'https://' + account + '.cn-beijing.maas.aliyuncs.com'
    await call({ service, key }, root + '/compatible-mode/v1/models', { signal, seconds: 25 })
    return { service, key, root }
  }
  let last
  for (const root of agnesRoots) {
    try {
      await call({ service, key }, root + '/v1/models', { signal, seconds: 15 })
      return { service, key, root }
    } catch (err) {
      signal?.throwIfAborted()
      if (!last || last.kind === 'key') last = err
    }
  }
  throw last
}

export const dataURL = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(Error('无法读取文件。'))
  reader.readAsDataURL(blob)
})
function bytes(base64) {
  const raw = atob(base64), out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

// A text, or with a schema an object. Pictures are looked at in the order given.
export async function ask(conn, { system, user, schema, pictures = [], think = false, signal }) {
  const { service, root } = conn, own = service === 'bailian'
  const content = pictures.length ? [...await Promise.all(pictures.map(async (x) => ({ type: 'image_url', image_url: { url: await dataURL(x) } }))), { type: 'text', text: user }] : user
  const body = {
    model: models[service][think || pictures.length && schema ? 'think' : 'quick'], // the quick one of 百炼 keeps to no form when it looks at pictures
    messages: [{ role: 'system', content: system + (schema && !own ? '\n只返回一个 JSON 对象，格式：' + JSON.stringify(schema) : '') }, { role: 'user', content }],
    ...(own ? { enable_thinking: false } : {}),
    ...(schema ? { response_format: own ? { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } } : { type: 'json_object' } } : {}),
  }
  const reply = await patient(() => call(conn, root + (own ? '/compatible-mode' : '') + '/v1/chat/completions', { body, signal, seconds: 200 }), signal, { small: true })
  const choice = reply.choices?.[0], text = choice?.message?.content
  if (typeof text !== 'string' || !text.trim() || choice.finish_reason === 'length') throw problem('refused', services[service].name + '没有给出完整的结果，请再试一次。')
  if (!schema) return text.trim()
  try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) }
  catch { throw problem('refused', services[service].name + '没有给出可用的结果，请再试一次。') }
}

// A picture from words, or a changed one when pictures are given.
export async function draw(conn, { words, pictures = [], shape = '9:16', signal }) {
  const { service, root } = conn, given = await Promise.all(pictures.map(dataURL))
  let made
  if (service === 'bailian') {
    const reply = await patient(() => call(conn, root + '/api/v1/services/aigc/multimodal-generation/generation', { signal, seconds: 400, body: {
      model: models.bailian.picture, input: { messages: [{ role: 'user', content: [...given.map((image) => ({ image })), { text: words }] }] },
      parameters: { response_format: 'b64_json', size: { '9:16': '1080*1920', '16:9': '1920*1080', '1:1': '1328*1328' }[shape], n: 1, watermark: false },
    } }), signal)
    made = reply.output?.choices?.[0]?.message?.content?.find((x) => x.image)?.image
  } else {
    const reply = await patient(() => call(conn, root + '/v1/images/generations', { signal, seconds: 300, body: {
      model: models.agnes.picture, prompt: words, size: '2K', ratio: shape, // 1K is smaller than a film of 1080P
      ...(given.length ? { extra_body: { image: given, response_format: 'b64_json' } } : { return_base64: true }),
    } }), signal, { pauses: [10, 30, 60], small: true }) // free
    made = reply.data?.[0]?.b64_json
  }
  const base64 = made?.replace(/^data:[^,]*,/, '')
  if (!base64) throw problem('refused', services[service].name + '没有返回图片，请再试一次。')
  return new Blob([bytes(base64)], { type: 'image/png' })
}

// Files for the models of 百炼 lie in its own store for two days.
async function upload(conn, blob, name, use, signal) {
  const { data } = await call(conn, conn.root + '/api/v1/uploads?action=getPolicy&model=' + encodeURIComponent(use), { signal, seconds: 30, headers: { 'Content-Type': 'application/json' } })
  if (!data?.upload_host) throw problem('refused', '百炼没有给出上传地址，请稍后再试。')
  if (blob.size > (data.max_file_size_mb || 100) * 1048576) throw problem('refused', '文件太大，百炼不接受。')
  const form = new FormData(), key = data.upload_dir + '/' + crypto.randomUUID() + name
  for (const [field, value] of [['OSSAccessKeyId', data.oss_access_key_id], ['Signature', data.signature], ['policy', data.policy], ['x-oss-object-acl', data.x_oss_object_acl],
    ['x-oss-forbid-overwrite', data.x_oss_forbid_overwrite], ['key', key], ['success_action_status', '200'], ['file', blob]]) form.append(field, value)
  const res = await fetch(data.upload_host, { method: 'POST', body: form, credentials: 'omit', referrerPolicy: 'no-referrer', signal }).catch(() => {
    signal?.throwIfAborted()
    throw problem('network', '上传中断，请检查网络后再试。')
  })
  if (!res.ok) throw problem('refused', '上传没有完成，请再试一次。')
  return 'oss://' + key
}

// A voice of its own from 10 to 20 seconds of speech. It stays in the account of the person, so made()
// hears of it at once and not only when it can be used. For the same reason the request is not broken
// off on its way: nobody would know of the voice. One that was turned down is of no use and goes.
export async function cloneVoice(conn, sample, signal, made) {
  const input = { action: 'create_voice', target_model: models.bailian.voice, prefix: 'artip', audio: await dataURL(sample), language_hints: ['zh'], max_prompt_audio_length: 20, enable_preprocess: true }
  signal?.throwIfAborted()
  const { output } = await patient(() => call(conn, conn.root + '/api/v1/services/audio/tts/customization', { body: { model: models.bailian.enroll, input }, seconds: 120 }), signal, { small: true }) // free
  const id = output?.voice_id
  if (!id) throw problem('refused', '百炼没有提取出声音，请再试一次。')
  await made?.(id)
  if (await voiceThere(conn, id, signal)) return id
  await dropVoice(conn, id).catch(() => {})
  throw problem('sample', '这段录音没有通过审核或不够清楚，请换一段只有一个人说话、没有音乐的录音。')
}
// Whether a voice can be used. A new one is waited for while 百炼 is at work on it. An older one may
// have been deleted since, in the console or with another device.
export async function voiceThere(conn, id, signal) {
  for (let n = 0; n < 60; n++) {
    const status = await patient(() => call(conn, conn.root + '/api/v1/services/audio/tts/customization', { body: { model: models.bailian.enroll, input: { action: 'query_voice', voice_id: id } }, signal }), signal, { small: true })
      .then(({ output }) => output?.status, (err) => { if (err.kind !== 'refused') throw err })
    if (status !== 'DEPLOYING') return status === 'OK'
    await wait(1500, signal)
  }
  throw problem('busy', '百炼还在处理这段录音，请过一会儿再试。')
}
export async function voices(conn, signal) {
  const { output } = await call(conn, conn.root + '/api/v1/services/audio/tts/customization', { body: { model: models.bailian.enroll, input: { action: 'list_voice', prefix: 'artip', page_size: 100, page_index: 0 } }, signal })
  return (output?.voice_list || []).map((x) => x.voice_id).filter((x) => typeof x === 'string')
}
// One that is not there any more counts as deleted.
export const dropVoice = (conn, id, signal) =>
  call(conn, conn.root + '/api/v1/services/audio/tts/customization', { body: { model: models.bailian.enroll, input: { action: 'delete_voice', voice_id: id } }, signal, seconds: 20 })
    .catch(async (err) => { if (err.kind !== 'refused' || await voiceThere(conn, id, signal)) throw err })

// Voices that 百炼 brings along: https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list
export const readyVoices = [['longanlingxin_v3.1', '龙安灵心（女声）'], ['longanhuan_v3.1', '龙安欢（女声）'], ['longanfengyue_v3.1', '龙安风悦（女声）'], ['xunanchuan_v3.1', '许南川（男声）']]
// Speaks a text. Returns the sound, the address where the service keeps it for a day, and when
// each word is heard. It is not documented whether a sentence counts its times from its own beginning
// or from that of the whole sound. When it would begin before the last one has ended, they are its
// own, and share says how much of the sound had come before it.
export async function speak(conn, { voice, text, mood = '', rate = 1, signal }) {
  const list = await patient(() => call(conn, conn.root + '/api/v1/services/audio/tts/SpeechSynthesizer', { signal, seconds: 180, read: 'events', headers: { 'X-DashScope-SSE': 'enable' }, body: {
    model: models.bailian.voice, input: { text, voice, format: 'mp3', sample_rate: 48000, language_hints: ['zh'], word_timestamp_enabled: true, enable_aigc_tag: true, ...(mood ? { instruction: mood } : {}), ...(rate !== 1 ? { rate } : {}) },
  } }), signal)
  if (!list.some((x) => x.output?.finish_reason === 'stop')) throw problem('refused', '声音没有完整传到，请再试一次。')
  const parts = [], sentences = new Map()
  let url = '', size = 0
  for (const { output } of list) {
    const { index = 0, words = [] } = output?.sentence || {}
    if (output?.sentence && !sentences.has(index)) sentences.set(index, { before: size, words: new Map() })
    for (const w of words) // the list comes again with every event
      if (typeof w.text === 'string' && Number.isFinite(w.begin_time)) sentences.get(index).words.set(w.begin_index ?? w.begin_time, { text: w.text, start: w.begin_time / 1000, end: (w.end_time ?? w.begin_time) / 1000 })
    if (output?.audio?.data) {
      parts.push(bytes(output.audio.data))
      size += parts.at(-1).length
    }
    if (output?.audio?.url) url = output.audio.url.replace(/^http:/, 'https:')
  }
  const sound = new Blob(parts, { type: 'audio/mpeg' }), heard = []
  if (sound.size < 1000) throw problem('refused', '百炼没有返回声音，请再试一次。')
  let ended = 0
  for (const [, { before, words }] of [...sentences].sort(([a], [b]) => a - b)) {
    const own = [...words.values()].sort((a, b) => a.start - b.start), apart = heard.length > 0 && own[0]?.start < ended - .05
    if (!own.length) continue
    heard.push(...own.map((w) => apart ? { ...w, share: before / size } : w))
    ended = apart ? Infinity : own.at(-1).end
  }
  return { sound, url, words: heard }
}

// A picture that says what is heard. The clip begins with the picture as it is. The sound is
// already there when the service has made it itself.
export async function startTalk(conn, { picture, sound, url, seconds, words, size = '720P', ...more }) {
  const use = models.bailian.talk, face = await dataURL(picture), driving = url || await upload(conn, sound, '.mp3', use)
  return order(conn, {
    model: use, input: { prompt: words, media: [{ type: 'first_frame', url: face }, { type: 'driving_audio', url: driving }] },
    parameters: { resolution: size, duration: clipSeconds(seconds), prompt_extend: false, watermark: false },
  }, { 'X-DashScope-Async': 'enable', ...(url ? {} : { 'X-DashScope-OssResourceResolve': 'enable' }) }, more)
}
// A clip has whole seconds, and that many are paid.
export const clipSeconds = (seconds) => Math.min(15, Math.max(2, Math.ceil(seconds - .001)))

// A clip from words, or from words and a first picture, which gives it its shape. No order can be
// cut off: the number of a clip that is paid would be lost.
export async function startFilm(conn, { words, shape = '9:16', seconds = 10, size = '720P', picture, ...more }) {
  const use = models[conn.service].film, first = picture && await dataURL(picture)
  if (conn.service === 'bailian') return order(conn, {
    model: use, input: { prompt: words, ...(first ? { media: [{ type: 'first_frame', url: first }] } : {}) },
    parameters: { resolution: size, ratio: first ? 'adaptive' : shape, duration: seconds, audio: true, watermark: false },
  }, { 'X-DashScope-Async': 'enable' }, more)
  return order(conn, {
    model: use, prompt: words, seconds: String(seconds), size: '720P', n: 1, ...(first ? { mode: 'keyframe', first_frame: first } : { mode: 'text', aspect_ratio: shape }),
  }, {}, more)
}

// Where a clip stands: waiting, working (with a share when it is known), done (with an address) or
// failed. Only these are an end. What is not understood says nothing about the clip.
export async function filmState(conn, task, signal) {
  if (conn.service === 'bailian') {
    const { output = {} } = await call(conn, bailianTasks + '/' + encodeURIComponent(task.id), { signal, seconds: 30 }), url = output.video_url || output.results?.video_url
    if (output.task_status === 'SUCCEEDED' && url) return { state: 'done', url }
    if (output.task_status === 'PENDING') return { state: 'waiting' }
    if (output.task_status === 'RUNNING') return { state: 'working' }
    if (['FAILED', 'CANCELED'].includes(output.task_status)) return { state: 'failed', reason: failure(output) }
    if (output.task_status === 'UNKNOWN' && Date.now() - task.created > 86400000) return { state: 'failed', reason: '这个任务已经超过 24 小时，百炼不再保留。' }
    if (output.task_status === 'UNKNOWN') throw problem('account', '当前连接的账号里查不到这个任务。如果换过账号，请先连接提交它时用的账号，再回来查。')
    throw problem('unclear', output.task_status === 'SUCCEEDED' ? '百炼已经做好这段视频，但还没有给出地址。' : '百炼没有说清这个任务的状态。')
  }
  const old = '/agnesapi?video_id=' + encodeURIComponent(task.id) + '&model_name=' + encodeURIComponent(task.model), rest = '/v1/videos/' + encodeURIComponent(task.id)
  for (const path of [old, rest]) {
    let reply
    try { reply = await call(conn, conn.root + path, { signal, seconds: 40 }) } catch (err) {
      if (err.kind === 'refused') continue // this address does not know the task
      throw err
    }
    const url = reply.url || reply.metadata?.url || '', said = typeof reply.error === 'string' ? reply.error : reply.error?.message
    if (reply.status === 'completed') return { state: 'done', url }
    if (reply.status === 'failed') return { state: 'failed', reason: 'Agnes 没有完成这段视频。' + (said ? '（' + String(said).slice(0, 160) + '）' : '') }
    return { state: reply.status === 'queued' ? 'waiting' : 'working', share: Number(reply.progress) / 100 || 0 }
  }
  return { state: 'waiting' } // normal for the first minutes
}

// Why a clip was not finished. That it was accepted before is the difference to a refusal.
function failure({ code, message }) {
  const { kind, message: words } = explain('bailian', 400, JSON.stringify({ code, message }))
  return (/^internal/i.test(code || '') ? '百炼生成这段视频时出错，可以原样再提交一次。' : kind === 'refused' ? '百炼没有完成这段视频。' + theirs(message) : words) + '这次不收费。'
}

// A file that ends in the middle of a part was cut on its way.
export async function wholeMP4(blob) {
  for (let at = 0; at < blob.size;) {
    const head = new DataView(await blob.slice(at, at + 16).arrayBuffer())
    if (head.byteLength < 8 || (!at && head.getUint32(4) !== 0x66747970)) return false
    let size = head.getUint32(0)
    if (!size) return true
    if (size === 1 && head.byteLength === 16) size = Number(head.getBigUint64(8))
    if (size < 8 || at + size > blob.size) return false
    at += size
    if (at === blob.size) return true
  }
  return false
}
// The finished clip. Agnes keeps its files where no page can read them, except perhaps by its
// own route, so the address is given back when that fails.
export async function fetchFilm(conn, task, url, signal) {
  const take = async (run) => {
    const blob = await run()
    if (!await wholeMP4(blob)) throw problem('network', '视频没有完整传到，请再取一次。')
    return new Blob([blob], { type: 'video/mp4' })
  }
  if (conn.service === 'agnes')
    return take(() => call(conn, conn.root + '/v1/videos/' + encodeURIComponent(task.id) + '/content', { signal, seconds: 300, read: 'blob' }))
  return take(async () => {
    const res = await fetch(url.replace(/^http:/, 'https:'), { credentials: 'omit', referrerPolicy: 'no-referrer', signal }).catch(() => {
      signal?.throwIfAborted()
      throw problem('network', '网页没有取到这段视频，可能是网络中断，也可能是阿里云不让网页读取。请再取一次，还是不行就打开视频，自己保存。')
    })
    if ([403, 404].includes(res.status)) throw problem('expired', '视频的地址已经失效。百炼只保留 24 小时，过后就取不回来了。')
    if (!res.ok) throw problem('unclear', '阿里云暂时没有交出这段视频，请稍后再取一次。')
    return res.blob()
  })
}

// Speech to text in the shape that speech.js reads.
export async function hear(conn, sound, signal) {
  const list = await patient(async () => call(conn, conn.root + '/api/v1/services/aigc/multimodal-generation/generation', { signal, seconds: 180, read: 'events', headers: { 'X-DashScope-SSE': 'enable' }, body: {
    model: models.bailian.hear, input: { messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: await dataURL(sound) } }] }] },
    parameters: { format: 'wav', sample_rate: '16000', language_hints: ['zh'] },
  } }), signal, { small: true })
  const heard = new Map()
  for (const { output } of list) {
    const s = output?.sentence // a later event corrects the earlier ones
    if (typeof s?.text === 'string') heard.set(s.sentence_id ?? s.begin_time, s)
  }
  const rows = [...heard.values()].sort((a, b) => a.begin_time - b.begin_time)
  const tokens = [], timestamps = []
  for (const s of rows) for (const w of s.words || []) {
    const letters = [...(w.text || '') + (w.punctuation || '')], long = (w.end_time - w.begin_time) / Math.max(1, letters.length)
    letters.forEach((c, i) => { tokens.push(c); timestamps.push(+((w.begin_time + i * long) / 1000).toFixed(2)) })
  }
  const text = rows.map((s) => s.text).join('')
  if (!text) throw problem('refused', '没有听清这段录音。')
  return { text, tokens, timestamps }
}

// The sheet in which somebody connects an AI service with a key of their own, reads what it
// costs and takes the key away again. The key stays in this browser. It is sent to the
// service itself and to nobody else.
import { services, check, voices, dropVoice } from './services.js'

const place = 'artip-service'
const facts = {
  bailian: {
    does: 'AI 口播、配音、写文案、生成和修改图片、生成视频、分析视频风格',
    cost: '写文案、图片、配音有新用户免费额度。视频没有免费额度，约 0.6 元一秒，一条 10 秒的口播约 6 元。',
    need: '需要阿里云账号，并完成实名认证。',
    steps: [
      ['打开百炼控制台，用支付宝、淘宝或手机号登录，按提示完成实名认证', 'https://bailian.console.aliyun.com/'],
      ['在“API Key”页面创建一个密钥，权限选全部。创建后的窗口里有密钥和 API Host 两项，都复制下来', services.bailian.keys],
      ['怕花多了，可以在“预算管理”里给这个密钥设每月上限', 'https://bailian.console.aliyun.com/cn-beijing/costing-balance/budget'],
    ],
  },
  agnes: {
    does: '写文案、生成和修改图片、生成视频、分析视频风格。不能做 AI 口播和配音',
    cost: '现在免费。视频的免费队列经常是满的。免费服务的内容可能用于改进它的产品和模型。',
    need: '需要邮箱注册，国内站要实名认证。',
    steps: [
      ['打开 Agnes 国内站，注册并登录，按提示完成实名认证', 'https://platform.agnes-ai.cn'],
      ['在“API 密钥”页面创建一个密钥，创建后马上复制', services.agnes.keys],
    ],
  },
}
export function keep(conn, always) {
  forget()
  ;(always ? localStorage : sessionStorage).setItem(place, JSON.stringify(conn))
}
export function forget() {
  localStorage.removeItem(place)
  sessionStorage.removeItem(place)
}

// need is the work that somebody wanted to start. then goes on with it. leave takes away the
// connection to the person's own Mac, where the page has one.
export function open(kit, { now, need = '', then, changed, leave }) {
  const { el, button, show, body, toast } = kit
  const outside = (text, address) => Object.assign(el('a', 'accent', text), { href: address, target: '_blank', rel: 'noopener noreferrer' })
  const mac = () => leave ? [el('p', 'meta', '这个浏览器连着你自己的 Mac，AI 功能先用它。断开后想再连上，用专属链接再打开一次。'), button('断开这台 Mac', leave, 'danger')] : []
  if (now) return show('AI 服务',
    el('p', 'model', '已连接 ' + services[now.service].name),
    el('p', 'meta', '密钥 ' + now.key.slice(0, 5) + '…' + now.key.slice(-4) + '，只保存在这个浏览器里。可以用来：' + facts[now.service].does + '。' + facts[now.service].cost),
    ...(now.service === 'bailian' ? [outside('查看用量和费用', 'https://bailian.console.aliyun.com/cn-beijing/costing-balance'), button('删除存在百炼的声音', () => clear())] : []),
    button('换一个服务或密钥', () => choose()), button('断开连接', () => {
      forget()
      changed(null)
      kit.close()
      toast('已断开，密钥已从这个浏览器删除')
    }, 'danger'), ...mac())
  return choose()

  // What is kept of the voices in this account. Those in another one are still there.
  function forgetVoices() {
    const kept = JSON.parse(localStorage.getItem('artip-voices')) || {}
    localStorage.setItem('artip-voices', JSON.stringify(Object.fromEntries(Object.entries(kept).filter(([, x]) => x.root !== now.root))))
  }
  // The voices that were made from films lie in the person's own account.
  async function clear() {
    const key = kit.token, list = await voices(now)
    if (key !== kit.token) return
    if (!list.length) {
      forgetVoices()
      return toast('百炼里没有 ArtIP 存的声音')
    }
    kit.ask('删除存在百炼的声音', '你的百炼账号里有 ' + list.length + ' 个由 ArtIP 提取的声音。删除后，下次口播会重新提取，不影响已经做好的作品。', async () => {
      for (const id of list) await dropVoice(now, id)
      forgetVoices()
      kit.close()
      toast('已删除 ' + list.length + ' 个声音')
    })
  }
  function choose() {
    show('连接 AI 服务',
      el('p', 'tip', (need ? need + '要用到 AI 服务。' : '') + '用你自己的账号连接，费用由服务商直接收取，ArtIP 不经手，也不加价。'),
      ...Object.entries(facts).filter(([id]) => !['AI 口播', 'AI 配音'].includes(need) || services[id].does.includes('talk')).map(([id, x]) => {
        const row = button(el('span', '', services[id].name, el('small', '', '可以做：' + x.does + '。' + x.cost)), () => enter(id), 'quick')
        row.append(kit.icon('next'))
        return row
      }), ...(kit.own ? [] : [el('p', 'tip', '不连接也能做：导入自己的视频，剪辑、换背景、加字幕和配乐，再导出成片。'), button('从视频创建 IP', () => document.getElementById('movieIP').click())]),
      el('p', 'meta', kit.filedModels), ...mac())
  }
  function enter(id) {
    const { name } = services[id], x = facts[id], control = new AbortController()
    const field = Object.assign(el('input'), { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: '粘贴密钥', maxLength: 400 })
    const host = id === 'bailian' && Object.assign(el('input'), { autocomplete: 'off', spellcheck: false, placeholder: 'llm-….cn-beijing.maas.aliyuncs.com', maxLength: 400 })
    const always = Object.assign(el('input'), { type: 'checkbox', checked: true })
    const key = show('连接' + name,
      el('p', 'meta', x.need),
      el('ol', 'notes', ...x.steps.map(([text, address]) => el('li', '', text + ' ', outside('打开', address)))),
      el('label', '', '密钥', field), ...(host ? [el('label', '', 'API Host', host)] : []),
      el('label', 'consent', always, '记住密钥，下次不用再填。公用电脑请不要勾选。'),
      el('p', 'meta', '密钥只发给' + name + '。使用 AI 功能时，填写的文字、选用的图片' + (services[id].does.includes('talk') ? '、视频里的画面和一段声音' : '和视频里的画面') + '会发给它处理。请只用本人或已得到同意的人的形象和声音。'),
      button('检查并连接', async () => {
        const conn = await check(id, field.value, host ? host.value : '', control.signal)
        if (key !== kit.token) return
        keep(conn, always.checked)
        changed(conn)
        kit.close()
        toast('已连接' + name)
        await then?.()
      }, 'primary'), button('返回', choose))
    kit.cleanup = () => control.abort()
    field.focus()
  }
}

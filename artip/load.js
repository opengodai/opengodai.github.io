// The parts for work with pictures and speech in this browser are large. They are loaded when
// they are first used, from the first address that delivers the right bytes, and kept here.
// The studio's own page takes them from the public one, because its program does not hold them.
const home = globalThis.location?.origin === 'http://127.0.0.1:18299' ? 'https://opengodai.github.io/artip/' : '/artip/'
const speech = 'csukuangfj/sherpa-onnx-zipformer-ctc-small-zh-int8-2025-07-16/resolve/'
const speechHosts = ['https://modelscope.cn/models/' + speech + 'master/', 'https://huggingface.co/' + speech + '220fccc064f49a904d0db9500e4d7e50a9da2490/']
export const files = {
  person: { size: 12959999, sha256: 'd8af2e196920fc9d4ac39337f57ef92bcde94248096773d921870c8a36d9fb76', urls: [home + 'models/person.onnx',
    'https://huggingface.co/Longpipe/longpipe/resolve/521aefefe13e238aeb8bab0916e6dfe2456bbdd1/onnx/medium/matting_portrait.onnx'] },
  graphics: { size: 28747738, sha256: 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec', urls: [home + 'ort/ort-wasm-simd-threaded.asyncify.wasm'] },
  plain: { size: 14848852, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d', urls: [home + 'ort/ort-wasm-simd-threaded.wasm'] },
  speech: { size: 62666860, sha256: '32e5f17cc9a77d480f8d94bda97b7cc7a40965b6651b35385813f561a74129c8', urls: speechHosts.map((x) => x + 'model.int8.onnx') },
  signs: { size: 13366, sha256: '6fed8c6c248516f38e7faa19404b57413e8ce259f1cbc1fa4aebc86eac32fdfd', urls: speechHosts.map((x) => x + 'tokens.txt') },
}
const shelf = async () => caches.open('artip-models') // some browsers have none
const key = (file) => '/artip/model/' + file.sha256
export async function kept(...names) {
  try {
    const store = await shelf()
    return (await Promise.all(names.map((name) => store.match(key(files[name]))))).every(Boolean)
  } catch { return false }
}
async function bytes(file, count) {
  const store = await shelf().catch(() => null)
  let last
  for (const url of file.urls) {
    let at = 0, silence
    const job = new AbortController()
    // A host that sends nothing for so long is left for the next one.
    const wait = () => {
      clearTimeout(silence)
      silence = setTimeout(() => job.abort(Error(url + ' is silent')), 20000)
    }
    try {
      wait()
      const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: job.signal })
      if (!res.ok) throw Error(url + ' ' + res.status)
      const data = new Uint8Array(file.size), reader = res.body.getReader()
      for (let part; !(part = await reader.read()).done;) {
        wait()
        if (at + part.value.length > file.size) throw Error(url + ' is longer than expected')
        data.set(part.value, at)
        at += part.value.length
        count(part.value.length)
      }
      const sum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) => b.toString(16).padStart(2, '0')).join('')
      if (at !== file.size || sum !== file.sha256) throw Error(url + ' is another file')
      await store?.put(key(file), new Response(data)).catch(() => {}) // a full disk must not stop the work
      return data
    } catch (err) {
      count(-at)
      last = err
    } finally { clearTimeout(silence) }
  }
  throw Error('下载中断了，组件没有取回完整。请检查网络，或换一个网络，再点一次。', { cause: last })
}
// ONNX Runtime with its binary, which parts() has brought.
export async function runtime(name, wasmBinary) {
  const ort = await import(home + 'ort/' + name)
  Object.assign(ort.env.wasm, { wasmPaths: home + 'ort/', wasmBinary, numThreads: 1 })
  ort.env.logLevel = 'error'
  return ort
}
// What the visitor is told. Only an error with a cause was written for people.
export function told(err, words) {
  console.warn(err)
  return err.cause ? err.message : words
}
// A phone has no memory for two networks at once. Who starts one ends the other.
let end
export function only(stop) {
  if (end !== stop) end?.()
  end = stop
}
// The named files, side by side. progress(share) is called while missing ones come in.
export async function parts(names, progress) {
  const store = await shelf().catch(() => null)
  const here = await Promise.all(names.map((name) => store?.match(key(files[name])).then((x) => x?.arrayBuffer()).catch(() => null)))
  const total = names.reduce((sum, name, i) => sum + (here[i] ? 0 : files[name].size), 0)
  let have = 0, told = -1
  const count = (n) => {
    have += n
    const share = Math.floor(100 * have / total)
    if (share !== told) progress((told = share) / 100)
  }
  return Promise.all(names.map((name, i) => here[i] ? new Uint8Array(here[i]) : bytes(files[name], count)))
}

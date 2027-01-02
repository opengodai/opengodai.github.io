// Keeps every version of the page whole, and usable without its host or a network. All files that a
// page loads, at once or later, come from the one set that was fetched together. A new version is
// fetched beside the old one, all of it or nothing, and takes over when no other page is open.
// The large parts for backgrounds and speech keep themselves, see load.js.
const version = '0.11.3' // the same as in app.js and version.json, see tests/sw.mjs
const own = '/artip/', name = 'artip-page-' + version, most = 4e6
const needed = ['', 'app.css', 'app.js', 'app.webmanifest', 'backdrop.js', 'check.js', 'connect.js', 'cutout-worker.js', 'cutout.js', 'dove.png', 'editor.txt', 'finish.js', 'hear-worker.js', 'hear.js', 'icon-192.png', 'judge.js', 'keep.js', 'load.js',
  'look.js', 'mediabunny.js', 'music.js', 'orders.js', 'own.js', 'policy.js', 'publish.js', 'render.js', 'services.js', 'speech.js', 'start.js', 'style.js', 'style.txt', 'talk.js', 'trouble.js',
  ...['studio', 'tea', 'garden', 'ink', 'plain'].flatMap((x) => ['rooms/' + x + '.jpg', 'rooms/' + x + '-wide.jpg']), ...['hero', 'stand', 'sit', 'suit', 'grey', 'shirt', 'linen', 'knit', 'denim', 'camel', 'work', 'lin', 'chen', 'demo', 'guide'].map((x) => 'samples/' + x + '.jpg')]

self.addEventListener('install', (event) => event.waitUntil(keep()))
async function keep() {
  const get = async (x) => {
    const res = await fetch(own + x, { cache: 'no-cache' })
    // The page of a hotel's network instead of the file is no file.
    if (!res.ok || res.redirected || (x && /text\/html/.test(res.headers.get('content-type')))) throw Error(x)
    return [own + x, res]
  }
  const files = await Promise.all(needed.map(get))
  // For some minutes after a publication a host can still answer with files of the version before.
  if (!(await files[needed.indexOf('app.js')][1].clone().text()).includes("version = '" + version + "'")) throw Error('two versions')
  // Fonts and music are kept once they were used, and stay kept.
  const used = new Set()
  for (const old of await olds()) for (const { url } of await (await caches.open(old)).keys()) if (/\/(?:fonts|music)\//.test(url)) used.add(new URL(url).pathname.slice(own.length))
  files.push(...(await Promise.all([...used].map((x) => get(x).catch(() => null)))).filter(Boolean))
  const cache = await caches.open(name)
  await Promise.all(files.map(([path, res]) => cache.put(path, res)))
}
const olds = async () => (await caches.keys()).filter((x) => x.startsWith('artip-page') && x !== name)
const pages = async () => (await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })).filter((x) => new URL(x.url).pathname.startsWith(own))

self.addEventListener('activate', (event) => event.waitUntil(olds().then((x) => Promise.all(x.map((old) => caches.delete(old)))).then(() => self.clients.claim())))
// A page of this version that came from the host lets this worker begin at once. A page of an older
// one may only do so when no second one is open, which would go on with files of two versions.
self.addEventListener('message', (event) => event.waitUntil((async () => {
  if (event.data?.version === version || (event.data === 'go' && (await pages()).length < 2)) await self.skipWaiting()
  else if (event.data === 'go') event.source.postMessage('busy')
})()))
self.addEventListener('fetch', (event) => {
  const { request } = event, { origin, pathname } = new URL(request.url)
  if (request.method !== 'GET' || origin !== self.location.origin || !pathname.startsWith(own) || /^\/artip\/(?:api|ort|models)\/|\/version\.json$|\.mp4$/.test(pathname)) return
  event.respondWith(answer(event, request, pathname === own + 'index.html' ? own : pathname))
})
async function answer(event, request, path) {
  // Loading the page again is enough to get a new version, if it is the only one that is open.
  if (request.mode === 'navigate' && self.registration.waiting && (await pages()).length < 2) {
    self.registration.waiting.postMessage('go')
    return new Response('', { headers: { refresh: '0' } })
  }
  const cache = await caches.open(name), kept = await cache.match(path)
  if (kept) return kept
  const res = await fetch(request)
  if (res.ok && res.type === 'basic' && +res.headers.get('content-length') < most) {
    const copy = res.clone()
    event.waitUntil(cache.put(path, copy).catch(() => {}))
  }
  return res
}

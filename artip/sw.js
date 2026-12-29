// Keeps the page usable while its host or the network cannot be reached. With a network nothing
// changes: every file still comes from the host, and nobody works with an old version unknowingly.
// The large parts for backgrounds and speech keep themselves, see load.js.
const own = '/artip/', name = 'artip-page', most = 4e6
const needed = ['', 'app.css', 'app.js', 'app.webmanifest', 'backdrop.js', 'check.js', 'connect.js', 'cutout-worker.js', 'cutout.js', 'dove.png', 'editor.txt', 'finish.js', 'hear-worker.js', 'hear.js', 'icon-192.png', 'judge.js', 'load.js',
  'look.js', 'mediabunny.js', 'music.js', 'own.js', 'policy.js', 'publish.js', 'render.js', 'services.js', 'speech.js', 'style.js', 'style.txt', 'talk.js',
  ...['studio', 'tea', 'garden', 'ink', 'plain'].flatMap((x) => ['rooms/' + x + '.jpg', 'rooms/' + x + '-wide.jpg']), ...['hero', 'stand', 'sit', 'suit', 'grey', 'shirt', 'linen', 'knit', 'denim', 'camel', 'work', 'lin', 'chen', 'demo'].map((x) => 'samples/' + x + '.jpg')]

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
// The page names its version when it has loaded. The kept files all belong to one version.
self.addEventListener('message', (event) => { if (typeof event.data?.version === 'string') event.waitUntil(renew(event.data.version).catch(() => {})) })
async function renew(version) {
  const cache = await caches.open(name)
  if (await (await cache.match(own + 'kept'))?.text() === version) return
  const files = await Promise.all(needed.map(async (x) => {
    const res = await fetch(own + x, { cache: 'no-cache' })
    if (!res.ok) throw Error(x)
    return [own + x, res]
  }))
  await Promise.all(files.map(([path, res]) => cache.put(path, res)))
  await cache.put(own + 'kept', new Response(version))
}
self.addEventListener('fetch', (event) => {
  const { request } = event, { origin, pathname } = new URL(request.url)
  if (request.method !== 'GET' || origin !== self.location.origin || !pathname.startsWith(own) || /^\/artip\/(?:api|ort|models)\/|\/version\.json$|\.mp4$/.test(pathname)) return
  event.respondWith(answer(event, request, pathname === own + 'index.html' ? own : pathname))
})
async function answer(event, request, path) {
  try {
    // Whoever waits for a host that does not answer sees the kept page after some seconds.
    const res = await Promise.race([fetch(request), new Promise((_, no) => setTimeout(() => no(Error('slow')), request.mode === 'navigate' ? 8000 : 30000))])
    // Fonts, music and icons are kept once they were used.
    if (res.ok && res.type === 'basic' && !needed.includes(path.slice(own.length)) && +res.headers.get('content-length') < most) {
      const copy = res.clone()
      event.waitUntil(caches.open(name).then((cache) => cache.put(path, copy)).catch(() => {}))
    }
    if (res.ok || res.status < 500) return res
    return await kept(path) || res
  } catch (err) {
    const res = await kept(path)
    if (res) return res
    throw err
  }
}
const kept = async (path) => (await caches.open(name)).match(path)

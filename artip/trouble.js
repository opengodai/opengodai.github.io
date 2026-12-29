// What went wrong, in words for the visitor. The messages of this page are Chinese and stay as they
// are. What a browser or a library says of itself is English and tells nobody what to do next, so
// this is the one place where it is turned into words.
const iPhone = '用 iPhone 拍的，可以用 Safari 打开 ArtIP，或在 设置 > 相机 > 格式 里选“兼容性最佳”再拍。'
export function unreadable(kind, name = '') {
  if (/\.hei[cf]$/i.test(name)) return '这张照片是 HEIC 格式，这个浏览器打不开。' + iPhone + '也可以先把它转成 JPG。'
  return { image: '这张图片打不开。请换成 JPG 或 PNG。', voice: '这段声音打不开。请换成 MP3、M4A 或 WAV。',
    video: '这段视频打不开。' + iPhone + '别的视频请用剪辑软件重新导出成 MP4。' }[kind]
}
// A film that was cut by its text has one piece for each line.
export const uneven = '文案的行数和剪好的片段对不上，要一行对应一段。请在“文案”里补齐，或点那里的“调整片段”，去掉不要的片段。'
const table = [
  [/quota/i, '本机空间不足，请先备份并释放空间。'],
  // Safari keeps no files while somebody browses privately.
  [/Blob\/File data/, '浏览器没有允许保存文件，多半是开了无痕浏览。请关闭无痕浏览，再重新打开这个页面。'],
  [/out of memory|allocation failed|cannot enlarge memory/i, '这台设备的内存不够了。请关闭其他页面和应用，再试一次。'],
  [/dynamically imported|module script/i, '页面文件没有载入。请检查网络，再刷新页面。'],
  [/failed to fetch|load failed|networkerror|network connection/i, '网络没有连上，请检查网络后再试。'],
  [/indexed ?db|indexed database|database connection/i, '浏览器的存储中断了。请刷新页面再试，写过的内容还在。'],
  [/createImageBitmap|source image/i, unreadable('image')],
  [/device not found|video source|audio source/i, '没有找到能用的摄像头或麦克风。请检查它有没有被别的应用占用。'],
  [/NotAllowed/, '浏览器没有允许这一步。请在浏览器的网站设置里允许，再点一次。'],
  [/NotReadable|NotFound/, '这个文件读不出来，可能已被移动或删除。请重新选择。'],
  [/encoded data was not valid|invalid byte sequence/i, '这个文件里不是能读的文字。请换一个 TXT 或 SRT 文件。'],
  [/encoder|encoding error/i, '这台设备没能写出视频。请关闭其他页面再试，或换用新版 Chrome、Edge 或 Safari。'],
  [/unrecognizable|corrupt|decod|invalid (?:\w+ )?file|EncodingError/i, '这个文件打不开，可能不完整，也可能是少见的格式。请重新导出一次，或换一个文件。'],
  [/AbortError/, '已停止。'],
]
export function trouble(err) {
  const said = err?.message || String(err)
  if (/\p{Script=Han}/u.test(said) && err?.name !== 'SyntaxError') return said
  console.warn(err) // for whoever looks for the cause
  const found = table.find(([sign]) => sign.test((err?.name || '') + ' ' + said))
  return found ? found[1] : '这一步没有完成，请再试一次。还是不行，请刷新页面。'
}

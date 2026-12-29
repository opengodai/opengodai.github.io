// Chinese speech to text in this browser, for everybody. The network runs in a worker of its
// own, which is ended after each use, because it takes much memory.
import { kept, only } from './load.js'
export const ready = () => kept('plain', 'speech', 'signs')
// pcm holds 16-bit samples of one channel, 16000 a second. tell(share) is called while something is loaded.
export function hear(pcm, signal, tell) {
  signal.throwIfAborted()
  const worker = new Worker('/artip/hear-worker.js', { type: 'module' }), stop = () => worker.terminate()
  only(stop)
  return new Promise((ok, no) => {
    signal.addEventListener('abort', () => no(signal.reason), { once: true })
    worker.onerror = () => no(Error('识别组件没有载入，请检查网络后重试。'))
    worker.onmessage = ({ data: { share, result, error } }) => {
      if (share !== undefined) {
        if (tell) tell(share)
      } else if (error) no(Error(error))
      else ok(result)
    }
    const samples = Float32Array.from(new Int16Array(pcm.buffer), (v) => v / 32768)
    worker.postMessage(samples, [samples.buffer])
  }).finally(stop)
}

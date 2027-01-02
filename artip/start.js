// On a weak network a file of the page may not come. Then no button works, and app.js cannot say so
// itself. It sets artipReady as soon as it runs.
(() => {
  const tell = () => {
    const box = document.getElementById('offline')
    if (globalThis.artipReady || !box || !box.hidden) return
    const again = document.createElement('button')
    again.textContent = '重新载入'
    again.className = 'small dark'
    again.onclick = () => location.reload()
    box.textContent = '网页没有下载完整，按钮还不能用。请检查网络，再重新载入。'
    box.append(again)
    box.hidden = false
  }
  addEventListener('error', (e) => { if (e.target?.type === 'module') tell() }, true)
  setTimeout(tell, 15000)
})()

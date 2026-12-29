// What somebody types on the page 创作 is kept without being asked, for each role and for the time
// before there is one, and so is the place where they were. A phone throws a page away as soon as
// another app needs the memory. localStorage answers at once, also while the page is being closed,
// and tells the other tabs. 存草稿 is for keeping several versions.
const head = 'artip-draft-', spot = 'artip-place'
const agreed = new Map() // what this tab and the storage had in common last
const parse = (text) => { try { return JSON.parse(text) } catch { return null } }

// Writes what has changed here. row() picks what is worth keeping of a draft.
export function keep(drafts, row) {
  for (const role of [...agreed.keys()]) if (!drafts.has(role)) {
    localStorage.removeItem(head + (role || ''))
    agreed.delete(role)
  }
  for (const [role, draft] of drafts) {
    const text = JSON.stringify(row(draft))
    if (text === agreed.get(role)) continue
    localStorage.setItem(head + (role || ''), text)
    agreed.set(role, text)
  }
}
// Brings in what was kept before or what another tab has written since, with take(role, draft).
// What was typed here in the meantime stays, and the other text is one 撤销 away. Tells for which
// roles something has come in.
export function follow(drafts, row, take) {
  const found = new Map(), came = []
  const typed = (role) => !!drafts.get(role)?.script && JSON.stringify(row(drafts.get(role))) !== agreed.get(role)
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key.startsWith(head)) found.set(key.slice(head.length) || undefined, localStorage.getItem(key))
  }
  for (const role of [...agreed.keys()]) if (!found.has(role)) {
    if (!typed(role)) drafts.delete(role)
    agreed.delete(role)
  }
  for (const [role, text] of found) {
    const theirs = text !== agreed.get(role) && parse(text)
    if (!theirs) continue
    if (typed(role)) {
      const mine = drafts.get(role)
      if (theirs.script) mine.undo = [...(mine.undo || []).slice(-19), theirs.script]
      agreed.set(role, text)
    } else {
      take(role, theirs)
      agree(drafts, row, role)
      came.push(role)
    }
  }
  return came
}
// What the page itself puts in order in a draft that came in is not sent back, or two tabs might
// go on answering each other.
export function agree(drafts, row, role) { agreed.set(role, JSON.stringify(row(drafts.get(role)))) }

// A tab goes on where it was itself, a new one where the last one was.
export function keepPlace(place) {
  const text = JSON.stringify(place)
  localStorage.setItem(spot, text)
  sessionStorage.setItem(spot, text)
}
export function lastPlace() {
  const last = parse(sessionStorage.getItem(spot) ?? localStorage.getItem(spot)), { trail } = last || {}
  return Array.isArray(trail) && trail.length && trail.every((x) => ['ip', 'create', 'works', 'me'].includes(x?.[0]) && [0, 1, 2, 3].includes(x[1])) ? last : null
}

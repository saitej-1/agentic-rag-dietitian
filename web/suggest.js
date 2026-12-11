// Type-ahead for medicines, foods, drinks, supplements and herbs. Works on a whole field or on the last words of a sentence.
const KIND = { medicine: 'medicine', fruit: 'food', vegetable: 'food', dairy: 'food', drink: 'drink', legume: 'food', food: 'food', meal: 'meal',
  herb: 'herb', nutrient: 'supplement', supplement: 'supplement' }
let entries = []

export async function loadVocab() {
  const v = await (await fetch('/api/vocab')).json()
  entries = [...v.drugs, ...v.foods].map(e => ({ name: e.name, kind: KIND[e.category] ?? 'food', isDrug: e.category === 'medicine',
    terms: [e.name, ...e.aliases].map(t => t.toLowerCase()), aliases: e.aliases }))
}

function find(frag, only) {
  const f = frag.toLowerCase().trim()
  if (f.length < 2) return []
  const out = []
  for (const e of entries) {
    if (only === 'drug' && !e.isDrug || only === 'food' && e.isDrug) continue
    let best = Infinity, via = null
    for (const t of e.terms) {
      const i = t.startsWith(f) ? 0 : t.split(/[\s-]/).some(w => w.startsWith(f)) ? 1 : t.includes(f) ? 2 : Infinity
      if (i < best) { best = i; via = t }
    }
    if (best < Infinity) out.push({ e, best, via })
  }
  return out.sort((a, b) => a.best - b.best || a.e.name.localeCompare(b.e.name)).slice(0, 6)
}

/** attach(input, { only: 'drug' | 'food' | undefined, token: true to complete the last words of a sentence }) */
export function attach(input, { only, token = false } = {}) {
  const list = document.createElement('ul')
  list.className = 'sug'; list.role = 'listbox'; list.id = `sug-${Math.random().toString(36).slice(2, 7)}`; list.hidden = true
  input.after(list)
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', list.id); input.setAttribute('aria-expanded', 'false')
  let items = [], active = -1, frag = ''

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1 }
  const mark = () => [...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === active))
  function choose(i) {
    const { e } = items[i]
    const v = input.value, end = input.selectionStart ?? v.length
    const start = token ? end - frag.length : 0
    input.value = token ? v.slice(0, start) + e.name + ' ' + v.slice(end) : e.name
    close(); input.focus()
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  function show() {
    const v = input.value.slice(0, input.selectionStart ?? input.value.length)
    const words = v.split(/\s+/)
    // Try the last two words first (for "orange juice", "st john's wort"), then the last word.
    frag = ''; items = []
    for (const n of token ? [2, 1] : [words.length]) {
      const f = token ? words.slice(-n).join(' ') : v
      const r = find(f, only)
      if (r.length) { frag = f; items = r; break }
    }
    if (!items.length) return close()
    list.replaceChildren(...items.map(({ e, via }, i) => {
      const li = document.createElement('li'); li.role = 'option'; li.id = `${list.id}-${i}`
      const name = document.createElement('span'); name.textContent = e.name
      if (via !== e.name.toLowerCase()) { const a = document.createElement('i'); a.textContent = ` (${via})`; name.append(a) }
      const tag = document.createElement('small'); tag.textContent = e.kind; tag.dataset.kind = e.kind
      li.append(name, tag)
      li.onmousedown = ev => { ev.preventDefault(); choose(i) }
      return li
    }))
    list.hidden = false; active = -1; input.setAttribute('aria-expanded', 'true')
  }
  input.addEventListener('input', show)
  input.addEventListener('blur', close)
  input.addEventListener('keydown', ev => {
    if (list.hidden) return
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault(); active = (active + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; mark()
      input.setAttribute('aria-activedescendant', `${list.id}-${active}`)
    } else if ((ev.key === 'Enter' || ev.key === 'Tab') && active >= 0) { ev.preventDefault(); choose(active) }
    else if (ev.key === 'Escape') close()
  })
}

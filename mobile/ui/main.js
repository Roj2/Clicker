import { parseAddress } from './address.js'

const CHECK_MS = 10_000
const $ = (selector) => document.querySelector(selector)
const input = $('#address')
const waiting = new Map()
let lastId = 0

function call(type, value) {
  return new Promise((resolve, reject) => {
    const id = ++lastId
    waiting.set(id, { resolve, reject })
    window.clickerSetup.postMessage(JSON.stringify({ id, type, value }))
  })
}

function show(id) {
  for (const section of document.querySelectorAll('section')) section.hidden = section.id !== id
}

function problem(text) {
  $('#problem').textContent = text
  input.setAttribute('aria-invalid', String(text !== ''))
}

function edit(address) {
  input.value = address ?? ''
  problem('')
  show('connect')
}

async function connect(origin) {
  for (const el of document.querySelectorAll('.where')) el.textContent = new URL(origin).host
  show('connecting')
  try {
    await fetch(`${origin}/`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(CHECK_MS) })
  } catch {
    $('#retry').onclick = () => connect(origin)
    $('#change').onclick = () => edit(origin)
    return show('offline')
  }
  // The app saves the address and opens the site itself.
  await call('setAddress', origin).catch(() => {
    edit(origin)
    problem('The app could not save that address.')
  })
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault()
  const result = parseAddress(input.value)
  if (result.error) return problem(result.error)
  input.blur()
  connect(result.origin)
})

window.clickerSetup.onmessage = (event) => {
  const { id, ok, value } = JSON.parse(event.data)
  const answer = waiting.get(id)
  waiting.delete(id)
  if (ok) answer?.resolve(value)
  else answer?.reject(new Error('refused'))
}

const theme = await call('getTheme').catch(() => null)
if (theme) document.documentElement.dataset.theme = theme
document.documentElement.dataset.ready = ''

const saved = await call('getAddress').catch(() => null)

window.__clickerBack = () => {
  if (!saved || document.querySelector('#connect').hidden) return false
  connect(saved)
  return true
}

if (saved && !new URLSearchParams(location.search).has('change')) connect(saved)
else edit(saved)

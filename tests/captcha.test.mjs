import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const SRC = readFileSync(new URL('../captcha-auto-bypass.user.js', import.meta.url), 'utf8')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, timeout = 6000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const v = fn()
    if (v) return v
    await wait(50)
  }
  return null
}

function boot(html, url, store = {}, extra = {}) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  w.unsafeWindow = w
  w.GM_getValue = (k, d) => (k in store ? store[k] : d)
  w.GM_setValue = (k, v) => {
    store[k] = v
  }
  w.GM_log = () => {}
  w.menus = {}
  w.GM_registerMenuCommand = (label, fn) => {
    w.menus[label] = fn
  }
  Object.assign(w, extra)
  w.eval(SRC)
  return new Promise((resolve) => {
    if (w.document.readyState === 'loading') {
      w.document.addEventListener('DOMContentLoaded', () => resolve(w), { once: true })
    } else resolve(w)
  })
}
const hudOf = (w) => [...w.document.querySelectorAll('div')].find((d) => d.style.zIndex === '2147483647')

// ---- turnstile (adapted from turnstile-auto-bypass) ------------------------
const CF = 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/1'

test('turnstile: clicks a checkbox inside a closed shadow root with a trusted-looking event', async () => {
  const w = await boot('<div id="host"></div>', CF)
  const root = w.document.getElementById('host').attachShadow({ mode: 'closed' })
  root.innerHTML = '<label class="cb-lb"><input type="checkbox"></label>'
  const input = root.querySelector('input')
  let trusted = false
  let clicks = 0
  input.addEventListener('click', (e) => {
    clicks++
    if (e.isTrusted) trusted = true
  })
  assert.ok(await until(() => input.checked), 'checkbox should end up checked')
  assert.ok(clicks > 0)
  assert.equal(trusted, true, 'isTrusted must be spoofed during the click')
})

test('turnstile: stops after the checkbox is checked and does not toggle it back', async () => {
  const w = await boot('<div id="host"></div>', CF)
  const root = w.document.getElementById('host').attachShadow({ mode: 'closed' })
  root.innerHTML = '<label><input type="checkbox"></label>'
  const input = root.querySelector('input')
  await until(() => input.checked)
  await wait(2600)
  assert.equal(input.checked, true)
})

test('turnstile: page side fires change and auto-submits when a token arrives', async () => {
  const w = await boot(
    '<form><div class="cf-turnstile" data-sitekey="0x4AAA"></div><input type="hidden" name="cf-turnstile-response"><button type="submit">go</button></form>',
    'https://example.com/',
    { 'submit:example.com': true }
  )
  const input = w.document.querySelector('[name="cf-turnstile-response"]')
  let changed = false
  let submitted = false
  input.addEventListener('change', () => (changed = true))
  w.document.querySelector('button').addEventListener('click', (e) => {
    e.preventDefault()
    submitted = true
  })
  input.value = 'tok123'
  assert.ok(await until(() => changed, 4000), 'change event expected')
  assert.ok(await until(() => submitted, 4000), 'auto-submit expected')
})

test('does nothing when disabled for the host', async () => {
  const w = await boot('<div class="cf-turnstile" data-sitekey="0x4AAA"></div>', 'https://example.com/', {
    'on:example.com': false,
  })
  await wait(1500)
  assert.equal(hudOf(w), undefined)
})

test('turnstile: ignores hCaptcha UUID sitekeys on a page without a widget', async () => {
  const w = await boot('<div data-sitekey="10000000-ffff-ffff-ffff-000000000001"></div>', 'https://example.com/')
  await wait(1500)
  assert.equal(hudOf(w), undefined)
})

test('turnstile: module toggle off leaves the frame alone', async () => {
  const w = await boot('<div id="host"></div>', CF, { 'mod:turnstile': false })
  const root = w.document.getElementById('host').attachShadow({ mode: 'closed' })
  root.innerHTML = '<input type="checkbox">'
  await wait(1800)
  assert.equal(root.querySelector('input').checked, false)
})

// ---- per-provider checkbox frames -----------------------------------------
async function frameCheckbox(url, html, sel, store) {
  const w = await boot(html, url, store)
  const box = w.document.querySelector(sel)
  let trusted = false
  box.addEventListener('click', (e) => {
    trusted = e.isTrusted
    box.setAttribute('aria-checked', 'true')
  })
  await until(() => box.getAttribute('aria-checked') === 'true', 3000)
  return { checked: box.getAttribute('aria-checked') === 'true', trusted }
}

test('recaptcha: ticks #recaptcha-anchor in the anchor frame', async () => {
  const r = await frameCheckbox(
    'https://www.google.com/recaptcha/api2/anchor?k=x',
    '<span id="recaptcha-anchor" role="checkbox" aria-checked="false"></span>',
    '#recaptcha-anchor'
  )
  assert.deepEqual(r, { checked: true, trusted: true })
})

test('recaptcha: page side fires change when the token arrives', async () => {
  const w = await boot('<div class="g-recaptcha" data-sitekey="abc"></div><textarea name="g-recaptcha-response"></textarea>', 'https://example.com/')
  const t = w.document.querySelector('textarea')
  let changed = false
  t.addEventListener('change', () => (changed = true))
  t.value = 'tok'
  assert.ok(await until(() => changed, 3000))
})

test('hcaptcha: ticks #checkbox in the hCaptcha frame', async () => {
  const r = await frameCheckbox(
    'https://newassets.hcaptcha.com/captcha/v1/x/static/hcaptcha.html',
    '<div id="checkbox" role="checkbox" aria-checked="false"></div>',
    '#checkbox'
  )
  assert.deepEqual(r, { checked: true, trusted: true })
})

test('hcaptcha: module toggle off skips the frame', async () => {
  const r = await frameCheckbox(
    'https://newassets.hcaptcha.com/captcha/v1/x/static/hcaptcha.html',
    '<div id="checkbox" role="checkbox" aria-checked="false"></div>',
    '#checkbox',
    { 'mod:hcaptcha': false }
  )
  assert.equal(r.checked, false)
})

test('funcaptcha: presses the Begin button in the Arkose frame', async () => {
  const w = await boot('<button>Begin puzzle</button>', 'https://client-api.arkoselabs.com/fc/gc/')
  let clicked = false
  w.document.querySelector('button').addEventListener('click', () => (clicked = true))
  assert.ok(await until(() => clicked, 3000))
})

test('funcaptcha: page side fires change on the token field', async () => {
  const w = await boot('<input id="FunCaptcha-Token">', 'https://example.com/')
  const t = w.document.getElementById('FunCaptcha-Token')
  let changed = false
  t.addEventListener('change', () => (changed = true))
  t.value = 'tok'
  assert.ok(await until(() => changed, 3000))
})

test('geetest: drags the slider handle in the GeeTest frame', async () => {
  const w = await boot(
    '<div class="geetest_slider"><div class="geetest_slider_button"></div></div>',
    'https://static.geetest.com/static/x.html'
  )
  const moves = []
  const h = w.document.querySelector('.geetest_slider_button')
  h.addEventListener('pointermove', (e) => moves.push(e.clientX))
  let up = false
  h.addEventListener('pointerup', () => (up = true))
  assert.ok(await until(() => up, 5000), 'drag must finish with pointerup')
  assert.ok(moves.length >= 20 && moves.at(-1) > moves[0], 'handle moved right')
})

// ---- awswaf (adapted from awswaf-auto-bypass) -----------------------------
const AWS = 'https://abc123.captcha.awswaf.com/captcha'

test('awswaf: presses and holds the button in the AWS WAF frame', async () => {
  const w = await boot('<button class="aws-waf-captcha-button">Press and hold</button>', AWS)
  const b = w.document.querySelector('button')
  let down = 0
  let held = 0
  let trusted = false
  b.addEventListener('pointerdown', (e) => {
    down = Date.now()
    trusted = e.isTrusted
  })
  b.addEventListener('pointerup', () => {
    if (down) held = Date.now() - down
  })
  assert.ok(await until(() => held, 8000), 'hold must end with pointerup')
  w.close()
  assert.ok(held >= 2700, `held ${held} ms`)
  assert.equal(trusted, true, 'isTrusted must be spoofed during the hold')
})

test('awswaf: module toggle off leaves the frame alone', async () => {
  const w = await boot('<button>Press &amp; hold</button>', AWS, { 'mod:awswaf': false })
  let down = false
  w.document.querySelector('button').addEventListener('pointerdown', () => (down = true))
  await wait(2000)
  w.close()
  assert.equal(down, false)
})

test('aiSolver: menu fills a text CAPTCHA from the AI answer', async () => {
  let body
  const w = await boot(
    '<img src="https://example.com/captcha.png"><input name="captcha">',
    'https://example.com/',
    {},
    {
      fetch: async (_u, init) => {
        body = JSON.parse(init.body)
        return { ok: true, json: async () => ({ choices: [{ message: { content: 'ab-12' } }] }) }
      },
    }
  )
  w.localStorage.setItem('shared-ai-key', 'k')
  assert.equal(typeof w.menus['AI solver: solve CAPTCHA now'], 'function')
  await w.menus['AI solver: solve CAPTCHA now']()
  assert.equal(w.document.querySelector('input').value, 'ab12')
  assert.equal(body.model, 'gpt-4o-mini')
})

test('menu exposes one toggle per module, on by default', async () => {
  const w = await boot('<p></p>', 'https://example.com/')
  for (const m of ['Cloudflare Turnstile', 'reCAPTCHA', 'hCaptcha', 'Arkose FunCaptcha', 'GeeTest slider', 'AWS WAF press-and-hold', 'AI text/grid solver']) {
    assert.ok(w.menus[`${m}: ON`], m)
  }
})

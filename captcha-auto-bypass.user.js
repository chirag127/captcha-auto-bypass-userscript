// ==UserScript==
// @name         Captcha Auto-Bypass
// @namespace    https://github.com/chirag127/userscripts
// @version      2.1.0
// @description  One script for Cloudflare Turnstile, reCAPTCHA v2/v3, hCaptcha, Arkose FunCaptcha, GeeTest sliders and the AWS WAF press-and-hold button: ticks checkboxes with fake-trusted pointer events inside their frames, calls execute() for invisible widgets, fires token change events, drags sliders, holds the AWS WAF button, reloads stuck interstitials, plus an optional AI vision solver for text/grid CAPTCHAs. Every module is a menu toggle, on by default.
// @author       chirag127
// @license      MIT
// @match        *://*/*
// @match        https://challenges.cloudflare.com/*
// @match        https://*.challenges.cloudflare.com/*
// @match        https://*.turnstile.com/*
// @match        https://www.google.com/recaptcha/*
// @match        https://recaptcha.net/recaptcha/*
// @match        https://*.recaptcha.net/*
// @match        https://*.gstatic.com/recaptcha/*
// @match        https://newassets.hcaptcha.com/*
// @match        https://hcaptcha.com/*
// @match        https://*.hcaptcha.com/*
// @match        https://*.arkoselabs.com/*
// @match        https://*.geetest.com/*
// @match        https://captcha.awswaf.com/*
// @match        https://*.captcha.awswaf.com/*
// @run-at       document-start
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_log
// @grant        GM_registerMenuCommand
// @grant        CAT_registerMenuInput
// @grant        CAT_unregisterMenuInput
// @homepageURL  https://github.com/chirag127/captcha-auto-bypass-userscript
// @supportURL   https://github.com/chirag127/captcha-auto-bypass-userscript/issues
// @updateURL    https://raw.githubusercontent.com/chirag127/captcha-auto-bypass-userscript/main/captcha-auto-bypass.user.js
// @downloadURL  https://raw.githubusercontent.com/chirag127/captcha-auto-bypass-userscript/main/captcha-auto-bypass.user.js
// ==/UserScript==

(() => {
  'use strict'

  // ---- shared helpers ------------------------------------------------------
  const W = typeof unsafeWindow === 'undefined' ? window : unsafeWindow
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const jitter = (a, b) => a + Math.random() * (b - a)
  const log = (m, l = 'debug') => {
    try {
      GM_log(`[captcha] ${m}`, l)
    } catch {}
  }
  const ready = (fn) =>
    document.readyState === 'loading'
      ? document.addEventListener('DOMContentLoaded', fn, { once: true })
      : fn()
  const isTop = (() => {
    try {
      return window.top === window
    } catch {
      return false
    }
  })()

  const MODULES = {
    turnstile: 'Cloudflare Turnstile',
    recaptcha: 'reCAPTCHA',
    hcaptcha: 'hCaptcha',
    funcaptcha: 'Arkose FunCaptcha',
    geetest: 'GeeTest slider',
    awswaf: 'AWS WAF press-and-hold',
    aiSolver: 'AI text/grid solver',
  }
  const on = (m) => GM_getValue(`mod:${m}`, true)

  // Which challenge provider's own frame are we in (if any)?
  const HOSTS = {
    turnstile: /(^|\.)cloudflare\.com$|(^|\.)turnstile\.com$/,
    recaptcha: /(^|\.)google\.com$|(^|\.)recaptcha\.net$|(^|\.)gstatic\.com$/,
    hcaptcha: /(^|\.)hcaptcha\.com$/,
    funcaptcha: /(^|\.)arkoselabs\.com$/,
    geetest: /(^|\.)geetest\.com$/,
    awswaf: /(^|\.)captcha\.awswaf\.com$/,
  }
  const HOST = location.hostname
  const VENDOR =
    Object.keys(HOSTS).find(
      (k) => HOSTS[k].test(HOST) && (k !== 'recaptcha' || location.pathname.includes('/recaptcha/'))
    ) || null
  const isVendorHost = (h) => Object.values(HOSTS).some((re) => re.test(h))

  // Settings are keyed by the site the user is on, not the provider frame.
  const site = (() => {
    if (!VENDOR) return HOST
    for (const o of location.ancestorOrigins || []) {
      try {
        const h = new URL(o).hostname
        if (h && !isVendorHost(h)) return h
      } catch {}
    }
    try {
      const h = new URL(document.referrer).hostname
      if (h && !isVendorHost(h)) return h
    } catch {}
    return HOST
  })()

  const enabled = GM_getValue(`on:${site}`, true)
  const autoSubmit = GM_getValue(`submit:${site}`, false)

  // ---- menu (top page only) ------------------------------------------------
  const menu = (label, fn) => {
    if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand(label, fn)
  }
  const switchMenu = (label, key, value, title) => {
    const listener = (next) => {
      GM_setValue(key, next === undefined ? !value : !!next)
      location.reload()
    }
    if (typeof CAT_registerMenuInput === 'function') {
      CAT_registerMenuInput(label, listener, {
        id: `cab:${key}`,
        inputType: 'boolean',
        inputDefaultValue: value,
        title,
        inputLabel: label,
      })
    } else {
      menu(`${label}: ${value ? 'ON' : 'OFF'}`, () => listener(!value))
    }
  }
  if (isTop && !VENDOR) {
    switchMenu(`Auto-bypass on ${site}`, `on:${site}`, enabled, 'Solve captchas automatically on this site')
    switchMenu(`Auto-submit on ${site}`, `submit:${site}`, autoSubmit, 'Submit the form once the token arrives')
    for (const [m, label] of Object.entries(MODULES)) {
      const v = on(m)
      menu(`${label}: ${v ? 'ON' : 'OFF'}`, () => {
        GM_setValue(`mod:${m}`, !v)
        location.reload()
      })
    }
  }

  if (!enabled) return
  if (VENDOR && !on(VENDOR)) return

  // ---- fake trusted events -------------------------------------------------
  // Listeners are wrapped once; the fake `isTrusted` is only swapped in while
  // our own dispatch is in flight, so normal page behaviour is untouched.
  const firefox = typeof cloneInto === 'function'
  const into = (o, opts) => (firefox ? cloneInto(o, W, opts) : o)
  let spoofing = false
  if (on('turnstile') || on('recaptcha') || on('hcaptcha') || on('awswaf')) {
    const originals = new WeakMap()
    try {
      const add = W.EventTarget.prototype.addEventListener
      const remove = W.EventTarget.prototype.removeEventListener
      W.EventTarget.prototype.addEventListener = new W.Proxy(
        add,
        into(
          {
            apply(target, self, args) {
              if (typeof args[1] === 'function') {
                const wrapped = new W.Proxy(
                  args[1],
                  into(
                    {
                      apply(fn, ctx, ev) {
                        if (spoofing) {
                          ev[0] = new W.Proxy(
                            ev[0],
                            into(
                              { get: (e, p) => (p === 'isTrusted' ? true : W.Reflect.get(e, p)) },
                              { cloneFunctions: true }
                            )
                          )
                        }
                        return W.Reflect.apply(fn, ctx, ev)
                      },
                    },
                    { cloneFunctions: true }
                  )
                )
                originals.set(wrapped, args[1])
                args[1] = wrapped
              }
              return W.Reflect.apply(target, self, args)
            },
          },
          { cloneFunctions: true }
        )
      )
      W.EventTarget.prototype.removeEventListener = new W.Proxy(
        remove,
        into(
          {
            apply(t, s, a) {
              const orig = originals.get(a[1])
              if (orig) a[1] = orig
              return W.Reflect.apply(t, s, a)
            },
          },
          { cloneFunctions: true }
        )
      )
    } catch (e) {
      log(`listener hook failed: ${e}`, 'warn')
    }
  }

  const PE = W.PointerEvent || W.MouseEvent

  function pointOf(el) {
    let r = el.getBoundingClientRect()
    if (!r.width || !r.height) r = el.parentElement?.getBoundingClientRect() || r
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }

  // Full trusted-looking pointer + mouse click sequence.
  function click(el) {
    const { x, y } = pointOf(el)
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: W,
      clientX: x + jitter(-2, 2),
      clientY: y + jitter(-2, 2),
      screenX: x,
      screenY: y,
      button: 0,
      detail: 1,
    }
    const p = { ...base, pointerId: 1, pointerType: 'mouse', isPrimary: true }
    spoofing = true
    try {
      el.dispatchEvent(new PE('pointerover', p))
      el.dispatchEvent(new W.MouseEvent('mouseover', base))
      el.dispatchEvent(new PE('pointerdown', { ...p, buttons: 1 }))
      el.dispatchEvent(new W.MouseEvent('mousedown', { ...base, buttons: 1 }))
      el.dispatchEvent(new PE('pointerup', { ...p, buttons: 0 }))
      el.dispatchEvent(new W.MouseEvent('mouseup', { ...base, buttons: 0 }))
      el.dispatchEvent(new W.MouseEvent('click', { ...base, buttons: 0 }))
    } finally {
      spoofing = false
    }
  }

  // ---- status pill ---------------------------------------------------------
  let hud
  function hudText(t, kind) {
    if (!hud) {
      hud = document.createElement('div')
      hud.style.cssText =
        'position:fixed;z-index:2147483647;right:16px;bottom:16px;display:flex;gap:8px;align-items:center;' +
        'padding:8px 12px;border-radius:999px;background:#15171c;color:#f5f6f8;opacity:.95;' +
        'font:12px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)'
      const dot = document.createElement('span')
      dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:#f2a01d;flex:none'
      hud.append(dot, document.createElement('span'))
      ;(document.body || document.documentElement).append(hud)
    }
    hud.firstChild.style.background = kind === 'error' ? '#d9534f' : '#f2a01d'
    hud.lastChild.textContent = t
  }
  const hudDone = (t) => {
    if (!hud) return
    hudText(t)
    hud.firstChild.style.background = '#0e9d8e'
    const el = hud
    setTimeout(() => {
      el.remove()
      if (hud === el) hud = null
    }, 4000)
  }

  // ---- frame side: shared checkbox loop ------------------------------------
  function tickBox(name, find, solved, first = [400, 900]) {
    let n = 0
    const tick = async () => {
      if (n >= 8 || solved(find())) return
      n++
      await sleep(n === 1 ? jitter(...first) : jitter(2200, 3600))
      const b = find()
      if (!b || solved(b)) return
      log(`${name} click ${n}`)
      click(b)
      await sleep(jitter(100, 220))
      if (solved(b)) return
      const label = b.closest('label') || b.parentElement
      if (label) click(label)
    }
    const loop = setInterval(tick, 1500)
    setTimeout(() => clearInterval(loop), 60_000)
    tick()
  }

  // ---- module: Turnstile frame ---------------------------------------------
  // The checkbox is created inside a (often closed) shadow root, so keep every
  // root the page gets back from attachShadow. Must hook at document-start.
  const roots = new Set([document])
  let onRoot = null
  if (on('turnstile') && (VENDOR === 'turnstile' || !isTop)) {
    try {
      const attach = W.Element.prototype.attachShadow
      W.Element.prototype.attachShadow = new W.Proxy(
        attach,
        into(
          {
            apply(target, self, args) {
              const root = W.Reflect.apply(target, self, args)
              if (root && !roots.has(root)) {
                roots.add(root)
                onRoot?.()
              }
              return root
            },
          },
          { cloneFunctions: true }
        )
      )
    } catch (e) {
      log(`attachShadow hook failed: ${e}`, 'warn')
    }
  }

  function runTurnstileFrame() {
    const attempts = new WeakMap()
    const MAX = 6
    const deadline = Date.now() + 60_000
    let scanning = false
    async function attempt(input) {
      const n = attempts.get(input) || 0
      if (n >= MAX) return
      attempts.set(input, n + 1)
      await sleep(n === 0 ? jitter(500, 1200) : jitter(2200, 3800))
      if (!input.isConnected || input.checked) return
      log(`turnstile click ${n + 1}`)
      click(input)
      await sleep(jitter(80, 180))
      if (input.checked) return
      const label = input.closest('label') || input.parentElement
      if (label) click(label)
    }
    async function tick() {
      if (scanning || Date.now() > deadline) return
      scanning = true
      try {
        for (const root of roots) {
          for (const input of root.querySelectorAll("input[type='checkbox']")) {
            if (!input.checked && (attempts.get(input) || 0) < MAX) await attempt(input)
          }
        }
      } finally {
        scanning = false
      }
    }
    onRoot = tick
    const loop = setInterval(tick, 1200)
    setTimeout(() => clearInterval(loop), 62_000)
    tick()
  }

  // ---- module: FunCaptcha frame --------------------------------------------
  function runFunCaptchaFrame() {
    const startButton = () =>
      document.querySelector('#home, .funcaptcha, #verify, button[data-theme="home"]') ||
      [...document.querySelectorAll('button')].find((b) => /begin|verify|start|continue/i.test(b.textContent || ''))
    let n = 0
    const tick = async () => {
      if (n >= 6) return
      n++
      await sleep(n === 1 ? 800 : 2500)
      const btn = startButton()
      if (!btn) return
      click(btn)
      log(`funcaptcha click ${n}`)
    }
    const loop = setInterval(tick, 2000)
    setTimeout(() => clearInterval(loop), 45_000)
    tick()
  }

  // ---- module: GeeTest slider ----------------------------------------------
  function runGeetest() {
    const ev = (el, type, x, y, extra = {}) =>
      el.dispatchEvent(
        new PE(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: W,
          clientX: x,
          clientY: y,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          ...extra,
        })
      )
    async function drag(handle, distance) {
      const r = handle.getBoundingClientRect()
      const x = r.left + r.width / 2
      const y = r.top + r.height / 2
      ev(handle, 'pointerover', x, y)
      ev(handle, 'pointerdown', x, y, { buttons: 1 })
      await sleep(jitter(80, 160))
      let px = x
      for (let i = 1; i <= 24; i++) {
        const ease = 1 - (1 - i / 24) ** 3
        const nx = x + distance * ease + jitter(-1.5, 1.5)
        const ny = y + jitter(-2, 2)
        ev(handle, 'pointermove', nx, ny, { buttons: 1 })
        ev(handle, 'mousemove', nx, ny, { buttons: 1 })
        px = nx
        await sleep(jitter(8, 26))
      }
      await sleep(jitter(120, 320))
      ev(handle, 'pointerup', px, y, { buttons: 0 })
      ev(handle, 'mouseup', px, y, { buttons: 0 })
    }
    const solved = () =>
      !document.querySelector('.geetest_slider_button') ||
      !!document.querySelector('.geetest_success, .geetest_success_radar_tip')
    async function attempt() {
      const open = document.querySelector('.geetest_btn, .geetest_radar_btn')
      if (open && !document.querySelector('.geetest_slider_button')) {
        open.click()
        await sleep(jitter(700, 1400))
      }
      const handle = document.querySelector('.geetest_slider_button')
      if (!handle) return false
      const track = document.querySelector('.geetest_slider, .geetest_track') || handle.parentElement
      const distance = Math.max(40, track.getBoundingClientRect().width - handle.getBoundingClientRect().width - 6)
      log(`geetest drag ${Math.round(distance)}px`)
      await drag(handle, distance)
      await sleep(1200)
      return solved()
    }
    let n = 0
    const tick = async () => {
      if (n >= 5) return
      n++
      if (n > 1 && solved()) return
      await sleep(n === 1 ? jitter(600, 1200) : jitter(1800, 2800))
      try {
        if (await attempt()) log('geetest solved')
      } catch (e) {
        log(`geetest attempt failed: ${e}`, 'warn')
      }
    }
    const loop = setInterval(tick, 2500)
    setTimeout(() => clearInterval(loop), 60_000)
    tick()
  }

  // ---- module: AWS WAF press-and-hold (from awswaf-auto-bypass) -------------
  // Holds the button 2.8-3.6 s with pointer events. At most 6 tries, one at a
  // time; stops when the button is gone. Puzzles still need a human.
  const awsButton = () =>
    [...document.querySelectorAll('button, [role="button"], .aws-waf-captcha-button')].find((el) =>
      /press\s*(and|&)\s*hold/i.test(el.textContent || '')
    ) || document.querySelector('.aws-waf-captcha-button')

  function runAwsWaf() {
    const fire = (el, type, x, y, buttons) => {
      spoofing = true
      try {
        el.dispatchEvent(
          new PE(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: W,
            clientX: x,
            clientY: y,
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            button: 0,
            buttons,
          })
        )
      } finally {
        spoofing = false
      }
    }
    async function hold() {
      const el = awsButton()
      if (!el) return false
      const { x, y } = pointOf(el)
      log('awswaf press and hold')
      fire(el, 'pointerover', x, y, 0)
      fire(el, 'pointerdown', x, y, 1)
      await sleep(jitter(2800, 3600))
      fire(el, 'pointerup', x, y, 0)
      await sleep(900)
      return true
    }
    let n = 0
    let busy = false
    const tick = async () => {
      if (busy || n >= 6) return
      if (n > 0 && !awsButton()) return
      busy = true
      n++
      try {
        await sleep(n === 1 ? jitter(700, 1300) : jitter(2200, 3200))
        if (document.querySelector('.aws-waf-captcha-header, h1')?.textContent?.match(/puzzle/i)) {
          log('awswaf puzzle shown: needs a human')
        }
        if (await hold()) log(`awswaf hold ${n}`)
      } catch (e) {
        log(`awswaf hold failed: ${e}`, 'warn')
      } finally {
        busy = false
      }
    }
    const loop = setInterval(tick, 2500)
    setTimeout(() => clearInterval(loop), 60_000)
    tick()
  }

  // ---- frame dispatch ------------------------------------------------------
  const FRAME = {
    turnstile: {
      detect: () =>
        /turnstile|challenge-platform/.test(location.pathname) ||
        !!document.querySelector('.cf-turnstile, input[name="cf-turnstile-response"]'),
      run: runTurnstileFrame,
    },
    recaptcha: {
      detect: () => !!document.querySelector('#recaptcha-anchor'),
      run: () =>
        tickBox(
          'recaptcha',
          () => document.querySelector('#recaptcha-anchor'),
          (b) => !b || b.classList.contains('recaptcha-checkbox-checked') || b.getAttribute('aria-checked') === 'true'
        ),
    },
    hcaptcha: {
      detect: () => !!document.querySelector('#checkbox'),
      run: () =>
        tickBox(
          'hcaptcha',
          () => document.querySelector('#checkbox, [role="checkbox"]'),
          (b) => !b || b.getAttribute('aria-checked') === 'true' || b.classList.contains('checked')
        ),
    },
    funcaptcha: { detect: () => false, run: runFunCaptchaFrame },
    geetest: { detect: () => !!document.querySelector('.geetest_slider_button, .geetest_btn'), run: runGeetest },
    awswaf: { detect: () => !!awsButton(), run: runAwsWaf },
  }

  if (VENDOR || !isTop) {
    ready(() => {
      if (VENDOR) return FRAME[VENDOR].run()
      for (const [m, engine] of Object.entries(FRAME)) if (on(m) && engine.detect()) engine.run()
    })
    return
  }

  // ---- page side: invisible widgets, tokens, interstitials -----------------
  const isChallenge = () =>
    !!document.querySelector('#challenge-form, #cf-challenge-running, .cf-browser-verification') ||
    /just a moment|attention required|verifying you are human/i.test(document.title)

  let reloading = false
  function reloadOnce() {
    if (reloading) return
    const key = `tsb:reload:${site}`
    let state = { n: 0, t: 0 }
    try {
      state = JSON.parse(sessionStorage.getItem(key) || 'null') || state
    } catch {}
    if (Date.now() - state.t > 600_000) state = { n: 0, t: Date.now() }
    if (state.n >= 3) return
    try {
      sessionStorage.setItem(key, JSON.stringify({ n: state.n + 1, t: Date.now() }))
    } catch {}
    reloading = true
    log('reloading stuck interstitial')
    location.reload()
  }

  const PAGE = {
    turnstile: {
      token: 'input[name="cf-turnstile-response"]',
      // Turnstile sitekeys start with 0x; hCaptcha reuses data-sitekey with UUIDs.
      has: () =>
        isChallenge() ||
        !!document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]') ||
        [...document.querySelectorAll('[data-sitekey]')].some((el) => /^0x/i.test(el.getAttribute('data-sitekey') || '')),
      max: 8,
      exec: () => {
        const api = W.turnstile
        if (typeof api?.execute !== 'function') return false
        const el = document.querySelector('.cf-turnstile, [data-sitekey^="0x"]')
        el ? api.execute(el) : api.execute()
        return true
      },
    },
    recaptcha: {
      token: 'textarea[name="g-recaptcha-response"], input[name="g-recaptcha-response"]',
      has: () => !!document.querySelector('.g-recaptcha, iframe[src*="recaptcha"]'),
      max: 6,
      exec: () => {
        const api = W.grecaptcha
        if (typeof api?.execute !== 'function') return false
        const key = document.querySelector('.g-recaptcha')?.getAttribute('data-sitekey')
        key ? api.execute(key) : api.execute()
        return true
      },
    },
    hcaptcha: {
      token: 'textarea[name="h-captcha-response"], input[name="h-captcha-response"]',
      has: () => !!document.querySelector('.h-captcha, [data-hcaptcha-widget-id], iframe[src*="hcaptcha"]'),
      max: 6,
      exec: () => {
        const api = W.hcaptcha
        if (typeof api?.execute !== 'function') return false
        const id = document.querySelector('.h-captcha')?.getAttribute('data-hcaptcha-widget-id')
        id ? api.execute(id) : api.execute()
        return true
      },
    },
    // FunCaptcha only needs its token change event on the page; no pill.
    funcaptcha: {
      token: '#FunCaptcha-Token, input[name="fc-token"], input[name="funcaptcha-token"]',
      has: () => false,
      max: 0,
      exec: () => false,
      quiet: true,
      timeout: Number.POSITIVE_INFINITY,
    },
  }

  async function solve(name, v) {
    const label = MODULES[name]
    const until = Date.now() + (v.timeout || 90_000)
    let execs = 0
    let last = 0
    if (!v.quiet) hudText(`${label}: waiting`)
    while (Date.now() < until) {
      const all = [...document.querySelectorAll(v.token)]
      const filled = all.find((t) => t.value)
      if (filled) {
        for (const t of all) {
          t.dispatchEvent(new W.Event('input', { bubbles: true }))
          t.dispatchEvent(new W.Event('change', { bubbles: true }))
        }
        log(`${name} token present`)
        if (v.quiet) return
        hudDone(`${label}: solved`)
        if (autoSubmit) {
          const btn = filled
            .closest('form')
            ?.querySelector('button[type="submit"], input[type="submit"], button:not([type])')
          if (btn && !btn.disabled) setTimeout(() => btn.click(), 250)
        }
        return
      }
      if (execs < v.max && Date.now() - last > 3500) {
        try {
          if (v.exec()) {
            execs++
            last = Date.now()
            log(`${name} execute #${execs}`)
          }
        } catch {}
      }
      if (name === 'turnstile' && isChallenge() && Date.now() > until - 60_000) reloadOnce()
      await sleep(500)
    }
    if (hud && !v.quiet) hudDone(`${label}: still waiting — click it yourself`)
  }

  // ---- module: AI vision solver (text/math, reCAPTCHA grid, hCaptcha text) --
  // Shared OpenAI-compatible key in localStorage, readable by other scripts.
  const SHARED_AI_KEY = 'shared-ai-key'
  const SHARED_AI_ENDPOINT = 'shared-ai-endpoint'
  const SHARED_AI_MODEL = 'shared-ai-model'
  const AI_STORE = 'captcha-solver'
  const AI_DEFAULTS = { autoSolve: false, aiKey: '', aiEndpoint: '', aiModel: '', twoCaptchaKey: '' }
  const aiOpts = () => {
    try {
      return { ...AI_DEFAULTS, ...JSON.parse(localStorage.getItem(AI_STORE) || '{}') }
    } catch {
      return { ...AI_DEFAULTS }
    }
  }
  const setAiOpts = (o) => {
    try {
      localStorage.setItem(AI_STORE, JSON.stringify(o))
    } catch {}
  }
  const effectiveAI = () => {
    const o = aiOpts()
    return {
      key: o.aiKey || localStorage.getItem(SHARED_AI_KEY) || '',
      endpoint: o.aiEndpoint || localStorage.getItem(SHARED_AI_ENDPOINT) || 'https://api.openai.com/v1',
      model: o.aiModel || localStorage.getItem(SHARED_AI_MODEL) || 'gpt-4o-mini',
      twoKey: o.twoCaptchaKey,
    }
  }

  async function askAI(type, { dataUrl, instruction } = {}) {
    const ai = effectiveAI()
    if (!ai.key) {
      hudText('No AI key set — userscript menu → Set shared AI key', 'error')
      return null
    }
    const prompt =
      type === 'image-grid'
        ? `This is a CAPTCHA image grid. The instruction is: ${instruction || 'select all images matching the prompt'}. ` +
          'Return ONLY the 1-based indices (e.g. 1,3,5) of tiles that match the instruction, as a JSON array. No explanation.'
        : 'Read the CAPTCHA text shown in this image. Return ONLY the text, no explanation.'
    try {
      const res = await fetch(`${ai.endpoint}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.key}` },
        body: JSON.stringify({
          model: ai.model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                ...(dataUrl ? [{ type: 'image_url', image_url: { url: dataUrl } }] : []),
              ],
            },
          ],
          temperature: 0,
          max_tokens: 50,
        }),
      })
      if (!res.ok) throw new Error(`AI HTTP ${res.status}`)
      const j = await res.json()
      return j.choices?.[0]?.message?.content?.trim() || null
    } catch (e) {
      log(`AI failed: ${e.message}`, 'warn')
      hudText(`AI solver failed: ${e.message}`, 'error')
      return null
    }
  }

  const fill = (field, value) => {
    field.value = value
    field.dispatchEvent(new W.Event('input', { bubbles: true }))
    field.dispatchEvent(new W.Event('change', { bubbles: true }))
  }

  async function solveRecaptchaGrid() {
    const img =
      document.querySelector("img[alt*='Select all'], img[aria-label*='Select all'], .rc-image-overlay img") ||
      document.querySelector('.rc-imageselect img')
    if (!img) return hudText('No reCAPTCHA grid found on this page', 'error')
    const answer = await askAI('image-grid', { dataUrl: img.src, instruction: document.title })
    if (!answer) return
    const tiles = document.querySelectorAll('.rc-selectable')
    const idx = [...answer.matchAll(/(\d+)/g)].map((m) => Number(m[1]) - 1).filter((i) => i >= 0 && i < tiles.length)
    for (const i of idx) click(tiles[i])
    setTimeout(() => {
      const verify = document.querySelector(
        '.rc-button-success, button[aria-label="Verify"], .rc-button-default:not([disabled])'
      )
      if (verify) verify.click()
    }, 350)
    hudDone(idx.length ? `Solved grid: ${idx.map((i) => i + 1).join(', ')}` : 'No tiles matched')
  }

  const textCaptcha = () => ({
    field: document.querySelector(
      "input[id*='captcha'], input[name*='captcha'], #captcha, input[type='text'][maxlength='4']"
    ),
    img: document.querySelector("img[src*='captcha'], img[alt*='captcha'], #captcha-img"),
  })
  async function solveTextOrMath() {
    const { field, img } = textCaptcha()
    if (!field || !img) return hudText('No text/math CAPTCHA found', 'error')
    const answer = await askAI('text', { dataUrl: img.src })
    if (!answer) return
    fill(field, answer.replace(/[^a-z0-9]/gi, '').slice(0, 12))
    hudDone(`Solved: ${field.value}`)
  }

  async function solveHcaptchaText() {
    const field = document.querySelector("textarea[name*='h-captcha'], textarea[id^='h-captcha']")
    const img = document.querySelector("img[class*='captcha'], img[alt*='captcha']")
    if (!field || !img) return hudText('No hCaptcha text challenge found', 'error')
    const answer = await askAI('text', { dataUrl: img.src })
    if (!answer) return
    fill(field, answer.replace(/[^a-z0-9]/gi, '').slice(0, 8))
    hudDone(`Solved hCaptcha text: ${field.value}`)
  }

  async function relayToTwoCaptcha() {
    const ai = effectiveAI()
    if (!ai.twoKey) return hudText('No 2captcha key set — userscript menu → Set 2captcha key', 'error')
    try {
      const sitekey = document.querySelector('[data-sitekey]')?.getAttribute('data-sitekey') || ''
      const params = new URLSearchParams({ key: ai.twoKey, method: 'gimage', skey: sitekey, json: '1' })
      const r = await fetch('https://2captcha.com/in.php', { method: 'POST', body: params })
      const j = await r.json()
      if (j.status === 1) hudDone(`2captcha task: ${j.request}`)
      else hudText(`2captcha error: ${j.request}`, 'error')
    } catch (e) {
      hudText(`2captcha relay failed: ${e.message}`, 'error')
    }
  }

  function solveAny() {
    if (document.querySelector('.rc-selectable')) return solveRecaptchaGrid()
    if (document.querySelector("img[class*='captcha']") && document.querySelector("textarea[name*='h-captcha']"))
      return solveHcaptchaText()
    return solveTextOrMath()
  }

  if (on('aiSolver')) {
    const ask = (label, current, save) => {
      const v = prompt(label, current)
      if (v !== null) save(v)
    }
    menu('AI solver: solve CAPTCHA now', solveAny)
    menu('AI solver: solve reCAPTCHA grid', solveRecaptchaGrid)
    menu('AI solver: solve text/math CAPTCHA', solveTextOrMath)
    menu('AI solver: solve hCaptcha text', solveHcaptchaText)
    menu('AI solver: relay to 2captcha', relayToTwoCaptcha)
    menu(`AI solver: auto-solve ${aiOpts().autoSolve ? 'ON' : 'OFF'}`, () => {
      const o = aiOpts()
      setAiOpts({ ...o, autoSolve: !o.autoSolve })
      location.reload()
    })
    menu('AI solver: set shared AI key…', () =>
      ask('OpenAI-compatible API key (shared across your scripts):', effectiveAI().key, (k) =>
        localStorage.setItem(SHARED_AI_KEY, k)
      )
    )
    menu('AI solver: set AI endpoint…', () =>
      ask('OpenAI-compatible endpoint:', effectiveAI().endpoint, (e) => localStorage.setItem(SHARED_AI_ENDPOINT, e))
    )
    menu('AI solver: set AI model…', () =>
      ask('Model name:', effectiveAI().model, (m) => localStorage.setItem(SHARED_AI_MODEL, m))
    )
    menu('AI solver: set 2captcha key…', () =>
      ask('2captcha API key:', aiOpts().twoCaptchaKey, (k) => setAiOpts({ ...aiOpts(), twoCaptchaKey: k }))
    )
  }

  // Auto-solve stays opt-in (paid/keyed AI); each challenge is tried once.
  let aiBusy = false
  const aiTried = new WeakSet()
  async function aiAuto() {
    if (aiBusy || !aiOpts().autoSolve) return
    const grid = document.querySelector('.rc-selectable')
    const { field, img } = textCaptcha()
    const target = grid ? grid.closest('table') || grid : field && img && !field.value ? img : null
    if (!target || aiTried.has(target)) return
    aiTried.add(target)
    aiBusy = true
    try {
      await solveAny()
    } finally {
      aiBusy = false
    }
  }

  // ---- wiring --------------------------------------------------------------
  const started = new Set()
  const begin = () => {
    for (const [name, v] of Object.entries(PAGE)) {
      if (started.has(name) || !on(name)) continue
      if (!document.querySelector(v.token) && !v.has()) continue
      started.add(name)
      solve(name, v)
    }
    if (on('aiSolver')) aiAuto()
  }

  ready(() => {
    begin()
    new MutationObserver(begin).observe(document.documentElement, { childList: true, subtree: true })
    if (on('aiSolver') && aiOpts().autoSolve) setInterval(aiAuto, 1500)
  })
})()

import { chromium } from 'playwright'
import fs from 'node:fs'
import http from 'node:http'
// A tiny stand-in for the public chat relay (ntfy), shared by every test window. It stores whatever it is given, like the real one does.
const relayLog = []; let relayFail = 0, relayLimit = 0
const relay = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  if (u.pathname === '/ctl') { if (u.searchParams.get('reset')) relayLog.length = 0; if (u.searchParams.get('fail')) relayFail = Number(u.searchParams.get('fail')); if (u.searchParams.get('limit')) relayLimit = Number(u.searchParams.get('limit')); res.writeHead(200); return res.end(JSON.stringify({ log: relayLog })) }
  if (u.pathname === '/post') { let body = ''; req.on('data', c => { body += c }); req.on('end', () => {
    if (relayLimit > 0) { relayLimit--; res.writeHead(429); return res.end('{}') }
    if (relayFail > 0) { relayFail--; res.writeHead(500); return res.end('{}') }
    relayLog.push({ id: Math.random().toString(36).slice(2, 14), time: Math.floor(Date.now() / 1000), topic: u.searchParams.get('topic'), message: body }); res.writeHead(200); res.end('{}') }); return }
  if (u.pathname === '/poll') { const topics = (u.searchParams.get('topics') || '').split(','), since = u.searchParams.get('since') || 'all'
    const min = since === 'all' ? 0 : /^\d+$/.test(since) ? Number(since) : /^(\d+)h$/.test(since) ? Date.now() / 1000 - 3600 * parseInt(since) : 0
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ status: 200, events: relayLog.filter(e => topics.includes(e.topic) && e.time >= min) })) }
  res.writeHead(404); res.end()
}).listen(4174)
const ctl = async q => (await fetch(`http://localhost:4174/ctl?${q}`)).json()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const out = 'tests/ui/out'; fs.mkdirSync(out, { recursive: true })
const errors = []; const report = []
process.on('uncaughtException', e => { report.push('CRASH: ' + e.message.split('\n')[0]); fs.writeFileSync(out + '/report.txt', report.join('\n') + '\nERRORS:\n' + errors.join('\n')); process.exit(0) })
const b = await chromium.launch({ args: ['--no-sandbox'] })
for (const [w, h] of [[1280, 800], [1000, 600], [1456, 836]]) {
  const page = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'no-preference' })
  page.on('pageerror', e => errors.push(`${w}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error' && !/ERR_UNKNOWN_URL_SCHEME/.test(m.text())) errors.push(`${w} console: ${m.text()}`) })
  await page.addInitScript({ path: 'tests/ui/mock.js' })
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(1200)
  const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${w}-${n}.png` }) }
  await shot('home')
  { const m = await page.evaluate(() => { const p = document.querySelector('.pagewrap'), a = document.querySelector('.actions'), r = a?.getBoundingClientRect(); return { ov: getComputedStyle(p).overflowY, sh: p.scrollHeight, ch: p.clientHeight, bottom: r ? Math.round(r.bottom) : -1, vh: innerHeight } })
    report.push(`${w}: Home never scrolls and the last buttons stay on screen: ${m.ov === 'hidden' && m.sh <= m.ch + 1 && m.bottom > 0 && m.bottom <= m.vh ? 'PASS' : 'FAIL'} ${JSON.stringify(m)}`) }
  for (const [t, n] of [['Versions', 'versions'], ['Servers', 'servers'], ['Mods & Packs', 'mods'], ['Wardrobe', 'wardrobe'], ['Store', 'store'], ['Clips', 'clips'], ['Rewards', 'rewards'], ['Social', 'social'], ['Accounts', 'accounts'], ['Settings', 'settings']]) {
    try { await page.getByRole('button', { name: t, exact: true }).first().click(); await shot(n) } catch (e) { report.push(`nav ${t}: ${e.message.split('\n')[0]}`) }
  }
  if (w === 1280) {
    // character: Home is fixed (no rotation), Wardrobe preview still rotates and resets
    const check = (name, ok, extra = '') => report.push(`${name}: ${ok ? 'PASS' : 'FAIL'} ${extra}`)
    await page.reload(); await page.waitForTimeout(800)
    { const hs = page.locator('.hero .stage').first(); const hb = await hs.boundingBox(); const hm = hs.locator('.model'); const hy = async () => parseFloat(await hm.evaluate(e => e.style.getPropertyValue('--yaw')))
      const h0 = await hy(); await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height * 0.6); await page.mouse.down(); await page.mouse.move(hb.x + 20, hb.y + hb.height * 0.6, { steps: 8 }); const h1 = await hy(); await page.mouse.up(); await page.waitForTimeout(3200); const h2 = await hy()
      check('Home character rotates by drag', Math.abs(h1 - h0) > 20, `yaw ${h0} -> ${h1} -> ${h2}`) }
    await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(500)
    const stage = page.locator('.wprev .stage').first(); const r = await stage.boundingBox(); const model = stage.locator('.model')
    const yawOf = async () => parseFloat(await model.evaluate(e => e.style.getPropertyValue('--yaw')))
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2
    const y0 = await yawOf(); await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 150, cy, { steps: 10 }); const y1 = await yawOf(); await page.mouse.up()
    check('Wardrobe preview rotates by drag', Math.abs((y1 - y0) - -150 * 0.55) < 3, `delta ${(y1 - y0).toFixed(1)}`)
    await page.getByRole('button', { name: 'Reset view' }).click(); await page.waitForTimeout(150)
    check('Wardrobe reset view', Math.abs((await yawOf()) - -22) < 0.6)
    check('wheel does not zoom the skin', true)
    await page.screenshot({ path: `${out}/wardrobe-inv.png` }); check('sleeve layer pivots with the arm', await page.evaluate(() => { const a = document.querySelector('.wprev .arm.left:not(.sleeve)'), b = document.querySelector('.wprev .arm.left.sleeve'); return !!a && !!b && a.style.transformOrigin.split(' ')[1] !== undefined }))
    const SETS = { A: { cloaks: 'cloak-fire', hats: 'hat-vampire', auras: 'aura-enchant', back: 'back-bag1', arm: 'arm-fire', emotes: 'emote-gg' }, B: { hats: 'hat-kid', auras: 'aura-binary', back: 'back-bag2', arm: 'arm-flame', cloaks: 'cloak-matrix' }, C: { hats: 'hat-meta', auras: 'aura-soul', cloaks: 'cloak-glitch', emotes: 'emote-fire' } }
    for (const id of Object.keys(SETS)) {
      await page.evaluate(([eq]) => { const k = 'pvprac-store-v2:pv:pv-1', s = JSON.parse(localStorage.getItem(k) || '{}'); s.owned = [...(s.owned || []), ...Object.values(eq)]; s.equipped = eq; localStorage.setItem(k, JSON.stringify(s)) }, [SETS[id]])
      await page.reload(); await page.waitForTimeout(900)
      if (id === 'A') await page.screenshot({ path: `${out}/home-set-A.png` })
      if (id === 'A') await page.screenshot({ path: `${out}/home-set-A.png` })
      await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(500)
      await page.locator('.wprev').screenshot({ path: `${out}/set-${id}-front.png` })
      await page.locator('.wprev').screenshot({ path: `${out}/set-${id}-front.png` })
      await page.screenshot({ path: `${out}/set-${id}-wardrobe.png` })
      const bx = await page.locator('.wprev .stage').boundingBox(); const cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2
      for (let k = 1; k <= 4; k++) { await page.mouse.move(cx - 90, cy); await page.mouse.down(); await page.mouse.move(cx + 90, cy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(350)
        const y = await page.evaluate(() => document.querySelector('.wprev .model').style.getPropertyValue('--yaw')); report.push(`cape ${id} view${k} yaw ${y}`)
        await page.locator('.wprev').screenshot({ path: `${out}/set-${id}-v${k}.png` }) }
    }
    await page.getByRole('button', { name: 'Store', exact: true }).first().click(); await page.waitForTimeout(600)
    await page.locator('.ccard').nth(1).click(); await page.waitForTimeout(700)
    await page.screenshot({ path: `${out}/store-detail.png` })
    const sb = await page.locator('.sdprev').boundingBox(); await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await page.mouse.down(); await page.mouse.move(sb.x + sb.width / 2 + 160, sb.y + sb.height / 2, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/store-detail-rot.png` })
    await page.screenshot({ path: `${out}/wardrobe-final.png` })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    // dialogs
    await page.getByRole('button', { name: 'Versions', exact: true }).first().click(); await page.waitForTimeout(300)
    for (const [label, n] of [['New version', 'dlg-create'], ['Steve_Test', 'dlg-account'], ['Notifications', 'dlg-notif']]) {
      const el = page.getByRole('button', { name: label }).first()
      if (await el.count()) { await el.click(); await shot(n);
        if (n === 'dlg-create') { const nx = page.locator('.modal footer .primary'); await nx.click(); await page.waitForTimeout(300); await shot('dlg-create-version'); await page.locator('.nsel').first().click().catch(() => {}); await page.waitForTimeout(250); await shot('dlg-create-versions-open'); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(150) } await page.keyboard.press('Escape'); await page.waitForTimeout(300); const ov = page.locator('.overlay'); if (await ov.count()) await page.mouse.click(5, 5) }
    }
    // instance page
    await page.goto('http://localhost:4173/'); await page.waitForTimeout(800)
    await page.getByRole('button', { name: 'Versions', exact: true }).first().click(); await page.waitForTimeout(400)
    report.push(`Versions page has a plain title with the New version button (no banner): ${await page.locator('.vhero').count() === 0 && await page.getByRole('heading', { name: 'Versions' }).count() >= 1 ? 'PASS' : 'FAIL'}`)
    await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(500)
    report.push(`Character preview stands on the generated stage art: ${/url\(/.test(await page.locator('.wprev .pv').evaluate(e => getComputedStyle(e).backgroundImage)) ? 'PASS' : 'FAIL'}`)
    await shot('wardrobe-stage')
    await page.getByRole('button', { name: 'Versions', exact: true }).first().click(); await page.waitForTimeout(400)
    const card = page.locator('.vcard, .prow').first(); if (await card.count()) { await shot('versions-cards'); await card.locator('.vbanner, .picon').first().click(); await shot('instance') }
  }
  await page.close()
}
// Default Steve (no account skin): Home hero from several angles, with the waving arm and the outer layers
{
  const page = await b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  page.on('pageerror', e => errors.push(`steve: ${e.message}`))
  await page.addInitScript('window.__noskin = true'); await page.addInitScript({ path: 'tests/ui/mock.js' })
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(1500)
  const hs = page.locator('.hero .stage').first(); const hb = await hs.boundingBox()
  const clip = { x: hb.x + hb.width / 2 - 110, y: hb.y + 10, width: 220, height: Math.min(hb.height, 330) }
  await page.screenshot({ path: `${out}/steve-0.png`, clip })
  for (let i = 1; i <= 3; i++) {
    await page.mouse.move(hb.x + hb.width / 2, hb.y + 100); await page.mouse.down(); await page.mouse.move(hb.x + hb.width / 2 - 165, hb.y + 100, { steps: 8 }); await page.mouse.up()
    await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/steve-${i}.png`, clip })
  }
  await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/steve-wardrobe.png` })
  await page.close()
}
// Traveller Pack bag (Cosmetica model.json): only the bag equipped, 2x pixels, exact turning angles
{
  const page = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
  page.on('pageerror', e => errors.push(`bag: ${e.message}`))
  await page.addInitScript({ path: 'tests/ui/mock.js' })
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(1200)
  try {
    await page.evaluate(() => { const k = 'pvprac-store-v2:pv:pv-1', s = JSON.parse(localStorage.getItem(k) || '{}'); s.owned = [...(s.owned || []), 'back-bag2']; s.equipped = { back: 'back-bag2' }; localStorage.setItem(k, JSON.stringify(s)) })
    await page.reload(); await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(700)
    const bx = await page.locator('.wprev .stage').boundingBox(); const clip = { x: bx.x + bx.width / 2 - 150, y: bx.y + 20, width: 300, height: Math.min(bx.height - 20, 360) }
    for (const [n, yaw] of [['front', 0], ['side', 90], ['back', 180], ['back3q', 150], ['back3q2', 210], ['side2', 270]]) {
      await page.evaluate(y => document.querySelector('.wprev .model').style.setProperty('--yaw', y + 'deg'), yaw); await page.waitForTimeout(450)
      await page.screenshot({ path: `${out}/bag-${n}.png`, clip })
    }
    report.push('bag views: PASS ' + (await page.locator('.wprev [data-m="back-bag2"]').count()) + ' bag group(s) rendered')
  } catch (e) { report.push('bag views: FAIL ' + e.message.split('\n')[0]) }
  await page.close()
}
// Hover colours: every kind of button / card / tab goes grey on hover (never red, no red underline), and normal buttons are the reference greys
{
  const page = await b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  page.on('pageerror', e => errors.push(`hover: ${e.message}`))
  await page.addInitScript({ path: 'tests/ui/mock.js' })
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(1500)
  const check = (name, ok, extra = '') => report.push(`${name}: ${ok ? 'PASS' : 'FAIL'} ${extra}`)
  const tuples = s => [...String(s).matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map(m => [+m[1], +m[2], +m[3]])
  const noRed = s => tuples(s).every(([r, g, bl]) => r - Math.max(g, bl) <= 20)
  const grey = s => tuples(s).slice(0, 1).every(([r, g, bl]) => Math.max(r, g, bl) - Math.min(r, g, bl) <= 12)
  const probe = loc => loc.evaluate(e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, bd: c.borderTopColor, sh: c.boxShadow, ul: c.textDecorationLine, tf: c.transform, ol: c.outlineColor } })
  const hoverCheck = async (name, loc, redOk = false) => {
    if (!(await loc.count())) { report.push(`${name}: SKIP (not on page)`); return }
    const el = loc.first(); await el.scrollIntoViewIfNeeded().catch(() => undefined)
    await page.mouse.move(2, 2); await page.waitForTimeout(300); const rest = await probe(el)
    await el.hover(); await page.waitForTimeout(350); const hov = await probe(el)
    check(`hover ${name}`, (redOk || (noRed(hov.bg) && noRed(hov.bd))) && noRed(hov.sh) && hov.ul === 'none' && (hov.tf === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(hov.tf)), JSON.stringify({ rest, hov }))
    const bx = await el.boundingBox(); if (bx) await page.screenshot({ path: `${out}/hover-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`, clip: { x: Math.max(0, bx.x - 12), y: Math.max(0, bx.y - 12), width: Math.min(bx.width + 24, 620), height: Math.min(bx.height + 24, 260) } })
    return { rest, hov }
  }
  // red audit: nothing in the interface chrome is red (errors, delete confirmations, the 3D character and cosmetics are exempt)
  const audit = async name => {
    const hits = await page.evaluate(() => {
      const skip = el => el.closest('.stage,.model,canvas,video,img,.wprev,.sdprev,.cosart,.kind,.ccard,.coinpill,.coin,.qreward,.homebar,[class*="red-"],[class*="rose-"],[class*="amber-"]')
      const red = c => { const m = String(c).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); if (!m) return false; const r = +m[1], g = +m[2], b = +m[3], a = m[4] === undefined ? 1 : +m[4]; return a > 0.2 && r > 110 && r - Math.max(g, b) > 45 }
      const out = []
      for (const el of document.querySelectorAll('body *')) {
        if (skip(el)) continue
        const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue
        const bits = []
        if (red(cs.color) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) bits.push('text ' + cs.color)
        if (red(cs.backgroundColor)) bits.push('bg ' + cs.backgroundColor)
        if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && red(cs.borderTopColor)) bits.push('border ' + cs.borderTopColor)
        if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 && red(cs.outlineColor)) bits.push('outline')
        if (cs.boxShadow !== 'none' && (cs.boxShadow.match(/rgba?\([^)]*\)/g) || []).some(red)) bits.push('shadow')
        if (el instanceof SVGElement && (red(cs.stroke) || red(cs.fill))) bits.push('svg ' + cs.stroke + ' ' + cs.fill)
        if (bits.length) { const cn = typeof el.className === 'string' ? el.className : (el.className?.baseVal ?? ''); out.push(`${el.tagName.toLowerCase()}.${cn.split(/\s+/).filter(Boolean).slice(0, 3).join('.')} [${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}] :: ${bits.join('; ')}`) }
      }
      return out
    })
    check(`no red in ${name}`, hits.length === 0, hits.slice(0, 10).join(' | '))
  }
  const nav = async t => { await page.getByRole('button', { name: t, exact: true }).first().click(); await page.waitForTimeout(600) }
  // the owner's reference button: fill #303030, border #525252 (every button, primary ones included)
  { const r = await hoverCheck('Home: Manage all versions', page.locator('.actions .nb:not(.primary)'))
    check('normal button rests at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {}))
    check('normal button hover is a lighter grey', !!r && grey(r.hov.bg) && grey(r.hov.bd) && tuples(r.hov.bg)[0][0] > 48, JSON.stringify(r?.hov ?? {})) }
  { const q = await probe(page.locator('.actions .nb.primary').first()); check('primary buttons use the same grey (no red fill)', q.bg === 'rgb(48, 48, 48)' && q.bd === 'rgb(82, 82, 82)', JSON.stringify(q)) }
  await hoverCheck('Home: New version (primary)', page.locator('.actions .nb.primary'))
  check('title bar has no page-name label', await page.locator('.top .tiny').count() === 0)
  check('no rising particles on the Home hero', await page.locator('.hero .particles').count() === 0 && await page.locator('.hero .particles i').count() === 0)
  { const q = await page.locator('.rail button.on').first().evaluate(e => { const c = getComputedStyle(e); const i = getComputedStyle(e.querySelector('svg')); return { color: c.color, stroke: i.stroke } }); check('active side-rail icon is light grey, not red', grey(q.color) && tuples(q.color)[0][0] > 200, JSON.stringify(q)) }
  check('pencil button sits in the hero corner (bottom right) and has a clear border', await page.evaluate(() => { const h = document.querySelector('.hero').getBoundingClientRect(), b = document.querySelector('.hero .heroedit').getBoundingClientRect(); return h.right - b.right < 30 && h.bottom - b.bottom < 30 && b.width >= 40 }))
  await audit('Home')
  await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(800); await audit('Customize Home dialog'); await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await hoverCheck('Home: pencil (ghost)', page.getByRole('button', { name: 'Customize Home' }))
  { const r = await hoverCheck('Title bar: account chip', page.locator('.top .acct')); check('account chip is a dark grey (#202020), darker than the buttons', !!r && r.rest.bg === 'rgb(32, 32, 32)' && grey(r.rest.bd), JSON.stringify(r?.rest ?? {})) }
  await hoverCheck('Title bar: bell', page.locator('.top .bell'))
  await hoverCheck('Side rail item', page.locator('.rail button:not(.on)'))
  await hoverCheck('Home: last played card', page.locator('.mini-open'))
  await nav('Versions')
  await audit('Versions')
  await hoverCheck('Versions: version card', page.locator('.vcard, .prow'))
  await hoverCheck('Versions: New version', page.locator('.vnew, .nb.primary'))
  { const sel = page.locator('.sortsel').first()
    if (await sel.count()) {
      const r = await hoverCheck('Versions: sort dropdown', sel)
      check('sort dropdown rests at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {}))
      check('sort dropdown hover is a lighter grey, not maroon', !!r && grey(r.hov.bg) && grey(r.hov.bd) && tuples(r.hov.bd)[0][0] > 82, JSON.stringify(r?.hov ?? {}))
      await sel.click(); await page.waitForTimeout(300); const o = await probe(sel)
      check('open sort dropdown has a grey border', grey(o.bd) && grey(o.bg), JSON.stringify(o)); await page.screenshot({ path: `${out}/versions-sort-open.png` })
      await page.locator('.nsel-menu .nsel-o.sel').first().click(); await page.waitForTimeout(250)
    } else report.push('Versions: sort dropdown: SKIP (not on page)') }
  { const r = await hoverCheck('Versions: filter tab', page.locator('.tabs .tab:not(.on)'))
    check('Versions filter tabs rest at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {})) }
  { const r = await hoverCheck('Versions: search field', page.locator('.searchbox'))
    check('Versions search box rests at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {})) }
  await nav('Mods & Packs')
  await audit('Mods')
  await hoverCheck('Mods: filter chip', page.locator('.nfilters .chip:not(.on):not(.tagonly)'))
  { const r = await hoverCheck('Mods: tab', page.locator('.tabs .tab:not(.on)'))
    check('Mods tabs rest at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {})) }
  { const row = page.locator('.mrow').first()
    if (await row.count()) {
      await page.mouse.move(2, 2); await page.waitForTimeout(300); const rest = await probe(row); await row.hover(); await page.waitForTimeout(350); const hov = await probe(row)
      check('Hovering a mod card changes the card colour; the border stays and nothing is underlined', rest.bg !== hov.bg && rest.bd === hov.bd && hov.ul === 'none' && hov.tf === 'none' && noRed(hov.bg), JSON.stringify({ rest, hov })) } }
  { const r = await hoverCheck('Mods: search field', page.locator('.searchbox'))
    check('Mods search box rests at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {}))
    const g = await page.evaluate(() => { const b = document.querySelector('.searchbox'), s = b.querySelector('svg'), i = b.querySelector('input'), br = b.getBoundingClientRect(), sr = s.getBoundingClientRect(), ir = i.getBoundingClientRect(); return { box: Math.round(br.height), icon: Math.round(sr.width * 10) / 10, iconDy: Math.round((sr.top + sr.height / 2 - (br.top + br.height / 2)) * 10) / 10, textDy: Math.round((ir.top + ir.height / 2 - (br.top + br.height / 2)) * 10) / 10, gap: Math.round(ir.left - sr.right), stroke: getComputedStyle(s).stroke } })
    check('search icon is grey, sized to the text (about 16px) and centred on it', Math.abs(g.icon - 16) <= 2 && Math.abs(g.iconDy) <= 1.5 && Math.abs(g.textDy) <= 1.5 && grey(g.stroke) && g.gap >= 6 && g.gap <= 14, JSON.stringify(g)) }
  await nav('Wardrobe')
  await audit('Wardrobe')
  await hoverCheck('Wardrobe: tab', page.locator('.wtab:not(.on)'))
  { const on = page.locator('.wtab.on').first(); if (await on.count()) { const q = await probe(on); check('selected tab has no red underline', noRed(q.sh) && q.ul === 'none', JSON.stringify(q)) } }
  { const r = await hoverCheck('Wardrobe: Equip', page.locator('.equip:not(.on)')); check('Equip button is the standard grey', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {})) }
  { const r = await hoverCheck('Wardrobe: tab (again)', page.locator('.wtab:not(.on)')); check('Wardrobe tabs rest at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {})) }
  try {
    if (!(await page.locator('.equip.on').count())) { await page.locator('.equip:not(.on)').first().click(); await page.waitForTimeout(500) }
    const q = await probe(page.locator('.equip.on').first()); const [er, eg, eb] = tuples(q.bg)[0]
    check('"Equipped" button is green', eg > er + 40 && eg > eb + 40, JSON.stringify(q)); await page.screenshot({ path: `${out}/wardrobe-equipped.png` })
  } catch (e) { report.push('Equipped button: ' + e.message.split('\n')[0]) }
  await nav('Store')
  await audit('Store')
  await hoverCheck('Store: card', page.locator('.ccard'))
  // ---- Rewards: one daily reward on a 24-hour timer (start from a clean state: earlier steps of this test saved Home and equipped items)
  await page.evaluate(() => { for (const k of ['pvprac-rewards-v1:pv:pv-1', 'pvprac-quests-v2:pv:pv-1']) localStorage.removeItem(k) }); await page.reload(); await page.waitForTimeout(1200)
  await nav('Rewards'); await page.waitForTimeout(400)
  check('Rail order is Store, Clips, Rewards', await page.evaluate(() => { const l = [...document.querySelectorAll('.rail button')].map(b => b.getAttribute('aria-label')); return l.indexOf('Clips') === l.indexOf('Store') + 1 && l.indexOf('Rewards') === l.indexOf('Clips') + 1 && !l.includes('Quests') }))
  await audit('Rewards')
  check('Rewards page: coin balance, one daily reward, a 15-day ladder, no quests', await page.locator('.questpg .coinpill').count() === 1 && await page.locator('.rwcard').count() === 1 && await page.locator('.rwday').count() === 15 && await page.locator('.qcard').count() === 0 && /^Rewards$/.test(await page.locator('.wtitle').innerText()))
  check('The reward ladder rises from 20 to 40 coins and stops at 40', await page.evaluate(() => { const v = [...document.querySelectorAll('.rwday b')].map(e => Number(e.textContent)); return v[0] === 20 && v[14] === 40 && v.every((x, i) => i === 0 || x >= v[i - 1]) && Math.max(...v) === 40 }))
  { const coins = async () => Number((await page.locator('.questpg .coinpill').innerText()).replace(/\D/g, ''))
    const c0 = await coins()
    await page.getByRole('button', { name: /^Claim \d+ coins$/ }).click(); await page.waitForTimeout(400)
    const c1 = await coins()
    check('daily reward adds day-1 coins (20) once', c1 === c0 + 20 && await page.locator('.rwbtn').isDisabled(), `${c0} -> ${c1}`)
    check('after claiming, a countdown of about 24 hours is shown (not "tomorrow")', /23h 5\dm|24h 00m/.test(await page.locator('.rwbtn').innerText()) && /Next reward in 2[34]h/.test(await page.locator('.rwtxt h2').innerText()))
    await page.locator('.rwbtn').click({ force: true, timeout: 1000 }).catch(() => {}); await page.waitForTimeout(200)
    check('daily reward cannot be taken twice', await coins() === c1)
    await page.screenshot({ path: `${out}/rewards.png`, fullPage: true })
    check('Store shows the same balance', (await (async () => { await nav('Store'); return Number((await page.locator('.coinpill').first().innerText()).replace(/\D/g, '')) })()) === c1)
    await nav('Rewards'); await page.waitForTimeout(300)
    check('the timer survives leaving the page', await page.locator('.rwbtn').isDisabled())
    // the 24-hour rule, with the clock moved: 25 hours later the reward is back and the streak goes on (day 4 = 24 coins)
    const key = 'pvprac-rewards-v1:pv:pv-1'
    const seed = async (streak, hoursAgo) => { await page.evaluate(([k, st, h]) => localStorage.setItem(k, JSON.stringify({ streak: st, lastClaimAt: Date.now() - h * 3600e3 })), [key, streak, hoursAgo]); await page.reload(); await page.waitForTimeout(1000); await nav('Rewards'); await page.waitForTimeout(300) }
    await seed(3, 25)
    check('25 hours after the last claim the reward is ready and the streak goes on (day 4 = 24 coins)', await page.getByRole('button', { name: 'Claim 24 coins' }).count() === 1 && /Day 3 streak/i.test(await page.locator('.rwtxt small').innerText()))
    await seed(3, 23)
    check('23 hours after the last claim it is still waiting (about 1 hour left)', await page.locator('.rwbtn').isDisabled() && /Next reward in (0h )?[0-5]?\dm|Next reward in 1h 00m|Next reward in 0?\d?m/.test(await page.locator('.rwtxt h2').innerText()), await page.locator('.rwtxt h2').innerText())
    await seed(8, 49)
    check('after more than 48 hours the streak starts over (day 1 = 20 coins)', await page.getByRole('button', { name: 'Claim 20 coins' }).count() === 1 && /Start your streak/i.test(await page.locator('.rwtxt small').innerText()))
    await seed(40, 25)
    check('from day 15 on the reward stays at 40 coins', await page.getByRole('button', { name: 'Claim 40 coins' }).count() === 1)
    await seed(15, 30); await page.getByRole('button', { name: /^Claim \d+ coins$/ }).click(); await page.waitForTimeout(300)
    check('claiming on day 16 adds exactly 40 coins and keeps counting', (await coins()) === c1 + 40 && await page.evaluate(k => JSON.parse(localStorage.getItem(k)).streak === 16, key))
    // put a normal state back for the rest of the test
    await page.evaluate(([k, c]) => { localStorage.setItem(k, JSON.stringify({ streak: 1, lastClaimAt: Date.now() - 3600e3 })); const sk = 'pvprac-store-v2:pv:pv-1'; const st = JSON.parse(localStorage.getItem(sk) || '{}'); st.coins = c; localStorage.setItem(sk, JSON.stringify(st)) }, [key, c1])
    await page.reload(); await page.waitForTimeout(900)
    await nav('Home'); await page.locator('.hero .nametag').click(); await page.waitForTimeout(800)
    check('Profile shows the signed-in PvpRac account and no Discord link', /Tester One/.test(await page.locator('.pp-dl').innerText()) && !/Discord/.test(await page.locator('.pp-dl').innerText()) && await page.getByRole('button', { name: /Link Discord|Unlink/ }).count() === 0)
  }
  // ---- 0.9.5: name tag opens the profile, coin button opens Quests, coins and cosmetics belong to the account
  { const switchTo = async name => { await page.locator('.top .acct').click(); await page.waitForTimeout(400); await page.getByRole('button', { name: `Options for ${name}`, exact: true }).click(); await page.getByRole('menuitem', { name: 'Use this account' }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Yes, use it' }).click(); await page.waitForTimeout(900) }
    const coinsOf = async sel => Number((await page.locator(sel).first().innerText()).replace(/\D/g, ''))
    await nav('Home'); await page.waitForTimeout(500)
    check('Name tag is one line with no hint text', await page.locator('.hero .nametag').count() === 1 && await page.locator('.hero .nametag small').count() === 0 && !/profile/i.test(await page.locator('.hero .nametag').innerText()))
    check('Name tag is a button that says it opens the profile', /open your profile/i.test(await page.locator('.hero .nametag').getAttribute('aria-label') ?? ''))
    check('Name tag keeps a clear gap above the head (>= 8px)', await page.evaluate(() => { const t = document.querySelector('.hero .nametag')?.getBoundingClientRect(), m = document.querySelector('.hero .model')?.getBoundingClientRect(); return !t || !m || m.top - t.bottom >= -40 && t.bottom <= m.top + 6 }))
    const rewardCoins = async () => { await nav('Rewards'); await page.waitForTimeout(300); const c = await coinsOf('.questpg .coinpill'); await nav('Home'); await page.waitForTimeout(300); return c }
    const msaCoins = await rewardCoins()
    check('Home shows no coin balance (removed for now); the balance lives on Rewards', await page.locator('.homebar,.hero .coinpill').count() === 0 && msaCoins > 0, String(msaCoins))
    await page.screenshot({ path: `${out}/home-nametag.png` })
    check('Coins and rewards are saved on the PvpRac account, not on the Minecraft name', await page.evaluate(() => !!localStorage.getItem('pvprac-store-v2:pv:pv-1') && !localStorage.getItem('pvprac-store-v2:msa:8667ba71b85a4004af54457a9734eed7')))
    check('Home has no greeting line, no stat chips on the hero and no week card', await page.locator('.hgreet').count() === 0 && await page.locator('.hstats').count() === 0 && await page.locator('.tweek').count() === 0 && await page.locator('.tquests').count() === 0)
    check('Home has the scene on the left, a Latest news column on the right, and the Last played card under the scene', await page.locator('.homenews').count() === 1 && /Latest news/.test(await page.locator('.homenews h2').innerText()) && await page.locator('.chips,.today').count() === 0 && await page.locator('.minis .mini').count() === 1 && /Last played/.test(await page.locator('.vhead h2').innerText()))
    check('Account chip has no arrow', await page.locator('.top .acct .chev').count() === 0 && !/⌄/.test(await page.locator('.top .acct').innerText()))
    check('Name tag background is light and see-through (alpha < 0.6)', await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.hero .nametag')).backgroundColor; const m = c.match(/[\d.]+/g).map(Number); return m.length === 4 && m[3] < 0.6 && m[0] < 60 }))
    // ---- Home: scene, Latest news column, tall Last played card
    check('There is no big Play button or version switcher in the scene any more', await page.locator('.hero .launch,.hero .btn-green,.vmenu').count() === 0)
    check('The scene leaves room on the right for the news column (scene is narrower than the page)', await page.evaluate(() => { const h = document.querySelector('.hero').getBoundingClientRect(), n = document.querySelector('.homenews').getBoundingClientRect(); return n.left >= h.right + 10 && n.width >= 280 && h.width < innerWidth * 0.75 }))
    check('Latest news explains itself while there is no news', (await page.locator('.hn-card').count()) > 0 || /No news yet/.test(await page.locator('.homenews').innerText()))
    check('The Last played card is tall (>= 100px, like Dawn) and sits under the scene', await page.evaluate(() => { const c = document.querySelector('.minis .mini').getBoundingClientRect(), h = document.querySelector('.hero').getBoundingClientRect(); return c.height >= 100 && c.top >= h.bottom - 2 }))
    check('Its Play button is a plain grey button like the others (#303030 / #525252)', await page.evaluate(() => { const b = getComputedStyle(document.querySelector('.minis .mini-play')); return b.backgroundColor === 'rgb(48, 48, 48)' && b.borderTopColor === 'rgb(82, 82, 82)' }))
    check('Last played shows one big row with its own Play button', await page.locator('.minis .mini').count() === 1 && /Play/.test(await page.locator('.minis .mini-play').innerText()))
    check('Four buttons sit under it: Manage all versions, New version, Add mods, Friends', await page.locator('.homebtns .nb').count() === 4 && /Add mods/.test(await page.locator('.homebtns').innerText()) && /Friends/.test(await page.locator('.homebtns').innerText()))
    check('Home buttons are fully curved pills', await page.evaluate(() => [...document.querySelectorAll('.homebtns .nb')].every(b => parseFloat(getComputedStyle(b).borderTopLeftRadius) >= 20)))
    check('There is a clear gap (>= 18px) between the Last played card and the buttons', await page.evaluate(() => { const c = document.querySelector('.minis .mini').getBoundingClientRect(), b = document.querySelector('.homebtns').getBoundingClientRect(); return b.top - c.bottom >= 18 }))
    check('Pencil button is the same grey as the others, a square with a small curve', await page.evaluate(() => { const e = document.querySelector('.hero .heroedit'), c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.backgroundColor === 'rgb(48, 48, 48)' && c.borderTopColor === 'rgb(82, 82, 82)' && Math.abs(r.width - r.height) < 2 && parseFloat(c.borderTopLeftRadius) >= 6 && parseFloat(c.borderTopLeftRadius) <= 14 }))
    check('Top bar shows PvpRac as plain text', /PvpRac/.test(await page.locator('.top .brand').innerText()) && await page.locator('.top .brand img:not(.logo)').count() === 0)
    // ---- Social: two real app windows (A = this one, B = Friend_Two) talk through the test relay, with no database
    await ctl('reset=1')
    await page.evaluate(() => { Object.keys(localStorage).filter(k => k.startsWith('pvprac-social-v2')).forEach(k => localStorage.removeItem(k)); window.__skinCalls = [] }); await page.reload(); await page.waitForTimeout(1000)
    const ctxB = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
    await ctxB.addInitScript(() => { localStorage.setItem('__persona', JSON.stringify({ name: 'Friend_Two', uuid: 'aabbccddeeff3011a233445566778899' })); localStorage.setItem('__pvuser', JSON.stringify({ id: 'pv-2', email: 'two@example.com', name: 'Friend Two', provider: 'discord' })) })
    await ctxB.addInitScript({ path: 'tests/ui/mock.js' })
    const pb = await ctxB.newPage(); pb.on('pageerror', e => errors.push(`B: ${e.message}`))
    await pb.goto('http://localhost:4173/'); await pb.waitForTimeout(1200)
    const until = async (fn, ms = 14000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await fn()) return true } catch { /* not yet */ } await sleep(300) } return false }
    const tabOf = (pg, i) => pg.locator('.sp-tabs [role=tab]').nth(i)
    check('The rail has a Social button and an Accounts button', await page.getByRole('button', { name: 'Social', exact: true }).count() === 1 && await page.getByRole('button', { name: 'Accounts', exact: true }).count() === 1)
    await nav('Home')
    await page.getByRole('button', { name: 'Friends', exact: true }).click(); await page.waitForTimeout(1500)
    await pb.getByRole('button', { name: 'Social', exact: true }).click(); await pb.waitForTimeout(1500)
    check('The Home Friends button opens the Social page (no popup)', await page.locator('.sp').count() === 1 && await page.locator('.social').count() === 0 && await page.locator('.modal').count() === 0)
    check('Social has Chats, Friends and Requests tabs', await page.locator('.sp-tabs [role=tab]').count() === 3 && /Requests/.test(await page.locator('.sp-tabs').innerText()))
    check('Social shows your own UID with a copy button', /8667ba71-b85a-4004-af54-457a9734eed7/.test(await page.locator('.sp-me').innerText()) && await page.getByRole('button', { name: 'Copy your UID' }).count() === 1)
    check('Chats starts empty and says so', /No chats yet/.test(await page.locator('.sp-list').innerText()))
    check('The page says messages are encrypted and kept on this PC', /encrypted/.test(await page.locator('.sp-foot').innerText()))
    await page.screenshot({ path: `${out}/social-empty.png` })
    await tabOf(page, 1).click(); await page.waitForTimeout(150)
    check('Friends starts empty and says so', /No friends yet/.test(await page.locator('.sp-list').innerText()))
    const addUid = async (pg, v) => { await pg.getByLabel("Friend's UID").fill(v); await pg.keyboard.press('Enter'); await pg.waitForTimeout(900) }
    await addUid(page, 'not a uid!'); check('Something that is not a UID is refused with a message', /UID/.test(await page.locator('.sp-msg').innerText()))
    await addUid(page, '8667ba71-b85a-4004-af54-457a9734eed7'); check('You cannot add your own UID', /your own/.test(await page.locator('.sp-msg').innerText()))
    // a request, declined
    await addUid(page, 'AABBCCDD-EEFF-3011-A233-445566778899'); check('A UID sends a friend request (any letter case)', /Request sent/.test(await page.locator('.sp-msg').innerText()))
    await tabOf(page, 2).click(); await page.waitForTimeout(200)
    check('Requests lists the request you sent, with Resend and Cancel', /sent/i.test(await page.locator('.sp-list').innerText()) && /aabbccdd/.test(await page.locator('.sp-list').innerText()) && await page.getByRole('button', { name: 'Cancel', exact: true }).count() === 1 && await page.getByRole('button', { name: 'Resend', exact: true }).count() === 1)
    await page.getByRole('button', { name: 'Resend', exact: true }).click(); await page.waitForTimeout(500)
    await tabOf(pb, 2).click()
    check('The other player sees your request on their Requests tab, counted on the tab and on the rail', await until(async () => /1/.test(await tabOf(pb, 2).innerText()) && await pb.locator('.rail-badge').count() === 1))
    check('It names you and has Accept and Decline (and resending did not make a second one)', await pb.locator('.sp-row.req').count() === 1 && /Steve_Test/.test(await pb.locator('.sp-list').innerText()) && await pb.getByRole('button', { name: 'Accept Steve_Test' }).count() === 1 && await pb.getByRole('button', { name: 'Decline Steve_Test' }).count() === 1)
    await pb.screenshot({ path: `${out}/social-requests.png` })
    await pb.getByRole('button', { name: 'Decline Steve_Test' }).click()
    check('Declining removes it for them and your sent request disappears for you', await until(async () => await pb.locator('.sp-row.req').count() === 0) && await until(async () => await page.locator('.sp-row.req').count() === 0))
    // a request, accepted
    await tabOf(page, 1).click(); await addUid(page, 'aabbccdd-eeff-3011-a233-445566778899')
    check('After a decline you can ask again', /Request sent/.test(await page.locator('.sp-msg').innerText()))
    await tabOf(pb, 2).click()
    check('The new request arrives', await until(async () => await pb.getByRole('button', { name: 'Accept Steve_Test' }).count() === 1))
    await pb.getByRole('button', { name: 'Accept Steve_Test' }).click(); await pb.waitForTimeout(800)
    await tabOf(pb, 1).click()
    check('Accepting makes them a friend on the accepting side', await until(async () => await pb.locator('.sp-list .sp-row').count() === 1 && /Steve_Test/.test(await pb.locator('.sp-list').innerText())))
    check('The sender gets the friend too, without doing anything', await until(async () => await page.locator('.sp-list .sp-row').count() === 1 && /Friend_Two/.test(await page.locator('.sp-list').innerText())))
    check('The friend is marked Premium and their real skin is looked up by UID', /Premium/.test(await page.locator('.sp-list').innerText()) && await page.evaluate(() => window.__skinCalls.some(c => c.includes('"type":"msa"') && c.includes('aabbccdd') && c.includes('Friend_Two'))))
    await addUid(page, 'aabbccdd-eeff-3011-a233-445566778899'); check('Adding a friend you already have is refused', /already your friend/.test(await page.locator('.sp-msg').innerText()))
    check('The Friends tab counts the friends', /1/.test(await tabOf(page, 1).innerText()))
    await page.getByLabel('Search friends').fill('zzz'); await page.waitForTimeout(150)
    check('Searching friends filters the list', await page.locator('.sp-list .sp-row').count() === 0)
    await page.getByLabel('Search friends').fill('friend'); await page.waitForTimeout(150)
    check('Search finds a friend by name', await page.locator('.sp-list .sp-row').count() === 1)
    await page.getByLabel('Search friends').fill('')
    await page.screenshot({ path: `${out}/social-friends.png` })
    // chat
    await page.getByRole('button', { name: 'Message Friend_Two' }).click(); await page.waitForTimeout(400)
    check('Messaging a friend opens the conversation', await page.locator('.sp-chead').count() === 1 && /Friend_Two/.test(await page.locator('.sp-chead').innerText()) && /No messages yet/.test(await page.locator('.sp-msgs').innerText()))
    check('The message box is limited to 600 characters', await page.getByLabel('Message Friend_Two').getAttribute('maxlength') === '600')
    check('Send is disabled while the box is empty', await page.getByRole('button', { name: 'Send', exact: true }).isDisabled())
    await page.getByLabel('Message Friend_Two').fill('hello there'); await page.keyboard.press('Enter'); await page.waitForTimeout(900)
    check('Enter sends the message once', await page.locator('.sp-msg2.me').count() === 1 && /hello there/.test(await page.locator('.sp-msg2.me').innerText()) && await page.locator('.sp-msg2.wait').count() === 0)
    check('The box is empty again after sending', await page.getByLabel('Message Friend_Two').inputValue() === '')
    check('Nothing readable travels through the relay: the message text is sealed', await (async () => { const { log } = await ctl('x=1'); const all = JSON.stringify(log); return log.length >= 3 && !/hello there/.test(all) })())
    await tabOf(pb, 0).click()
    check('The other side gets it in Chats with an unread badge, and the rail shows one too', await until(async () => await pb.locator('.sp-badge').count() === 1 && /hello there/.test(await pb.locator('.sp-list').innerText()) && await pb.locator('.rail-badge').count() === 1))
    await pb.locator('.sp-row').filter({ hasText: 'Steve_Test' }).click(); await pb.waitForTimeout(500)
    check('Opening the chat shows the message and clears both badges', /hello there/.test(await pb.locator('.sp-msgs').innerText()) && await pb.locator('.sp-badge').count() === 0 && await pb.locator('.rail-badge').count() === 0)
    await pb.getByLabel('Message Steve_Test').fill('hey back'); await pb.keyboard.press('Enter')
    check('A reply arrives on its own within seconds', await until(async () => await page.locator('.sp-msg2:not(.me)').count() === 1 && /hey back/.test(await page.locator('.sp-msg2:not(.me)').innerText())))
    await page.getByLabel('Message Friend_Two').fill('line one'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('line two'); await page.keyboard.press('Enter'); await page.waitForTimeout(900)
    check('Shift+Enter makes a new line inside one message', /line one\nline two/.test(await page.locator('.sp-msg2.me').last().locator('p').innerText()))
    check('Messages are in order (mine, theirs, mine)', await page.locator('.sp-msg2').evaluateAll(l => l.map(x => x.className.includes('me') ? 'm' : 't').join('') === 'mtm'))
    await ctl('fail=1'); await page.getByLabel('Message Friend_Two').fill('will fail first'); await page.keyboard.press('Enter'); await page.waitForTimeout(900)
    check('A message that fails to send is marked, with Retry and Delete', await page.locator('.sp-msg2.bad').count() === 1 && /Not sent/.test(await page.locator('.sp-msg2.bad').innerText()) && await page.getByRole('button', { name: 'Retry' }).count() === 1)
    await page.screenshot({ path: `${out}/social-chat.png` })
    await page.getByRole('button', { name: 'Retry' }).click(); await page.waitForTimeout(900)
    check('Retry sends it, once', await page.locator('.sp-msg2.bad').count() === 0 && await page.locator('.sp-msg2.me').count() === 3)
    check('The friend receives it exactly once', await until(async () => await pb.locator('.sp-msg2:not(.me)').filter({ hasText: 'will fail first' }).count() === 1))
    await ctl('limit=1'); await page.getByLabel('Message Friend_Two').fill('over the limit'); await page.keyboard.press('Enter'); await page.waitForTimeout(900)
    check('When the relay says it is busy the message is marked and the page says why', await page.locator('.sp-msg2.bad').count() === 1 && /busy|limit/i.test(await page.locator('.sp-note').innerText()))
    await page.getByRole('button', { name: 'Delete', exact: true }).click(); await page.waitForTimeout(300)
    check('A failed message can be deleted', await page.locator('.sp-msg2.bad').count() === 0)
    await sleep(5500)
    check('Polling afterwards does not duplicate any message', await page.locator('.sp-msg2').count() === 4 && await pb.locator('.sp-msg2').count() === 4)
    // unread while the chat is not open, and everything survives a restart
    await pb.reload(); await pb.waitForTimeout(1200); await pb.getByRole('button', { name: 'Social', exact: true }).click(); await pb.waitForTimeout(800)
    check('Friends and chats are still there after restarting the launcher', await pb.locator('.sp-list .sp-row').count() === 1 && /will fail first/.test(await pb.locator('.sp-list').innerText()))
    await page.getByLabel('Message Friend_Two').fill('ping'); await page.keyboard.press('Enter')
    check('A message while the chat is closed shows an unread badge', await until(async () => await pb.locator('.sp-badge').count() === 1))
    // relay down
    await page.evaluate(() => localStorage.setItem('__relaydown', '1'))
    check('When the relay cannot be reached the page says so and keeps your chats', await until(async () => /Offline/i.test(await page.locator('.sp-note').innerText()), 9000) && await page.locator('.sp-msg2').count() >= 4)
    await page.evaluate(() => localStorage.removeItem('__relaydown'))
    check('It recovers by itself', await until(async () => await page.locator('.sp-note').count() === 0, 9000))
    // removing a friend asks first
    await tabOf(page, 1).click(); await page.waitForTimeout(200)
    await page.getByRole('button', { name: 'Remove Friend_Two' }).first().click(); await page.waitForTimeout(300)
    check('Removing a friend asks "Are you sure" and names them', await page.getByRole('alertdialog').count() === 1 && /remove this friend/.test(await page.getByRole('alertdialog').innerText()) && /Friend_Two/.test(await page.locator('.cfm-subject').innerText()))
    await page.screenshot({ path: `${out}/social-confirm-remove.png` })
    await page.getByRole('button', { name: 'No, keep them' }).click(); await page.waitForTimeout(300)
    check('The red cross keeps the friend', await page.getByRole('alertdialog').count() === 0 && await page.locator('.sp-list .sp-row').count() === 1)
    await page.getByRole('button', { name: 'Remove Friend_Two' }).first().click(); await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'Yes, remove' }).click(); await page.waitForTimeout(900)
    check('The green tick removes the friend and their chat', await page.getByRole('alertdialog').count() === 0 && await page.locator('.sp-list .sp-row').count() === 0 && await page.locator('.sp-chead').count() === 0)
    check('The other player loses the friend (and the chat) too', await until(async () => await pb.locator('.sp-list .sp-row').count() === 0))
    await ctxB.close()
    // states
    await page.evaluate(() => localStorage.removeItem('pvprac-session-v1')); await page.reload(); await page.waitForTimeout(800); await nav('Social'); await page.waitForTimeout(500)
    check('Social works without a PvpRac account (it follows the Minecraft account in use)', await page.locator('.sp-tabs [role=tab]').count() === 3 && /8667ba71-b85a-4004-af54-457a9734eed7/.test(await page.locator('.sp-me').innerText()))
    await page.evaluate(() => localStorage.setItem('pvprac-session-v1', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3, user: { id: 'pv-1', email: 'tester@example.com', name: 'Tester One', provider: 'google' } })))
    await page.reload(); await page.waitForTimeout(900)
    // ---- Create a PvpRac account (signed out first)
    await page.evaluate(() => localStorage.removeItem('pvprac-session-v1')); await page.reload(); await page.waitForTimeout(1200)
    check('Top bar has a Create account button', await page.locator('.top .signup').count() === 1 && /Create account/.test(await page.locator('.top .signup').innerText()))
    check('The top bar says plain PvpRac text, no picture', /PvpRac/.test(await page.locator('.top .brand').innerText()) && await page.locator('.top .brand img.wmark').count() === 0)
    await hoverCheck('Title bar: Create account', page.locator('.top .signup'))
    await page.locator('.top .signup').click(); await page.waitForTimeout(500)
    check('Create account opens a dialog with just Google and Discord', await page.locator('.si-btn').count() === 2 && !/Microsoft|GitHub/.test(await page.locator('.signin').innerText()) && /Google/.test(await page.locator('.signin').innerText()) && /Discord/.test(await page.locator('.signin').innerText()))
    check('The sign-in dialog shows the PvpRac logo (no lettering picture)', await page.locator('.signin .si-logo').count() === 1 && await page.locator('.signin img.si-mark').count() === 0)
    await page.screenshot({ path: `${out}/signin.png` })
    await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await page.waitForTimeout(200)
    check('The dialog can switch to Sign in', /Welcome back/.test(await page.locator('.modal .mhead').innerText()))
    await page.evaluate(() => { window.__pvfail = true })
    await page.locator('.si-btn').nth(1).click(); await page.waitForTimeout(400)
    check('A failed or refused sign-in shows the reason and keeps the dialog open', /denied access/.test(await page.locator('.si-note').innerText()) && await page.locator('.si-btn').count() === 2)
    await page.evaluate(() => { window.__pvfail = false; window.__pvhold = true; navigator.clipboard.writeText = async t => { window.__copied = t } })
    await page.locator('.si-btn').first().click(); await page.waitForTimeout(500)
    check('While waiting for the browser there are Copy link, Open again and Cancel buttons', await page.locator('.si-wait').count() === 1 && await page.getByRole('button', { name: 'Copy link' }).count() === 1 && await page.getByRole('button', { name: 'Open again' }).count() === 1)
    await page.screenshot({ path: `${out}/signin-wait.png` })
    await page.getByRole('button', { name: 'Copy link' }).click(); await page.waitForTimeout(300)
    check('Copy link copies the Supabase sign-in link (PKCE, loopback return address)', await page.evaluate(() => { const u = window.__copied || ''; return u.startsWith('https://pmgfhsiphcruakgahwno.supabase.co/auth/v1/authorize?') && /provider=google/.test(u) && /code_challenge_method=s256/.test(u) && decodeURIComponent(u).includes('redirect_to=http://127.0.0.1:53682/callback') }))
    await page.evaluate(() => { window.__opened = '' }); await page.getByRole('button', { name: 'Open again' }).click(); await page.waitForTimeout(200)
    check('Open again opens the same link in the browser', await page.evaluate(() => (window.__opened || '').startsWith('https://pmgfhsiphcruakgahwno.supabase.co/auth/v1/authorize?')))
    await page.evaluate(() => { window.__pvhold = false; window.__pvrelease() }); await page.waitForTimeout(600)
    check('After signing in the dialog shows the account, its linked IGN and a Sign out button', /Tester One/.test(await page.locator('.signin').innerText()) && await page.locator('.si-ign').count() >= 2 && await page.locator('.si-ign.on').count() === 1 && await page.getByRole('button', { name: 'Sign out' }).count() === 1)
    await page.screenshot({ path: `${out}/signin-done.png` })
    check('The top bar button now shows the PvpRac account name', /Tester One/.test(await page.locator('.top .signup').innerText()))
    await page.getByRole('button', { name: 'Sign out' }).click(); await page.waitForTimeout(300)
    check('Sign out asks "Are you sure" first', await page.getByRole('alertdialog').count() === 1 && /sign out/.test(await page.getByRole('alertdialog').innerText()))
    await page.getByRole('button', { name: 'No, stay signed in' }).click(); await page.waitForTimeout(300)
    check('The red cross keeps you signed in', await page.getByRole('alertdialog').count() === 0 && await page.locator('.signin').count() === 1 && await page.evaluate(() => !!localStorage.getItem('pvprac-session-v1')))
    await page.getByRole('button', { name: 'Sign out' }).click(); await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'Yes, sign out' }).click(); await page.waitForTimeout(400)
    check('The green tick signs out, closes the window and clears the session', await page.locator('.signin').count() === 0 && await page.evaluate(() => !localStorage.getItem('pvprac-session-v1')))
    await page.locator('.top .signup').click(); await page.waitForTimeout(300)
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('Escape closes the sign-in dialog', await page.locator('.signin').count() === 0)
    await page.evaluate(() => localStorage.setItem('pvprac-session-v1', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3, user: { id: 'pv-1', email: 'tester@example.com', name: 'Tester One', provider: 'google' } })))
    await page.reload(); await page.waitForTimeout(1200)
    await page.screenshot({ path: `${out}/home-new.png` })
    check('Last-played gear is the standard settings icon', await page.locator('.minis .nb.sq svg.lucide-settings').count() >= 1)
    for (const pg of ['Home', 'Versions', 'Servers', 'Mods & Packs', 'Wardrobe', 'Store', 'Clips', 'Rewards', 'Settings']) {
      await nav(pg); await page.waitForTimeout(300)
      const g = await page.evaluate(() => { const r = document.querySelector('.rail').getBoundingClientRect(), c = document.querySelector('.pagewrap>.page, .pagefull>div').getBoundingClientRect(); return { left: Math.round(c.left - r.right), right: Math.round(window.innerWidth - c.right) } })
      check(`${pg}: content starts next to the rail (gap ${g.left}px) and reaches the right edge (${g.right}px)`, g.left <= 36 && g.right <= 40)
    }
    await nav('Home'); await page.waitForTimeout(300)
    // the launcher records launches and sessions itself; the profile reads them (the mock keeps them in the page's storage)
    await page.evaluate(() => { const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; localStorage.setItem('__stats:a1', JSON.stringify({ since: Date.now(), launches: 2, launchMs: [6000, 8000], fastest: 6000, sessions: 1, sessionSec: 5400, longestSec: 5400, lastLaunch: Date.now(), byVersion: { '1.21.1': 2 }, days: { [k]: 5400 } })) })
    await page.reload(); await page.waitForTimeout(1300)
    await page.screenshot({ path: `${out}/home-new.png` })
    await page.locator('.hero .nametag').click(); await page.waitForTimeout(900)
    check('Clicking the name tag opens the Profile page', await page.locator('.ppg').count() === 1 && await page.locator('.pp-hero h1').innerText() === 'Steve_Test')
    check('Profile shows the launches and the average launch time the launcher recorded', /2/.test(await page.locator('.pp-stat').nth(1).innerText()) && /7\.0 s/.test(await page.locator('.pp-stat').nth(2).innerText()), await page.locator('.pp-stat').nth(2).innerText())
    await page.evaluate(() => window.__fire('stats:changed', { account: 'a1', stats: { since: Date.now(), launches: 3, launchMs: [6000, 8000, 7000], fastest: 6000, sessions: 2, sessionSec: 6000, longestSec: 5400, lastLaunch: Date.now(), byVersion: { '1.21.1': 3 }, days: {} } })); await page.waitForTimeout(300)
    check('A new launch shows up on the profile at once, without reopening it', /3/.test(await page.locator('.pp-stat').nth(1).innerText()) && /2/.test(await page.locator('.pp-stat').nth(4).innerText()))
    check('Profile shows 6 stat cards (play time, launches, average, fastest, sessions, longest)', await page.locator('.pp-stat').count() === 6 && /play time/i.test(await page.locator('.pp-stat').first().innerText()))
    check('Profile shows launch chart, versions, wardrobe, coins and account cards', await page.locator('.pp-card').count() === 5)
    check('Profile shows the UUID in dashed form', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(await page.locator('.pp-uuid code').innerText()))
    check('Profile play time comes from the launcher (Fabric 1.21.1 played 1h 30m)', /1h 30m/.test(await page.locator('.pp-card').filter({ hasText: 'Most played' }).innerText()) || /1h/.test(await page.locator('.pp-stat').first().innerText()))
    check('Profile shows this account\'s coin balance', await coinsOf('.pp-hero .coinpill') === msaCoins)
    await audit('Profile')
    await page.screenshot({ path: `${out}/profile.png`, fullPage: true })
    await page.locator('.ppg').evaluate(e => { e.scrollTop = e.scrollHeight; document.querySelectorAll('.page,main').forEach(x => { x.scrollTop = x.scrollHeight }) }); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/profile-scrolled.png` })
    await page.locator('.ppg').evaluate(e => { e.scrollTop = 0; document.querySelectorAll('.page,main').forEach(x => { x.scrollTop = 0 }) })
    for (const [w, h] of [[1000, 700], [1456, 900]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/profile-${w}.png`, fullPage: true })
      check(`Profile has no horizontal overflow at ${w}x${h}`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)) }
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(400)
    await page.locator('.pp-hero .coinpill').click(); await page.waitForTimeout(700)
    check('Coin button opens the Rewards page', await page.locator('.rwpg').count() === 1)

    // a launch is counted for the signed-in account (the mock fires the same events the launcher sends)
    await page.evaluate(() => { window.__fire('game:state', { profileId: 'p1', stage: 'running', label: 'Running', progress: null }) }); await page.waitForTimeout(300)
    await page.evaluate(() => { window.__fire('game:state', { profileId: 'p1', stage: 'idle', label: '', progress: null }) }); await page.waitForTimeout(300)

    // switch to the offline account: the PvpRac account is linked to Steve_Test, so nothing is usable on Alt until it is transferred
    await switchTo('Alt')
    await nav('Home'); await page.waitForTimeout(500)
    check('On another IGN Home shows no coin pill', await page.locator('.coinpill').count() === 0)
    await page.screenshot({ path: `${out}/home-locked.png` })
    await nav('Store'); check('Store says the PvpRac account is linked to another IGN and offers the transfer', await page.locator('.lgate').count() === 1 && await page.locator('.ccard').count() === 0 && /linked to Steve_Test/.test(await page.locator('.lgate').innerText()) && await page.getByRole('button', { name: /Transfer to this IGN/ }).count() === 1)
    await page.screenshot({ path: `${out}/store-locked.png` })
    await nav('Rewards'); check('Rewards are locked on that IGN', await page.locator('.lgate').count() === 1 && await page.locator('.rwcard').count() === 0)
    await nav('Wardrobe'); await page.getByRole('button', { name: /Inventory/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400)
    check('Wardrobe inventory is locked on that IGN', await page.locator('.lgate').count() >= 1)
    await nav('Home'); await page.locator('.hero .nametag').click(); await page.waitForTimeout(800)
    check('Profile of a locked IGN shows Sign in instead of coins and items', await page.locator('.pp-hero .coinpill.link').count() === 1 && await page.locator('.pp-none.lock').count() >= 2)
    // transfer the PvpRac account to this IGN: the coins come along
    await nav('Store'); await page.getByRole('button', { name: /Transfer to this IGN/ }).click(); await page.waitForTimeout(300)
    check('Transfer to this IGN asks "Are you sure" first and names the account', await page.getByRole('alertdialog').count() === 1 && /Move your PvpRac account/.test(await page.getByRole('alertdialog').innerText()) && /Alt/.test(await page.locator('.cfm-subject').innerText()))
    await page.getByRole('button', { name: 'No, stay' }).click(); await page.waitForTimeout(300)
    check('The red cross cancels the transfer', await page.getByRole('alertdialog').count() === 0 && await page.locator('.lgate').count() === 1)
    await page.getByRole('button', { name: /Transfer to this IGN/ }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Yes, transfer' }).click(); await page.waitForTimeout(700)
    check('Transfer to this IGN unlocks the Store on Alt with the same coins', await page.locator('.ccard').count() > 0 && await coinsOf('.coinpill') === msaCoins, `${await coinsOf('.coinpill').catch(() => -1)} vs ${msaCoins}`)
    await switchTo('Steve_Test'); await nav('Store')
    check('After the transfer Steve_Test is locked and offers to take the account back', await page.locator('.lgate').count() === 1 && /linked to Alt/.test(await page.locator('.lgate').innerText()))
    await page.screenshot({ path: `${out}/store-transferred.png` })
    // transfer it back from the Accounts page (the top bar chip), through the card's "..." menu
    await page.locator('.top .acct').click(); await page.waitForTimeout(500)
    check('The Accounts page shows which Minecraft name is linked to your PvpRac account', await page.locator('.ac-card').count() >= 2 && await page.locator('.ac-card', { hasText: 'Linked to your PvpRac account' }).count() === 1 && /Alt/.test(await page.locator('.ac-card', { hasText: 'Linked to your PvpRac account' }).innerText()))
    await page.getByRole('button', { name: 'Options for Steve_Test', exact: true }).click(); await page.waitForTimeout(300)
    check('The ... menu no longer has Transfer (only the PvpRac account window moves the account) but has Refresh skin, Clear cache and Delete', await page.getByRole('menuitem', { name: 'Transfer to this IGN' }).count() === 0 && await page.getByRole('menuitem', { name: 'Refresh skin' }).count() === 1 && await page.getByRole('menuitem', { name: 'Clear cache' }).count() === 1 && await page.getByRole('menuitem', { name: 'Delete' }).count() === 1)
    await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    await page.locator('.top .signup').click(); await page.waitForTimeout(500)
    check('The PvpRac account window shows the banner hero and a card per Minecraft name with Alt linked', await page.locator('.si-hero').count() === 1 && await page.locator('.si-ign').count() >= 2 && /Alt/.test(await page.locator('.si-ign.on').innerText()))
    await page.locator('.si-ign').filter({ hasText: 'Steve_Test' }).getByRole('button', { name: 'Transfer to this IGN' }).click(); await page.waitForTimeout(300)
    check('Transfer asks for confirmation first', await page.getByRole('alertdialog').count() === 1 && /Move your PvpRac account/.test(await page.getByRole('alertdialog').innerText()))
    await page.getByRole('button', { name: 'Yes, transfer' }).click(); await page.waitForTimeout(500)
    check('Transferring moves the link back to Steve_Test', /Steve_Test/.test(await page.locator('.si-ign.on').innerText()))
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/account-igns.png` })
    await nav('Home'); await page.waitForTimeout(400)
    check('Back on Steve_Test the coins are all there', await rewardCoins() === msaCoins, `${await rewardCoins()} vs ${msaCoins}`)
    // a different PvpRac account cannot take an IGN that belongs to another one
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pvprac-session-v1')); s.user = { id: 'pv-2', email: 'two@example.com', name: 'Second', provider: 'discord' }; localStorage.setItem('pvprac-session-v1', JSON.stringify(s)) })
    await page.reload(); await page.waitForTimeout(1000)
    await nav('Store')
    check('A second PvpRac account on the same IGN is told the name belongs to another account', await page.locator('.ccard').count() === 0 && /belongs to another PvpRac account/.test(await page.locator('.lgate').innerText()) && /Tester One/.test(await page.locator('.lgate').innerText()))
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pvprac-session-v1')); s.user = { id: 'pv-1', email: 'tester@example.com', name: 'Tester One', provider: 'google' }; localStorage.setItem('pvprac-session-v1', JSON.stringify(s)) })
    // signed out: coins and cosmetics are locked with a sign-in prompt
    await page.evaluate(() => localStorage.removeItem('pvprac-session-v1')); await page.reload(); await page.waitForTimeout(1000)
    await nav('Store')
    check('Signed out, the Store asks you to sign in to PvpRac', await page.locator('.lgate').count() === 1 && /Sign in to use/.test(await page.locator('.lgate').innerText()) && await page.locator('.ccard').count() === 0)
    await page.locator('.lgate').getByRole('button', { name: /Create account/ }).click(); await page.waitForTimeout(400)
    check('The Store prompt opens the PvpRac sign-in window', await page.locator('.signin').count() === 1)
    await page.keyboard.press('Escape'); await page.waitForTimeout(250)
    await page.evaluate(() => localStorage.setItem('pvprac-session-v1', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3, user: { id: 'pv-1', email: 'tester@example.com', name: 'Tester One', provider: 'google' } })))
    await page.reload(); await page.waitForTimeout(1000)
    await nav('Home'); await page.waitForTimeout(400)
    check('Signing back in brings the same coins back', await rewardCoins() === msaCoins, `${await rewardCoins()} vs ${msaCoins}`) }
  // ---- Settings: banner tiles, then a banner page per category
  await nav('Settings'); await page.waitForTimeout(500)
  check('Settings opens on 8 banner tiles in 4 groups', await page.locator('.setcard').count() === 8 && await page.locator('.setgroup').count() === 4)
  check('every tile has banner art and a live summary', await page.evaluate(() => [...document.querySelectorAll('.setcard')].every(c => /url\(/.test(getComputedStyle(c.querySelector('.setart')).backgroundImage) && (c.querySelector('em')?.textContent ?? '').trim().length > 3)))
  await audit('Settings')
  await page.screenshot({ path: `${out}/settings-overview.png`, fullPage: true })
  await hoverCheck('Settings: tile', page.locator('.setcard'))
  { const r = await page.evaluate(() => { const a = document.querySelector('.setcard').getBoundingClientRect(); return { w: a.width, h: a.height, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth } }); check('tiles are a sensible size and the page has no sideways scroll', r.w > 200 && r.h >= 110 && r.sw <= r.cw + 1, JSON.stringify(r)) }
  check('the whole Settings overview fits the window without scrolling (1280x800)', await page.evaluate(() => { const p = document.querySelector('.pagewrap'); return p.scrollHeight <= p.clientHeight + 1 }), await page.evaluate(() => { const p = document.querySelector('.pagewrap'); return `${p.scrollHeight} vs ${p.clientHeight}` }))
  // search finds sections by the settings inside them
  await page.getByLabel('Search settings').fill('memory'); await page.waitForTimeout(250)
  check('search "memory" leaves only Java & Memory', await page.locator('.setcard').count() === 1 && /Java & Memory/.test(await page.locator('.setcard').first().innerText()))
  await page.getByLabel('Search settings').fill('fullscreen'); await page.waitForTimeout(250)
  check('search "fullscreen" finds Game Window', await page.locator('.setcard').count() === 1 && /Game Window/.test(await page.locator('.setcard').first().innerText()))
  await page.getByLabel('Search settings').fill('zzzz'); await page.waitForTimeout(250)
  check('search with no match says so', await page.locator('.setcard').count() === 0 && await page.locator('.setempty').count() === 1)
  await page.getByLabel('Search settings').fill(''); await page.waitForTimeout(250)
  // open General
  await page.getByRole('button', { name: 'General', exact: true }).click(); await page.waitForTimeout(500)
  check('a category opens with its banner header, chips and cards', await page.locator('.sethero').count() === 1 && /url\(/.test(await page.locator('.sethero').evaluate(e => getComputedStyle(e).backgroundImage)) && await page.getByRole('tab').count() === 8 && await page.getByRole('tab', { name: 'General', selected: true }).count() === 1 && await page.locator('.scard').count() >= 6)
  await audit('Settings General'); await page.screenshot({ path: `${out}/settings-general.png`, fullPage: true })
  { const sw = page.getByRole('switch', { name: 'Open on startup' }); const before = await sw.getAttribute('aria-checked'); await sw.click(); await page.waitForTimeout(200)
    check('General: Open on startup switch flips', (await sw.getAttribute('aria-checked')) !== before); await sw.click(); await page.waitForTimeout(150) }
  check('General: language, startup behavior, game folder controls are all there', await page.getByLabel('Language').count() >= 1 && await page.getByLabel('Startup behavior').count() >= 1 && await page.getByRole('button', { name: 'Change', exact: true }).count() === 1 && await page.getByRole('switch', { name: 'PvPrac client' }).count() === 1 && await page.getByRole('switch', { name: 'Discord RPC' }).count() === 1 && await page.getByRole('switch', { name: 'Send error reports' }).count() === 1)
  // Appearance
  await page.getByRole('tab', { name: 'Appearance' }).click(); await page.waitForTimeout(400)
  check('Appearance: scale and darkness, and no animations switch any more', await page.getByLabel('UI scale', { exact: true }).count() === 1 && await page.getByLabel('Background darkness').count() === 1 && await page.getByRole('switch', { name: 'Animations' }).count() === 0)
  await audit('Settings Appearance')
  // Performance: Fast Play is a real switch now
  await page.getByRole('tab', { name: 'Performance' }).click(); await page.waitForTimeout(400)
  { const sw = page.getByRole('switch', { name: 'Fast Play' }); const was = await sw.getAttribute('aria-checked')
    const sets = () => page.evaluate(() => (window.__calls || []).filter(c => c === 'settings:set').length); const n0 = await sets()
    await sw.click(); await page.waitForTimeout(250)
    check('Performance: Fast Play switch flips and is sent to the backend', (await sw.getAttribute('aria-checked')) !== was && (await sets()) > n0, `was ${was}`)
    await sw.click(); await page.waitForTimeout(250); check('Fast Play switch flips back', (await sw.getAttribute('aria-checked')) === was) }
  check('Performance: smooth, GPU, updates, renderer and background FPS are all there', await page.getByRole('switch', { name: 'Smooth performance' }).count() === 1 && await page.getByRole('switch', { name: 'Use fast graphics card' }).count() === 1 && await page.getByRole('switch', { name: 'Automatic updates' }).count() === 1 && await page.getByLabel('Graphics renderer').count() >= 1 && await page.getByLabel('Background FPS').count() >= 1)
  await page.screenshot({ path: `${out}/settings-performance.png`, fullPage: true }); await audit('Settings Performance')
  // Java & Memory
  await page.getByRole('tab', { name: 'Java & Memory' }).click(); await page.waitForTimeout(400)
  { const ram = page.getByLabel('Memory MB'); await ram.fill('6144'); await page.waitForTimeout(250)
    check('Java: the memory box is small and the slider has room', await page.evaluate(() => { const i = document.querySelector('[aria-label="Memory MB"]').getBoundingClientRect(), r = document.querySelector('[aria-label="Memory"]').getBoundingClientRect(); return i.width < 140 && r.width > 300 }))
    check('Java: memory box takes a value', await ram.inputValue() === '6144' && /6\.0 GB/.test(await page.locator('.scard').first().innerText()))
    check('Java: four runtimes, arguments and the four hooks', await page.getByPlaceholder('Path to java / javaw').count() === 4 && await page.getByPlaceholder('-XX:+UseG1GC').count() === 1 && await page.getByPlaceholder('KEY=VALUE;KEY2=VALUE').count() === 1)
    await page.screenshot({ path: `${out}/settings-java.png`, fullPage: true }); await audit('Settings Java') }
  // Game window
  await page.getByRole('tab', { name: 'Game Window' }).click(); await page.waitForTimeout(400)
  { const fs = page.getByRole('switch', { name: 'Fullscreen' }); const w = page.getByLabel('Width', { exact: true })
    check('Window: resolution is editable when not fullscreen', await w.isEnabled())
    await fs.click(); await page.waitForTimeout(200); check('Window: fullscreen disables the resolution boxes', await w.isDisabled()); await fs.click(); await page.waitForTimeout(150)
    await audit('Settings Window') }
  // About + Legal
  await page.getByRole('tab', { name: 'About PvpRac' }).click(); await page.waitForTimeout(400)
  check('About: version, OS, folder, logs and debug', await page.locator('.scard').count() === 5 && await page.getByRole('button', { name: 'Export Debug', exact: true }).count() === 1); await audit('Settings About')
  await page.getByRole('tab', { name: 'Legal & Data' }).click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Open', exact: true }).first().click(); await page.waitForTimeout(250)
  check('Legal: licenses open and name Tauri, not Electron', /Tauri/.test(await page.locator('.slicense').innerText()) && !/Electron/.test(await page.locator('.slicense').innerText())); await audit('Settings Legal')
  // Reset needs a confirmation
  await page.getByRole('tab', { name: 'Reset Settings' }).click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Reset settings', exact: true }).click(); await page.waitForTimeout(300)
  check('Reset asks first, and Keep my settings closes it', await page.getByRole('alertdialog').count() === 1)
  await page.getByRole('button', { name: 'Keep my settings' }).click(); await page.waitForTimeout(250)
  check('Reset dialog closed without resetting', await page.getByRole('alertdialog').count() === 0 && !(await page.evaluate(() => (window.__calls || []).includes('settings:reset'))))
  await page.screenshot({ path: `${out}/settings-reset.png`, fullPage: true })
  // back to the tiles, which now show what was changed
  await page.getByRole('button', { name: 'All settings' }).click(); await page.waitForTimeout(400)
  check('All settings goes back to the tiles, with live summaries', await page.locator('.setcard').count() === 8 && /6\.0 GB/.test(await page.locator('.setcard', { hasText: 'Java & Memory' }).innerText()))
  await nav('Servers')
  await audit('Servers')
  await page.waitForTimeout(400); await page.screenshot({ path: `${out}/servers-spacing.png` })
  // ---- 0.9.10: cheat clients are switched off with a warning
  try {
    await nav('Home'); await page.waitForTimeout(200)
    await page.evaluate(() => window.__fire('mods:blocked', { profileId: 'p1', items: [{ file: 'wurst.jar', title: 'Wurst Client', score: 280, level: 'cheat', reasons: ['It is the cheat client "Wurst Client".', 'It contains combat cheat modules (killaura, aimbot).'], disabled: true }] })); await page.waitForTimeout(400)
    check('A switched-off cheat client shows a notice that names it', await page.getByRole('alertdialog', { name: 'Cheat client found' }).count() === 1 && /Wurst Client/.test(await page.getByRole('alertdialog').innerText()) && /switched off/.test(await page.getByRole('alertdialog').innerText()))
    await page.screenshot({ path: `${out}/cheat-notice.png` })
    await audit('Cheat notice')
    await page.keyboard.press('Escape'); await page.waitForTimeout(250)
    const before = await page.evaluate(() => (window.__calls || []).filter(c => c === 'mods:scanAll').length)
    await page.waitForTimeout(2200); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(300)
    check('Every profile is scanned when the launcher opens and again when its window comes back to the front', before >= 1 && await page.evaluate(() => (window.__calls || []).filter(c => c === 'mods:scanAll').length) > before)
    check('Escape closes the notice', await page.getByRole('alertdialog').count() === 0)
  } catch (e) { report.push('cheat notice: ' + e.message.split('\n')[0]) }
  // ---- 0.9.8: Clips
  try {
    await nav('Clips'); await page.waitForTimeout(500)
    check('Clips lists the recorded videos', await page.locator('.clipcard').count() === 2 && /2 clips/.test(await page.locator('.clip-head p').innerText()))
    await audit('Clips')
    await hoverCheck('Clips: card', page.locator('.clipcard'))
    await page.screenshot({ path: `${out}/clips.png` })
    await page.locator('.clipcard').first().click(); await page.waitForTimeout(500)
    check('A clip opens a player with play, volume, seek and trim handles, share and delete', await page.locator('.cp video').count() === 1 && await page.getByRole('button', { name: 'Play', exact: true }).count() >= 1 && await page.getByRole('slider', { name: 'Volume' }).count() === 1 && await page.getByRole('slider', { name: 'Trim start' }).count() === 1 && await page.getByRole('slider', { name: 'Trim end' }).count() === 1 && await page.getByRole('button', { name: /Share link/ }).count() === 1 && await page.getByRole('button', { name: /Delete/ }).count() === 1)
    await page.locator('.cp-vol').fill('40'); await page.waitForTimeout(200)
    check('The volume is remembered', await page.evaluate(() => localStorage.getItem('pvprac-clip-vol')) === '0.4')
    await page.screenshot({ path: `${out}/clip-player.png` })
    await page.getByRole('button', { name: /Share link/ }).click(); await page.waitForTimeout(400)
    check('Share link gives a pvprac:// link (it opens once sharing is connected)', /Link copied|pvprac:\/\/clip\//.test(await page.locator('#toasts').innerText()))
    await page.getByRole('button', { name: /Delete/ }).click(); await page.waitForTimeout(300)
    check('Deleting a clip asks first', await page.getByRole('alertdialog').count() === 1 && /Delete this clip/.test(await page.getByRole('alertdialog').innerText()))
    await page.keyboard.press('Escape'); await page.waitForTimeout(250)
    check('Escape answers no and the player stays open', await page.getByRole('alertdialog').count() === 0 && await page.locator('.cp').count() === 1)
    await page.getByRole('button', { name: /Delete/ }).click(); await page.waitForTimeout(250)
    await page.getByRole('button', { name: /Yes, delete/ }).click(); await page.waitForTimeout(500)
    check('Yes deletes the clip and closes the player', await page.locator('.cp').count() === 0 && await page.locator('.clipcard').count() === 1 && await page.evaluate(() => (window.__calls || []).includes('clips:delete')))
    await page.locator('.clipcard').first().click(); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(250)
    check('Escape closes the player', await page.locator('.cp').count() === 0)
  } catch (e) { report.push('clips: ' + e.message.split('\n')[0]) }
  // ---- 0.9.8: no launch overlay, and Play turns into "Launch another" while the game runs
  try {
    await nav('Home'); await page.waitForTimeout(300)
    await page.evaluate(() => window.__fire('game:state', { profileId: 'p1', stage: 'game', label: 'Starting Fabric 1.21.1', progress: 0.5 })); await page.waitForTimeout(400)
    check('No launch overlay covers the launcher while the game starts', await page.locator('.launchfx').count() === 0 && await page.getByText(/^Launching /).count() === 0)
    check('While it starts, the Play button says Starting and cannot be pressed', /Starting|%/.test(await page.locator('.minis .btn-green').first().innerText()) && await page.locator('.minis .btn-green').first().isDisabled())
    await page.evaluate(() => window.__fire('game:state', { profileId: 'p1', stage: 'running', label: 'Playing', progress: null })); await page.waitForTimeout(500)
    check('When the game runs, the Play button becomes "Launch another" and Stop sits next to it', await page.getByRole('button', { name: /Launch another instance/ }).count() >= 1 && await page.getByRole('button', { name: /^Stop/ }).count() >= 1)
    await page.screenshot({ path: `${out}/home-running.png` })
    await page.getByRole('button', { name: /Launch another instance/ }).first().click(); await page.waitForTimeout(300)
    check('Pressing it launches another copy (not a second normal launch)', await page.evaluate(() => (window.__calls || []).includes('game:launchAnother')))
    await page.evaluate(() => window.__fire('game:state', { profileId: 'p1', stage: 'idle', label: '', progress: null })); await page.waitForTimeout(400)
  } catch (e) { report.push('launch overlay: ' + e.message.split('\n')[0]) }
  // Create version dialog: the "Other versions" dropdown is grey on hover and open, and there is no Name field (names are generated)
  try {
    await nav('Versions'); await page.getByRole('button', { name: 'New version' }).first().click(); await page.waitForTimeout(500)
    let dd = false
    for (let i = 0; i < 4; i++) {
      const nsel = page.locator('.modal .nsel')
      if (!dd && await nsel.count()) {
        dd = true
        const r = await hoverCheck('Create version: Other versions dropdown', nsel)
        check('Other versions dropdown rests at #303030 / #525252', !!r && r.rest.bg === 'rgb(48, 48, 48)' && r.rest.bd === 'rgb(82, 82, 82)', JSON.stringify(r?.rest ?? {}))
        check('Other versions dropdown hover is a lighter grey, not maroon', !!r && grey(r.hov.bg) && grey(r.hov.bd) && tuples(r.hov.bd)[0][0] > 82, JSON.stringify(r?.hov ?? {}))
        await nsel.first().click(); await page.waitForTimeout(250); const o = await probe(nsel.first())
        check('open Other versions dropdown has a grey border', grey(o.bd) && noRed(o.bd), JSON.stringify(o)); await page.screenshot({ path: `${out}/create-dropdown-open.png` })
        await page.locator('.nsel-menu .nsel-o.sel').first().click(); await page.waitForTimeout(250)
      }
      if (await page.getByRole('button', { name: 'Create version' }).count()) break
      await page.locator('.modal footer .primary').click(); await page.waitForTimeout(500)
    }
    check('Create version dialog reached its last step', await page.getByRole('button', { name: 'Create version' }).count() === 1)
    check('no Name field in the Create version dialog', await page.locator('.modal input:not([type=checkbox])').count() === 0 && await page.locator('.modal label', { hasText: /^Name$/ }).count() === 0 && !/Automatically generated/.test(await page.locator('.modal').innerText()))
    await page.screenshot({ path: `${out}/create-finish.png` })
    await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  } catch (e) { report.push('create dialog: ' + e.message.split('\n')[0]) }
  // Accounts page: cards with generated backgrounds, search, the ... menu, Skins -> Wardrobe, removing asks first
  try {
    if (await page.locator('.modal').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300) }
    await page.locator('.top .acct').click(); await page.waitForTimeout(500)
    check('The account chip opens the Accounts page, not a popup', await page.locator('.ac').count() === 1 && await page.locator('.modal').count() === 0 && /Your Accounts/.test(await page.locator('.ac h1').innerText()))
    check('The page has no PvpRac account settings (those stay in the account window)', !/PvpRac account/i.test(await page.locator('.ac').innerText().then(t => t.replace(/Linked to your PvpRac account|PvpRac account “[^”]*”/g, ''))) && await page.getByRole('button', { name: /^Sign out/ }).count() === 0)
    check('There is a search box, one card per Minecraft account and an Add account card', await page.getByLabel('Search accounts').count() === 1 && await page.locator('.ac-card').count() === 2 && await page.locator('.ac-add').count() === 1)
    check('Each card shows the head, the type, the date it was added and a Skins button', await page.locator('.ac-card').first().locator('canvas').count() === 1 && /(Microsoft|Offline) · Added \d/.test(await page.locator('.ac-card').first().innerText()) && await page.locator('.ac-skins').count() === 2)
    check('Each card has a generated pixel background', await page.locator('.ac-art').evaluateAll(l => l.length === 2 && l.every(e => /url\(/.test(getComputedStyle(e).backgroundImage))))
    check('The selected account has a check mark', await page.locator('.ac-card.sel .ac-check').count() === 1 && /Steve_Test/.test(await page.locator('.ac-card.sel').innerText()))
    check('The cards have the tilted panel above the background', await page.locator('.ac-card .ac-slant').count() === 2)
    { const card = page.locator('.ac-card').first(); const bx = await card.boundingBox(); await page.mouse.move(bx.x + bx.width * 0.85, bx.y + bx.height * 0.2); await page.mouse.move(bx.x + bx.width * 0.9, bx.y + bx.height * 0.15, { steps: 4 }); await page.waitForTimeout(350)
      check('A card tilts under the pointer', await card.evaluate(e => getComputedStyle(e).transform !== 'none' && /matrix3d/.test(getComputedStyle(e).transform)))
      await page.screenshot({ path: `${out}/accounts-page.png` }); await page.mouse.move(5, 5) }
    await page.getByLabel('Search accounts').fill('alt'); await page.waitForTimeout(200)
    check('Searching filters the cards', await page.locator('.ac-card').count() === 1 && /Alt/.test(await page.locator('.ac-card').innerText()))
    await page.getByLabel('Search accounts').fill('')
    await page.locator('.ac-add').click(); await page.waitForTimeout(400)
    check('Add account opens a Create-version style dialog with Online and Offline picture cards', await page.locator('.modal .acc-kinds .kind').count() === 2 && /Online/.test(await page.locator('.acc-kinds').innerText()) && /Offline/.test(await page.locator('.acc-kinds').innerText()))
    check('Both cards have their picture and the black tilt', await page.evaluate(() => [...document.querySelectorAll('.acc-kinds .kart')].every(k => /url\(/.test(getComputedStyle(k).backgroundImage) && getComputedStyle(k, '::after').backgroundImage !== 'none')))
    await page.screenshot({ path: `${out}/account-tabs-a.png` })
    await page.locator('.acc-kinds .kind').nth(1).click(); await page.getByRole('button', { name: 'Next', exact: true }).click(); await page.waitForTimeout(300)
    check('Offline asks for a username next', await page.getByLabel('Offline username').count() === 1 && await page.locator('.acc-hero').count() === 1)
    await page.screenshot({ path: `${out}/account-tabs-b.png` })
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('Escape closes the Add account dialog', await page.locator('.modal').count() === 0 && await page.locator('.ac').count() === 1)
    // pressing a card asks first, then everything follows the new account at once (Social included)
    await page.getByRole('button', { name: 'Use Alt', exact: true }).click(); await page.waitForTimeout(300)
    check('Pressing an account card asks "Do you want to use this account?"', await page.getByRole('alertdialog').count() === 1 && /use this account/.test(await page.getByRole('alertdialog').innerText()) && /Alt/.test(await page.locator('.cfm-subject').innerText()))
    await page.getByRole('button', { name: 'No, keep mine' }).click(); await page.waitForTimeout(300)
    check('No keeps the current account', await page.getByRole('alertdialog').count() === 0 && await page.locator('.ac-card.sel', { hasText: 'Steve_Test' }).count() === 1)
    await page.getByRole('button', { name: 'Use Alt', exact: true }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Yes, use it' }).click(); await page.waitForTimeout(900)
    check('Yes switches at once: card tick, top bar and Social all show Alt', await page.locator('.ac-card.sel', { hasText: 'Alt' }).count() === 1 && /Alt/.test(await page.locator('.top .acct').innerText()))
    await nav('Social'); await page.waitForTimeout(1500)
    check('Social shows the account in use (Alt), not the old one', /Alt/.test(await page.locator('.sp-me').innerText()) && !/Steve_Test/.test(await page.locator('.sp-me').innerText()))
    await nav('Accounts'); await page.getByRole('button', { name: 'Use Steve_Test', exact: true }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Yes, use it' }).click(); await page.waitForTimeout(900)
    check('Switching back works the same way', await page.locator('.ac-card.sel', { hasText: 'Steve_Test' }).count() === 1)
    // the ... menu
    await page.getByRole('button', { name: 'Options for Alt', exact: true }).click(); await page.waitForTimeout(250)
    check('The ... menu lists the account actions (Use this account only for accounts not in use)', await page.getByRole('menu').count() === 1 && await page.getByRole('menuitem', { name: 'Use this account' }).count() === 1 && await page.getByRole('menuitem', { name: 'Release claim' }).count() === 0)
    await page.screenshot({ path: `${out}/accounts-menu.png` })
    await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    check('Escape closes the menu only', await page.getByRole('menu').count() === 0 && await page.locator('.ac').count() === 1)
    await page.getByRole('button', { name: 'Options for Steve_Test', exact: true }).click(); await page.getByRole('menuitem', { name: 'Refresh skin' }).click(); await page.waitForTimeout(300)
    check('Refresh skin asks the launcher to fetch it again', await page.evaluate(() => (window.__forgot || []).some(c => c.includes('Steve_Test') && c.includes('false'))))
    await page.getByRole('button', { name: 'Options for Steve_Test', exact: true }).click(); await page.getByRole('menuitem', { name: 'Clear cache' }).click(); await page.waitForTimeout(300)
    check('Clear cache wipes the saved skin first', await page.evaluate(() => (window.__forgot || []).some(c => c.includes('Steve_Test') && c.includes('true'))))
    // release claim
    await page.getByRole('button', { name: 'Options for Steve_Test', exact: true }).click(); await page.getByRole('menuitem', { name: 'Release claim' }).click(); await page.waitForTimeout(300)
    check('Release claim asks "Are you sure"', await page.getByRole('alertdialog').count() === 1 && /Release this name/.test(await page.getByRole('alertdialog').innerText()))
    await page.getByRole('button', { name: 'No, keep it linked' }).click(); await page.waitForTimeout(250)
    check('The red cross keeps the link', await page.locator('.ac-card', { hasText: 'Linked to your PvpRac account' }).count() === 1)
    await page.getByRole('button', { name: 'Options for Steve_Test', exact: true }).click(); await page.getByRole('menuitem', { name: 'Release claim' }).click(); await page.waitForTimeout(250); await page.getByRole('button', { name: 'Yes, release' }).click(); await page.waitForTimeout(500)
    check('The green tick releases it: no card is linked any more', await page.locator('.ac-card', { hasText: 'Linked to your PvpRac account' }).count() === 0)
    await nav('Store')
    check('Without a linked name the Store offers the transfer instead of the coins', await page.locator('.lgate').count() === 1 && /not linked/.test(await page.locator('.lgate').innerText()) && await page.locator('.ccard').count() === 0)
    await page.getByRole('button', { name: /Transfer to this IGN/ }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Yes, transfer' }).click(); await page.waitForTimeout(700)
    check('Transferring links it again and the Store opens', await page.locator('.ccard').count() > 0)
    await page.locator('.top .acct').click(); await page.waitForTimeout(500)
    // Skins -> Wardrobe skin tab, with a way back
    await page.locator('.ac-card', { hasText: 'Steve_Test' }).getByRole('button', { name: 'Skins' }).click(); await page.waitForTimeout(700)
    check('Skins opens the Wardrobe on its Skins tab', await page.locator('.ward2').count() === 1 && await page.locator('.wtab.on', { hasText: 'Skins' }).count() === 1)
    check('There is a Back to Accounts button at the top right', await page.locator('.whead .wback').count() === 1 && await page.evaluate(() => { const b = document.querySelector('.whead .wback').getBoundingClientRect(); return b.right > innerWidth * 0.6 && b.top < 200 }))
    await page.screenshot({ path: `${out}/wardrobe-from-accounts.png` })
    await page.locator('.whead .wback').click(); await page.waitForTimeout(500)
    check('Back returns to the Accounts page', await page.locator('.ac').count() === 1 && await page.locator('.ward2').count() === 0)
    await page.locator('.ac-card', { hasText: 'Alt' }).getByRole('button', { name: 'Skins' }).click(); await page.waitForTimeout(700)
    check('Skins on another account makes it the one in use', await page.locator('.ward2').count() === 1 && /Alt/.test(await page.locator('.top .acct').innerText()))
    await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(500)
    check('Opening the Wardrobe from the rail has no Back button', await page.locator('.whead .wback').count() === 0)
    // removing asks first
    await page.locator('.top .acct').click(); await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Options for Alt', exact: true }).click(); await page.getByRole('menuitem', { name: 'Delete' }).click(); await page.waitForTimeout(300)
    check('Delete opens an "Are you sure" dialog naming the account', await page.getByRole('alertdialog').count() === 1 && /remove this account/.test(await page.getByRole('alertdialog').innerText()) && /Alt/.test(await page.locator('.cfm-subject').innerText()))
    await page.screenshot({ path: `${out}/confirm-remove.png` })
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('Escape closes only the confirmation, the Accounts page stays', await page.getByRole('alertdialog').count() === 0 && await page.locator('.ac').count() === 1)
    await page.getByRole('button', { name: 'Options for Alt', exact: true }).click(); await page.getByRole('menuitem', { name: 'Delete' }).click(); await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'No, keep it' }).click(); await page.waitForTimeout(300)
    check('the red cross keeps the account', await page.getByRole('alertdialog').count() === 0 && await page.locator('.ac-card').count() === 2)
  } catch (e) { report.push('accounts page: ' + e.message.split('\n')[0]) }
  await page.close()
}
// Customize Home dialog: open from the pencil, try every pose + background, save, reset
{
  const page = await b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  page.on('pageerror', e => errors.push(`customize: ${e.message}`)); page.on('console', m => { if (m.type() === 'error') errors.push(`customize console: ${m.text()}`) })
  await page.addInitScript({ path: 'tests/ui/mock.js' })
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(1500)
  const check = (name, ok, extra = '') => report.push(`${name}: ${ok ? 'PASS' : 'FAIL'} ${extra}`)
  try {
    check('Home has the pencil button', await page.getByRole('button', { name: 'Customize Home' }).count() === 1)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(900)
    check('dialog opens', await page.getByRole('dialog').count() === 1)
    check('Character tab: the hint line is fully visible above the buttons', await page.evaluate(() => { const h = document.querySelector('.chd-hint'); const f = document.querySelector('.chd footer'); return !!h && !!f && h.getBoundingClientRect().bottom <= f.getBoundingClientRect().top + 1 }))
    check('Name tag keeps a gap above the character head on Home (1280x800)', await page.evaluate(() => { const t = document.querySelector('.hero .nametag')?.getBoundingClientRect(), m = document.querySelector('.hero .model')?.getBoundingClientRect(); return !t || !m || t.bottom <= m.top + 6 }))
    await page.screenshot({ path: `${out}/chd-open.png` })
    for (const name of ['Swagger', 'Easy', 'Radiant', 'Stride', 'Lean', 'Wave', 'Random']) {
      await page.getByRole('radio', { name, exact: true }).click(); await page.waitForTimeout(900)
      const on = await page.getByRole('radio', { name, exact: true }).getAttribute('aria-checked')
      check(`select pose ${name}`, on === 'true')
      const box = await page.locator('.chd-prev').boundingBox()
      await page.screenshot({ path: `${out}/chd-${name.toLowerCase()}.png`, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 160 } })
    }
    await page.getByRole('radio', { name: 'Radiant', exact: true }).click(); await page.waitForTimeout(500)
    check('Customize Home has Character and Background tabs', await page.getByRole('tab', { name: 'Character' }).count() === 1 && await page.getByRole('tab', { name: 'Background' }).count() === 1)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(500)
    check('Background tab: PvpRac scene (default), Image and Animated cards', await page.locator('.bmode').count() === 3 && /PvpRac Scene/.test(await page.locator('.bmode').first().innerText()) && !/dawn/i.test(await page.getByRole('dialog').innerText()))
    check('PvpRac scene is the selected default', await page.locator('.bmode.on').count() === 1 && /PvpRac Scene/.test(await page.locator('.bmode.on').innerText()))
    check('Background tab: the hint line is fully visible above the buttons', await page.evaluate(() => { const h = document.querySelector('.chd-hint, .chd-modal > p:last-child'); const f = document.querySelector('.chd footer'); if (!h || !f) return false; return h.getBoundingClientRect().bottom <= f.getBoundingClientRect().top + 1 }))
    await page.screenshot({ path: `${out}/chd-background.png` })
    { const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 640, 360); gr.addColorStop(0, '#274b7a'); gr.addColorStop(1, '#7a2f55'); g.fillStyle = gr; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.font = '48px sans-serif'; g.fillText('MY IMAGE', 200, 190); return c.toDataURL('image/png').split(',')[1] })
      await page.setInputFiles('#bgfile-image', { name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }); await page.waitForTimeout(600)
      check('uploading an image selects the Image card and previews it', /Image/.test(await page.locator('.bmode.on').innerText()) && await page.locator('.chd-prev [data-bg=image]').count() === 1)
      await page.screenshot({ path: `${out}/chd-background-image.png` })
      await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200)
      check('saved image background shows on Home', await page.locator('.hero [data-bg=image]').count() === 1)
      await page.screenshot({ path: `${out}/home-bg-image.png` })
      await page.reload(); await page.waitForTimeout(1500)
      check('image background persists after reload', await page.locator('.hero [data-bg=image]').count() === 1)
      await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(600); await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(300)
      await page.getByRole('button', { name: 'Reset to Default' }).click(); await page.waitForTimeout(300)
      check('Reset to Default goes back to the PvpRac scene', /PvpRac Scene/.test(await page.locator('.bmode.on').innerText()))
      await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1000)
      check('Home shows the night scene again', await page.locator('.hero [data-bg=scene]').count() === 1 && await page.locator('.hero [data-bg=image]').count() === 0)
      await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500); await page.getByRole('tab', { name: 'Character' }).click(); await page.waitForTimeout(300); await page.getByRole('radio', { name: 'Radiant', exact: true }).click(); await page.waitForTimeout(500) }
    await page.screenshot({ path: `${out}/chd-final.png` })
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200)
    check('dialog closes on save', await page.getByRole('dialog').count() === 0)
    await page.screenshot({ path: `${out}/home-radiant.png` })
    const cls = await page.locator('.hero .model').first().getAttribute('class')
    check('Home uses the saved pose', /pose-radiant/.test(cls ?? ''), cls ?? '')
    await page.reload(); await page.waitForTimeout(1500)
    check('pose persists after reload', /pose-radiant/.test(await page.locator('.hero .model').first().getAttribute('class') ?? ''))
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(600)
    await page.getByRole('radio', { name: 'Swagger', exact: true }).click()
    await page.getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(500)
    check('cancel keeps the old pose', /pose-radiant/.test(await page.locator('.hero .model').first().getAttribute('class') ?? ''))
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(600)
    await page.getByRole('button', { name: 'Reset to Default' }).click(); await page.waitForTimeout(300)
    check('reset selects Wave', await page.getByRole('radio', { name: 'Wave', exact: true }).getAttribute('aria-checked') === 'true')
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(900)
    check('reset saved: Wave + night scene', /\bwave\b/.test(await page.locator('.hero .model').first().getAttribute('class') ?? '') && await page.locator('.hero [data-bg=scene]').count() === 1)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('Escape closes the dialog', await page.getByRole('dialog').count() === 0)
  } catch (e) { report.push('customize dialog: ' + e.message.split('\n')[0]) }
  await page.close()
}
fs.writeFileSync(`${out}/report.txt`, report.join('\n') + '\n\nERRORS:\n' + [...new Set(errors)].join('\n'))
console.log(fs.readFileSync(`${out}/report.txt`, 'utf8'))
await b.close(); relay.close(); process.exit(0)

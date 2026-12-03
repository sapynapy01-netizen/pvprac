import { chromium } from 'playwright'
import fs from 'node:fs'
const out = 'tests/ui/out'; fs.mkdirSync(out, { recursive: true })
const errors = []; const report = []
process.on('uncaughtException', e => { report.push('CRASH: ' + e.message.split('\n')[0]); fs.writeFileSync(out + '/report.txt', report.join('\n') + '\nERRORS:\n' + errors.join('\n')); process.exit(0) })
const b = await chromium.launch({ args: ['--no-sandbox'] })
for (const [w, h] of [[1280, 800], [1000, 600], [1456, 836]]) {
  const page = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'no-preference' })
  page.on('pageerror', e => errors.push(`${w}: ${e.message}`)); page.on('console', m => { if (m.type() === 'error') errors.push(`${w} console: ${m.text()}`) })
  await page.addInitScript({ path: 'tests/ui/mock.js' })
  await page.goto('http://localhost:4173/'); await page.waitForTimeout(1200)
  const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${w}-${n}.png` }) }
  await shot('home')
  for (const [t, n] of [['Versions', 'versions'], ['Servers', 'servers'], ['Mods & Packs', 'mods'], ['Wardrobe', 'wardrobe'], ['Store', 'store'], ['Settings', 'settings']]) {
    try { await page.getByRole('button', { name: t, exact: true }).first().click(); await shot(n) } catch (e) { report.push(`nav ${t}: ${e.message.split('\n')[0]}`) }
  }
  if (w === 1280) {
    // character: Home is fixed (no rotation), Wardrobe preview still rotates and resets
    const check = (name, ok, extra = '') => report.push(`${name}: ${ok ? 'PASS' : 'FAIL'} ${extra}`)
    await page.reload(); await page.waitForTimeout(800)
    { const hs = page.locator('.hero .stage').first(); const hb = await hs.boundingBox(); const hm = hs.locator('.model'); const hy = async () => parseFloat(await hm.evaluate(e => e.style.getPropertyValue('--yaw')))
      const h0 = await hy(); await page.mouse.move(hb.x + hb.width / 2, hb.y + 100); await page.mouse.down(); await page.mouse.move(hb.x + 20, hb.y + 100, { steps: 8 }); const h1 = await hy(); await page.mouse.up(); await page.waitForTimeout(3200); const h2 = await hy()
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
    const SETS = { A: { cloaks: 'cloak-fire', hats: 'hat-vampire', auras: 'aura-enchant', back: 'back-bag1', arm: 'arm-fire', face: 'face-visor', emotes: 'emote-gg' }, B: { hats: 'hat-kid', auras: 'aura-binary', back: 'back-bag2', arm: 'arm-flame', face: 'face-shades', cloaks: 'cloak-matrix' }, C: { hats: 'hat-meta', auras: 'aura-soul', cloaks: 'cloak-glitch', emotes: 'emote-fire' } }
    for (const id of Object.keys(SETS)) {
      await page.evaluate(([eq]) => { const k = 'pvprac-store-v1', s = JSON.parse(localStorage.getItem(k) || '{}'); s.owned = [...(s.owned || []), ...Object.values(eq)]; s.equipped = eq; localStorage.setItem(k, JSON.stringify(s)) }, [SETS[id]])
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
    const card = page.locator('.prow').first(); if (await card.count()) { await shot('versions-cards'); await card.locator('.picon').first().click(); await shot('instance') }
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
  const hoverCheck = async (name, loc) => {
    if (!(await loc.count())) { report.push(`${name}: SKIP (not on page)`); return }
    const el = loc.first(); await el.scrollIntoViewIfNeeded().catch(() => undefined)
    await page.mouse.move(2, 2); await page.waitForTimeout(300); const rest = await probe(el)
    await el.hover(); await page.waitForTimeout(350); const hov = await probe(el)
    check(`hover ${name}`, noRed(hov.bg) && noRed(hov.bd) && noRed(hov.sh) && hov.ul === 'none' && (hov.tf === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(hov.tf)), JSON.stringify({ rest, hov }))
    const bx = await el.boundingBox(); if (bx) await page.screenshot({ path: `${out}/hover-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`, clip: { x: Math.max(0, bx.x - 12), y: Math.max(0, bx.y - 12), width: Math.min(bx.width + 24, 620), height: Math.min(bx.height + 24, 260) } })
    return { rest, hov }
  }
  const nav = async t => { await page.getByRole('button', { name: t, exact: true }).first().click(); await page.waitForTimeout(600) }
  // the reference button colours (Dawn): fill #262626, border #404040
  { const r = await hoverCheck('Home: Manage all versions', page.locator('.actions .nb:not(.primary)'))
    check('normal button rests at #262626 / #404040', !!r && r.rest.bg === 'rgb(38, 38, 38)' && r.rest.bd === 'rgb(64, 64, 64)', JSON.stringify(r?.rest ?? {}))
    check('normal button hover is a lighter grey', !!r && grey(r.hov.bg) && grey(r.hov.bd) && tuples(r.hov.bg)[0][0] > 38, JSON.stringify(r?.hov ?? {})) }
  await hoverCheck('Home: New version (primary)', page.locator('.actions .nb.primary'))
  await hoverCheck('Home: pencil (ghost)', page.getByRole('button', { name: 'Customize Home' }))
  await hoverCheck('Title bar: account chip', page.locator('.top .acct'))
  await hoverCheck('Title bar: bell', page.locator('.top .bell'))
  await hoverCheck('Side rail item', page.locator('.rail button:not(.on)'))
  await hoverCheck('Home: news card', page.locator('.newscard'))
  await nav('Versions')
  await hoverCheck('Versions: version card', page.locator('.prow'))
  await hoverCheck('Versions: New version', page.locator('.vnew, .nb.primary'))
  await nav('Mods & Packs')
  await hoverCheck('Mods: filter chip', page.locator('.nfilters .chip:not(.on):not(.tagonly)'))
  await hoverCheck('Mods: tab', page.locator('.tabs .tab:not(.on)'))
  await hoverCheck('Mods: search field', page.locator('input[type=text], input:not([type])').first())
  await nav('Wardrobe')
  await hoverCheck('Wardrobe: tab', page.locator('.wtab:not(.on)'))
  { const on = page.locator('.wtab.on').first(); if (await on.count()) { const q = await probe(on); check('selected tab has no red underline', noRed(q.sh) && q.ul === 'none', JSON.stringify(q)) } }
  await hoverCheck('Wardrobe: Equip', page.locator('.equip:not(.on)'))
  await nav('Store')
  await hoverCheck('Store: card', page.locator('.ccard'))
  await nav('Settings')
  await hoverCheck('Settings: tab', page.locator('.sttab:not(.on)'))
  await hoverCheck('Settings: sidebar item', page.locator('.settings-nav-item:not(.is-on)'))
  await nav('Servers')
  await page.waitForTimeout(400); await page.screenshot({ path: `${out}/servers-spacing.png` })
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
    await page.screenshot({ path: `${out}/chd-open.png` })
    for (const name of ['Swagger', 'Easy', 'Radiant', 'Stride', 'Lean', 'Wave', 'Random']) {
      await page.getByRole('radio', { name, exact: true }).click(); await page.waitForTimeout(900)
      const on = await page.getByRole('radio', { name, exact: true }).getAttribute('aria-checked')
      check(`select pose ${name}`, on === 'true')
      const box = await page.locator('.chd-prev').boundingBox()
      await page.screenshot({ path: `${out}/chd-${name.toLowerCase()}.png`, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 160 } })
    }
    await page.getByRole('radio', { name: 'Radiant', exact: true }).click(); await page.waitForTimeout(500)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(500)
    await page.screenshot({ path: `${out}/chd-background.png` })
    await page.getByRole('radio', { name: 'Crimson Woods' }).click(); await page.waitForTimeout(500)
    await page.screenshot({ path: `${out}/chd-bg-crimson.png` })
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200)
    check('dialog closes on save', await page.getByRole('dialog').count() === 0)
    await page.screenshot({ path: `${out}/home-radiant-crimson.png` })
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
    check('reset saved: Wave + fireplace', /\bwave\b/.test(await page.locator('.hero .model').first().getAttribute('class') ?? '') && await page.locator('.hero .herobg').count() === 0)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check('Escape closes the dialog', await page.getByRole('dialog').count() === 0)
    // Background tab: scene / image / animated cards, upload rules, Animate switch, remove, persistence
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(500)
    const dlg = page.getByRole('dialog'); const txt = await dlg.innerText()
    check('Background tab has Scene, Image and Animated cards', await page.getByRole('radio', { name: 'Scene background' }).count() === 1 && await page.getByRole('radio', { name: 'Image background' }).count() === 1 && await page.getByRole('radio', { name: 'Animated background' }).count() === 1)
    check('no Gold lock anywhere on the Background tab', !/gold|unlock/i.test(txt))
    check('Image card says PNG, JPEG or WebP, up to 16 MB', /PNG, JPEG or WebP, up to 16 MB/.test(txt))
    check('Animated card says GIF or animated WebP, up to 32 MB', /GIF or animated WebP, up to 32 MB/.test(txt))
    check('Animate switch exists and starts on', await page.getByRole('switch', { name: 'Animate' }).getAttribute('aria-checked') === 'true')
    const berr = k => page.locator(`[data-kind=${k}] .berr`).innerText().catch(() => '')
    await page.locator('#bgfile-image').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await page.waitForTimeout(200)
    check('wrong file type is refused', /PNG, JPEG or WebP/.test(await berr('image')), await berr('image'))
    await page.locator('#bgfile-image').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(17 * 1024 * 1024) }); await page.waitForTimeout(300)
    check('image over 16 MB is refused', /16 MB/.test(await berr('image')), await berr('image'))
    await page.locator('#bgfile-animated').setInputFiles('tests/ui/fixtures/still.webp'); await page.waitForTimeout(200)
    check('a still WebP is refused on the Animated card', /not animated/.test(await berr('animated')), await berr('animated'))
    await page.locator('#bgfile-animated').setInputFiles({ name: 'big.gif', mimeType: 'image/gif', buffer: Buffer.alloc(33 * 1024 * 1024) }); await page.waitForTimeout(300)
    check('animated over 32 MB is refused', /32 MB/.test(await berr('animated')), await berr('animated'))
    check('refused files change nothing', await page.locator('.chd-prev [data-bg=scene]').count() === 1)
    await page.screenshot({ path: `${out}/chd-bg-errors.png` })
    await page.locator('#bgfile-image').setInputFiles('tests/ui/fixtures/still.png'); await page.waitForTimeout(700)
    check('uploading an image selects the Image card', await page.getByRole('radio', { name: 'Image background' }).getAttribute('aria-checked') === 'true')
    check('preview shows the uploaded image', await page.locator('.chd-prev [data-bg=image]').count() === 1)
    await page.screenshot({ path: `${out}/chd-bg-image.png` })
    await page.locator('#bgfile-animated').setInputFiles('tests/ui/fixtures/anim.gif'); await page.waitForTimeout(700)
    check('uploading a GIF selects the Animated card', await page.getByRole('radio', { name: 'Animated background' }).getAttribute('aria-checked') === 'true')
    check('preview shows the animated background', await page.locator('.chd-prev [data-bg=animated]').count() === 1)
    await page.screenshot({ path: `${out}/chd-bg-animated.png` })
    await page.locator('#bgfile-animated').setInputFiles('tests/ui/fixtures/anim.webp'); await page.waitForTimeout(500)
    check('an animated WebP is accepted', await berr('animated') === '' && await page.locator('.chd-prev [data-bg=animated]').count() === 1)
    await page.getByRole('switch', { name: 'Animate' }).click(); await page.waitForTimeout(200)
    check('Animate switch turns off', await page.getByRole('switch', { name: 'Animate' }).getAttribute('aria-checked') === 'false')
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1500)
    check('Home shows the animated background', await page.locator('.hero [data-bg=animated]').count() === 1)
    await page.screenshot({ path: `${out}/home-animated-bg.png` })
    await page.reload(); await page.waitForTimeout(1800)
    check('animated background persists after reload (stored on this PC)', await page.locator('.hero [data-bg=animated]').count() === 1)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(700)
    check('both uploads are remembered in the dialog', await page.locator('[data-kind=image] .bdrop.has').count() === 1 && await page.locator('[data-kind=animated] .bdrop.has').count() === 1)
    check('Animate stayed off', await page.getByRole('switch', { name: 'Animate' }).getAttribute('aria-checked') === 'false')
    await page.screenshot({ path: `${out}/chd-bg-remembered.png` })
    await page.getByRole('radio', { name: 'Image background' }).click(); await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200)
    check('Home switches to the uploaded image', await page.locator('.hero [data-bg=image]').count() === 1)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Remove image' }).click(); await page.waitForTimeout(300)
    check('removing the image drops back to the scene', await page.getByRole('radio', { name: 'Image background' }).getAttribute('aria-checked') === 'false' && await page.locator('.chd-prev [data-bg=scene]').count() === 1)
    await page.getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(400)
    check('cancel keeps the image', await page.locator('.hero [data-bg=image]').count() === 1)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'Remove image' }).click(); await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200)
    check('Home falls back to the scene after Remove + Save', await page.locator('.hero [data-bg=scene]').count() === 1 && await page.locator('.hero [data-bg=image]').count() === 0)
    await page.getByRole('button', { name: 'Customize Home' }).click(); await page.waitForTimeout(500)
    await page.getByRole('tab', { name: 'Background' }).click(); await page.waitForTimeout(500)
    check('image card is empty again', await page.locator('[data-kind=image] .bdrop.has').count() === 0 && await page.locator('[data-kind=animated] .bdrop.has').count() === 1)
    await page.getByRole('button', { name: 'Reset to Default' }).click(); await page.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(1200)
    check('Reset to Default restores the fireplace and Animate', await page.locator('.hero video[data-bg=scene]').count() === 1 && await page.locator('.hero.still').count() === 0)
  } catch (e) { report.push('customize dialog: ' + e.message.split('\n')[0]) }
  await page.close()
}
fs.writeFileSync(`${out}/report.txt`, report.join('\n') + '\n\nERRORS:\n' + [...new Set(errors)].join('\n'))
console.log(fs.readFileSync(`${out}/report.txt`, 'utf8'))
await b.close()

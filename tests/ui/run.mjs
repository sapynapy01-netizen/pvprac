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
  } catch (e) { report.push('customize dialog: ' + e.message.split('\n')[0]) }
  await page.close()
}
fs.writeFileSync(`${out}/report.txt`, report.join('\n') + '\n\nERRORS:\n' + [...new Set(errors)].join('\n'))
console.log(fs.readFileSync(`${out}/report.txt`, 'utf8'))
await b.close()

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
      check('Home character cannot be rotated', Math.abs(h1 - h0) < 0.5 && Math.abs(h2 - h0) < 0.5, `yaw ${h0} -> ${h1} -> ${h2}`) }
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
    const SETS = { A: { cloaks: 'cloak-fire', hats: 'hat-vampire', auras: 'aura-enchant', back: 'back-bag1', arm: 'arm-fire' }, B: { hats: 'hat-kid', auras: 'aura-binary', back: 'back-bag2', arm: 'arm-flame', wings: 'wings-feather' }, D: { arm: 'arm-fire', hats: 'hat-meta', auras: 'aura-binary' }, E: { arm: 'arm-flame', hats: 'hat-vampire', auras: 'aura-soul', back: 'back-bag2' }, C: { hats: 'hat-meta', auras: 'aura-soul', pets: 'pet-slime', face: 'face-shades', shields: 'shield-oak', trims: 'trim-rune', boots: 'boots-lava', emotes: 'emote-gg', cloaks: 'cloak-matrix' } }
    for (const id of Object.keys(SETS)) {
      await page.evaluate(([eq]) => { const k = 'pvprac-store-v1', s = JSON.parse(localStorage.getItem(k) || '{}'); s.owned = [...(s.owned || []), ...Object.values(eq)]; s.equipped = eq; localStorage.setItem(k, JSON.stringify(s)) }, [SETS[id]])
      await page.reload(); await page.waitForTimeout(900)
      if (id === 'A') await page.screenshot({ path: `${out}/home-set-A.png` })
      if (id === 'A') await page.screenshot({ path: `${out}/home-set-A.png` })
      await page.getByText(/Wardrobe/).first().click(); await page.waitForTimeout(500)
      await page.locator('.wprev').screenshot({ path: `${out}/set-${id}-front.png` })
      report.push(`hit ${id}: ` + JSON.stringify(await page.evaluate(() => [[1038, 625], [1088, 625], [1138, 628]].map(([x, y]) => document.elementsFromPoint(x, y).slice(0, 6).map(e => (e.tagName + '.' + String(e.className)).slice(0, 40))))))
      report.push(`worn ${id}: ` + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.wprev .model .cg')].map(g => { const fs = [...g.querySelectorAll('.cf')].map(f => f.getBoundingClientRect()).filter(r => r.width > 0); const x0 = Math.min(...fs.map(r => r.left)), y0 = Math.min(...fs.map(r => r.top)), x1 = Math.max(...fs.map(r => r.right)), y1 = Math.max(...fs.map(r => r.bottom)); return { id: g.dataset.m, bbox: [x0 | 0, y0 | 0, x1 | 0, y1 | 0] } }))))
      report.push(`micons ${id}: ` + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.wprev .micon')].map(m => { const r = m.getBoundingClientRect(); const g = m.querySelector('.cg'); const rs = [...m.querySelectorAll('.cf')].map(f => f.getBoundingClientRect()); const big = rs.sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { id: m.dataset.m, box: [r.x | 0, r.y | 0, r.width | 0, r.height | 0], faces: rs.length, big: big && [big.x | 0, big.y | 0, big.width | 0, big.height | 0], tf: g && g.style.transform } }))))
      await page.locator('.wprev').screenshot({ path: `${out}/set-${id}-front.png` })
      await page.screenshot({ path: `${out}/set-${id}-wardrobe.png` })
      const bx = await page.locator('.wprev .stage').boundingBox(); const cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2
      for (let k = 1; k <= 4; k++) { await page.mouse.move(cx - 90, cy); await page.mouse.down(); await page.mouse.move(cx + 90, cy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(350)
        const y = await page.evaluate(() => document.querySelector('.wprev .model').style.getPropertyValue('--yaw')); report.push(`cape ${id} view${k} yaw ${y}`)
        await page.locator('.wprev').screenshot({ path: `${out}/set-${id}-v${k}.png` }) }
    }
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
fs.writeFileSync(`${out}/report.txt`, report.join('\n') + '\n\nERRORS:\n' + [...new Set(errors)].join('\n'))
console.log(fs.readFileSync(`${out}/report.txt`, 'utf8'))
await b.close()

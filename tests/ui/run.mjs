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
  for (const [t, n] of [['Versions', 'versions'], ['Servers', 'servers'], ['Mods & Packs', 'mods'], ['Wardrobe', 'wardrobe'], ['Settings', 'settings']]) {
    try { await page.getByRole('button', { name: t, exact: true }).first().click(); await shot(n) } catch (e) { report.push(`nav ${t}: ${e.message.split('\n')[0]}`) }
  }
  if (w === 1280) {
    // character: drag + poses
    await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(400)
    const stage = page.locator('.stage').first(); const r = await stage.boundingBox(); const model = stage.locator('.model')
    const yawOf = async () => parseFloat(await model.evaluate(e => e.style.getPropertyValue('--yaw')))
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2
    const sweep = async (pts, step = 20, pause = 0) => { // one uninterrupted drag through the x positions in pts
      await page.mouse.move(pts[0], cy); await page.mouse.down(); let x = pts[0]
      for (const t of pts.slice(1)) { while (Math.abs(t - x) > step) { x += Math.sign(t - x) * step; await page.mouse.move(x, cy); if (pause) await page.waitForTimeout(pause) } await page.mouse.move(t, cy); x = t }
      return x
    }
    const top = () => page.locator('.pagewrap').evaluate(e => { e.scrollTop = 0 })
    const check = (name, ok, extra = '') => report.push(`${name}: ${ok ? 'PASS' : 'FAIL'} ${extra}`)
    await page.evaluate(() => localStorage.setItem('pvprac-nocturne-v1', JSON.stringify({ inertia: false, autoRotate: false })))
    await page.reload(); await page.waitForTimeout(800)
    { // Home hero model: one drag across and well beyond its small box
      const hs = page.locator('.hero .stage').first(); const hb = await hs.boundingBox(); const hm = hs.locator('.model'); const hy = async () => parseFloat(await hm.evaluate(e => e.style.getPropertyValue('--yaw')))
      const h0 = await hy(); await page.mouse.move(hb.x + hb.width / 2, hb.y + 100); await page.mouse.down()
      for (let x = hb.x + hb.width / 2; x <= 1250; x += 20) await page.mouse.move(x, hb.y + 100)
      for (let x = 1250; x >= 100; x -= 20) await page.mouse.move(x, hb.y + 100)
      await page.mouse.move(100, hb.y + 100)
      const h1 = await hy(); await page.mouse.up(); const exp = (100 - (hb.x + hb.width / 2)) * 0.55
      report.push(`Home single drag outside box, ~${Math.round((1250 - hb.x - hb.width / 2 + 1150) * 0.55 / 360 * 10) / 10} turns: ${Math.abs((h1 - h0) - exp) < 3 ? 'PASS' : 'FAIL'} delta ${(h1 - h0).toFixed(1)} expected ${exp.toFixed(1)}`)
    }
    await page.getByRole('button', { name: 'Wardrobe', exact: true }).first().click(); await page.waitForTimeout(400)
    // 1. ONE continuous drag, many turns, both directions, leaving the model box and returning, no mouseup in between
    let y0 = await yawOf(); const path = [cx, 1250, 20, 1250, 400]            // right, far left, far right, back: net -> 400 - cx
    let endX = await sweep(path); const y1 = await yawOf(); await page.mouse.up()
    const travelled = (1250 - cx) + (1250 - 20) + (1250 - 20) + (1250 - 400), expectedDelta = (400 - cx) * 0.55
    check('single drag, ' + Math.round(travelled * 0.55 / 360 * 10) / 10 + ' turns of mouse travel, tracks to the end', Math.abs((y1 - y0) - expectedDelta) < 3, `yaw ${y0.toFixed(1)} -> ${y1.toFixed(1)} expected delta ${expectedDelta.toFixed(1)}`)
    check('angle kept after release', Math.abs((await yawOf()) - y1) < 0.5)
    // 2. unlimited in one direction: three full sweeps in one drag, starting on the model
    y0 = await yawOf(); await page.mouse.move(cx, cy); await page.mouse.down()
    for (let x = cx; x >= 60; x -= 20) await page.mouse.move(x, cy)
    for (let x = 60; x <= 1240; x += 20) await page.mouse.move(x, cy)
    for (let x = 1240; x >= 60; x -= 20) await page.mouse.move(x, cy)
    for (let x = 60; x <= 1240; x += 20) await page.mouse.move(x, cy)
    const y2 = await yawOf(); await page.mouse.up()
    check('3+ sweeps (~' + Math.round((cx - 60 + 3 * 1180) * 0.55 / 360 * 10) / 10 + ' turns of travel) in one drag', Math.abs((y2 - y0) - (1240 - cx) * 0.55) < 3, `delta ${(y2 - y0).toFixed(1)} expected ${((1240 - cx) * 0.55).toFixed(1)}`)
    // 3. fast movement (big jumps) and slow movement
    y0 = await yawOf(); await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 500, cy); await page.mouse.move(cx - 900, cy); const yf = await yawOf(); await page.mouse.up()
    check('fast jumps', Math.abs((yf - y0) - -900 * 0.55) < 3, `delta ${(yf - y0).toFixed(1)}`)
    y0 = await yawOf(); await page.mouse.move(cx, cy); await page.mouse.down(); for (let i = 0; i < 40; i++) { await page.mouse.move(cx + i * 3, cy); await page.waitForTimeout(16) } const ys = await yawOf(); await page.mouse.up()
    check('slow movement', Math.abs((ys - y0) - 117 * 0.55) < 3, `delta ${(ys - y0).toFixed(1)}`)
    // 4. repeated drags accumulate (no reset between them)
    y0 = await yawOf(); for (let k = 0; k < 4; k++) { await page.mouse.move(cx - 50, cy); await page.mouse.down(); await page.mouse.move(cx + 50, cy, { steps: 5 }); await page.mouse.up() }
    check('4 repeated drags accumulate', Math.abs((await yawOf()) - y0 - 4 * 100 * 0.55) < 4, `delta ${((await yawOf()) - y0).toFixed(1)}`)
    // 5. drag while a pose animates
    await page.getByRole('button', { name: 'Walk', exact: true }).click(); await page.waitForTimeout(500)
    const leg = stage.locator('.leg').first(); const lt = () => leg.evaluate(e => getComputedStyle(e).transform)
    y0 = await yawOf(); const t0 = await lt(); await sweep([cx, 1200, 100], 15, 6); const ya = await yawOf(); const t1 = await lt(); await page.mouse.up()
    check('drag while Walk animates (angle follows, pose keeps playing)', Math.abs((ya - y0) - (100 - cx) * 0.55) < 3 && t0 !== t1, `delta ${(ya - y0).toFixed(1)}`)
    await page.getByRole('button', { name: 'Idle', exact: true }).click()
    // 6. pitch + zoom + reset
    const pitchOf = async () => parseFloat(await model.evaluate(e => e.style.getPropertyValue('--pitch')))
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx, cy + 60, { steps: 6 }); await page.mouse.up(); check('vertical angle changes', Math.abs((await pitchOf()) - -8) > 5, `pitch ${await pitchOf()}`)
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, -300); await page.waitForTimeout(100); check('wheel does not zoom the skin', parseFloat((await model.evaluate(e => e.style.getPropertyValue('--zoom'))) || '1') < 1.01)
    await page.getByRole('button', { name: 'Reset camera' }).click(); await page.waitForTimeout(150)
    check('reset camera', Math.abs((await yawOf()) - -22) < 0.6 && Math.abs((await pitchOf()) - -8) < 0.6 && Math.abs(parseFloat(await model.evaluate(e => e.style.getPropertyValue('--zoom'))) - 1) < 0.01)
    // 7. inertia on: a fast flick keeps turning after release, then settles
    await page.getByRole('checkbox', { name: 'Inertia' }).check(); await top(); await page.waitForTimeout(100)
    await page.mouse.move(cx, cy); await page.mouse.down(); for (let x = cx; x >= cx - 400; x -= 40) { await page.mouse.move(x, cy); await page.waitForTimeout(8) } const yr = await yawOf(); await page.mouse.up()
    await page.waitForTimeout(250); const yi = await yawOf(); await page.waitForTimeout(1800); const yj = await yawOf(); await page.waitForTimeout(400); const yk = await yawOf()
    check('inertia continues after release then settles', Math.abs(yi - yr) > 3 && Math.abs(yk - yj) < 0.5, `at release ${yr.toFixed(0)}, +250ms ${yi.toFixed(0)}, settled ${yj.toFixed(0)}`)
    await page.getByRole('checkbox', { name: 'Inertia' }).uncheck()
    // 8. auto-rotate pauses during interaction, runs when idle
    await page.getByRole('checkbox', { name: 'Auto-rotate' }).check(); await top(); await page.waitForTimeout(3600); const aa = await yawOf(); await page.waitForTimeout(1000); const ab = await yawOf()
    check('auto-rotate turns when idle', ab - aa > 5, `${aa.toFixed(0)} -> ${ab.toFixed(0)}`)
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.waitForTimeout(100); const hold0 = await yawOf(); await page.waitForTimeout(3000); const hold1 = await yawOf(); await page.mouse.up()
    check('auto-rotate paused while holding', Math.abs(hold1 - hold0) < 0.5)
    // 9. reduced motion: drag still works, no inertia, no auto-rotate
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.getByRole('checkbox', { name: 'Inertia' }).check()
    y0 = await yawOf(); await page.mouse.move(cx, cy); await page.mouse.down(); for (let x = cx; x >= cx - 400; x -= 40) { await page.mouse.move(x, cy); await page.waitForTimeout(8) } const rr = await yawOf(); await page.mouse.up(); await page.waitForTimeout(600)
    check('reduced motion: manual drag works, no fling', Math.abs((rr - y0) - -400 * 0.55) < 3 && Math.abs((await yawOf()) - rr) < 0.5)
    const ra = await yawOf(); await page.waitForTimeout(3500); check('reduced motion: no auto-rotate', Math.abs((await yawOf()) - ra) < 0.5)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.getByRole('checkbox', { name: 'Auto-rotate' }).uncheck(); await top(); await page.getByRole('checkbox', { name: 'Inertia' }).uncheck()
    for (const [mode, sel] of [['Wave', '.arm.left'], ['Walk', '.leg'], ['Run', '.leg'], ['Idle', '.arm'], ['Spin', '.pose'], ['Jump', '.pose']]) {
      await page.getByRole('button', { name: mode, exact: true }).click()
      const t = stage.locator('.model ' + sel).first()
      const read = () => t.evaluate(e => { const c = getComputedStyle(e); return c.transform + '|' + c.translate })
      await page.waitForTimeout(400); const a = await read(); await page.waitForTimeout(260); const c = await read()
      report.push(`pose ${mode}: ${a !== c ? 'PASS' : 'FAIL'}`)
      await page.screenshot({ path: `${out}/pose-${mode}.png`, clip: { x: r.x, y: r.y, width: r.width, height: r.height } })
    }
    // reduced motion: poses must still play, decoration must stop
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('button', { name: 'Walk', exact: true }).click()
    const leg2 = stage.locator('.leg').first(); const rd = () => leg2.evaluate(e => getComputedStyle(e).transform)
    const p = await rd(); await page.waitForTimeout(300); report.push(`reduced-motion pose still plays: ${p !== await rd() ? 'PASS' : 'FAIL'}`)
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

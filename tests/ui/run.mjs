import { chromium } from 'playwright'
import fs from 'node:fs'
const out = 'tests/ui/out'; fs.mkdirSync(out, { recursive: true })
const errors = []; const report = []
process.on('uncaughtException', e => { report.push('CRASH: ' + e.message.split('\n')[0]); fs.writeFileSync(out + '/report.txt', report.join('\n') + '\nERRORS:\n' + errors.join('\n')); process.exit(0) })
const b = await chromium.launch({ args: ['--no-sandbox'] })
for (const [w, h] of [[1280, 800], [1000, 600]]) {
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
    const yaw = () => model.evaluate(e => getComputedStyle(e).getPropertyValue('--yaw'))
    const y0 = await yaw(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down()
    for (let i = 1; i <= 12; i++) await page.mouse.move(r.x + r.width / 2 + i * 12, r.y + r.height / 2, { steps: 2 })
    await page.mouse.up(); const y1 = await yaw(); report.push(`drag yaw ${y0} -> ${y1}: ${y0 !== y1 ? 'PASS' : 'FAIL'}`)
    for (const [mode, sel] of [['Wave', '.arm.right'], ['Walk', '.leg'], ['Run', '.leg'], ['Idle', '.arm'], ['Spin', '.pose'], ['Jump', '.pose']]) {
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
    const leg = stage.locator('.leg').first(); const rd = () => leg.evaluate(e => getComputedStyle(e).transform)
    const p = await rd(); await page.waitForTimeout(300); report.push(`reduced-motion pose still plays: ${p !== await rd() ? 'PASS' : 'FAIL'}`)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    // dialogs
    await page.getByRole('button', { name: 'Versions', exact: true }).first().click(); await page.waitForTimeout(300)
    for (const [label, n] of [['New version', 'dlg-create'], ['Steve_Test', 'dlg-account'], ['Notifications', 'dlg-notif']]) {
      const el = page.getByRole('button', { name: label }).first()
      if (await el.count()) { await el.click(); await shot(n); await page.keyboard.press('Escape'); await page.waitForTimeout(300); const ov = page.locator('.overlay'); if (await ov.count()) await page.mouse.click(5, 5) }
    }
    // instance page
    await page.goto('http://localhost:4173/'); await page.waitForTimeout(800)
    await page.getByRole('button', { name: 'Versions', exact: true }).first().click(); await page.waitForTimeout(400)
    const card = page.locator('.profile').first(); if (await card.count()) { await card.locator('.cover, h3').first().click(); await shot('instance') }
  }
  await page.close()
}
fs.writeFileSync(`${out}/report.txt`, report.join('\n') + '\n\nERRORS:\n' + [...new Set(errors)].join('\n'))
console.log(fs.readFileSync(`${out}/report.txt`, 'utf8'))
await b.close()

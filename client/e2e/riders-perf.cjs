// Frame time and draw calls on the route harness with N riders: node e2e/riders-perf.cjs [8 20 30] [extra query].
// Needs the dev server (pnpm dev); SHOT_URL overrides http://localhost:5173. Software GL: compare runs, not devices.
const { chromium } = require('playwright')

const base = process.env.SHOT_URL ?? 'http://localhost:5173'
const args = process.argv.slice(2)
const counts = args.filter((a) => /^\d+$/.test(a)).map(Number)
const extra = args.find((a) => !/^\d+$/.test(a)) ?? ''
;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  for (const n of counts.length ? counts : [8, 20, 30]) {
    await page.goto(`${base}/route-dev.html?hud=0&gfx=medium&speed=6&riders=${n - 1}&${extra}`)
    await page.waitForTimeout(10000)
    await page.evaluate(() => window.world.perf.reset())
    const calls = []
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(500)
      calls.push(await page.evaluate(() => window.readPerf().calls))
    }
    const s = await page.evaluate(() => window.readPerf())
    // The CPU side of the riders alone: placing and posing them, without drawing.
    const updMs = await page.evaluate(() => {
      const w = window.world
      const t = performance.now()
      for (let i = 0; i < 200; i++) w.riders.update(w.state.riders, w.state.me, 1 / 60)
      return (performance.now() - t) / 200
    })
    const avg = calls.reduce((a, b) => a + b, 0) / calls.length
    console.log(
      `${n} riders: ${avg.toFixed(0)} calls (${Math.min(...calls)}-${Math.max(...calls)}), ` +
        `${(1000 / s.fps).toFixed(1)} ms/frame, riders.update ${updMs.toFixed(2)} ms, ${s.frames} frames, ${s.triangles} tris, ${s.level}`,
    )
  }
  await browser.close()
})()

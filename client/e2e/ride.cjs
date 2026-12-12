// End-to-end smoke test in headless Chromium: a solo workout, a two-rider Zombie Bus ride then a Watch Party, and
// the four road races from the home screen's Race card, with bots. E2E_ONLY=watch runs only a Watch Party.
// Run with scripts/e2e.sh, which starts a sped-up server on E2E_URL.
const { chromium } = require('playwright')

const URL = process.env.E2E_URL ?? 'http://localhost:8199'
const errors = []

async function rider(browser, name) {
  // E2E_VIEWPORT=1180x820 rides at iPad size.
  const [width, height] = (process.env.E2E_VIEWPORT ?? '1280x720').split('x').map(Number)
  const ctx = await browser.newContext({ viewport: { width, height } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.goto(`${URL}/?fast=60`)
  await page.fill('input[placeholder="Username"]', name)
  await page.fill('input[placeholder="Password"]', name.toLowerCase())
  await page.keyboard.press('Enter')
  // A fresh database: every rider's first login sets their own password.
  const setPw = page.locator('input[placeholder^="New password ("]')
  if (
    await setPw.waitFor({ timeout: 3000 }).then(
      () => true,
      () => false,
    )
  ) {
    await setPw.fill(`${name}-e2e-pass`)
    await page.fill('input[placeholder="New password again"]', `${name}-e2e-pass`)
    await page.keyboard.press('Enter')
  }
  await page.waitForSelector('.home-games').catch(async (e) => {
    console.error(
      `${name} login failed; page says:\n${(await page.innerText('body')).slice(0, 400)}`,
    )
    throw e
  })
  await page.waitForTimeout(600)
  if (await page.locator('text=Welcome to Cranky').count()) await page.keyboard.press('Escape')
  return page
}

async function useSim(page) {
  await page.click('text=Use simulator', { timeout: 5000 })
}

async function solo(page) {
  await page.click('text=Solo workout')
  await page.click('.chip-sel[data-g="sprint"]')
  await page.click('.plan-card:has-text("Sprints 8×10"), .plan-card:has-text("Sprints 8x10")')
  await page.click('.startbar button:text-is("Start")')
  await useSim(page)
  await page.waitForSelector('text=Ride done', { timeout: 120000 })
  const text = await page.innerText('body')
  if (!/Sprints/i.test(text)) throw new Error('solo results missing sprint section')
  await page.click('button:has-text("Done")')
  await page.waitForSelector('.home-games')
}

async function crew(host, guest) {
  await host.click('.home-game:has-text("Zombie Bus")')
  await host.waitForSelector('.code-letters')
  const code = (await host.innerText('.code-letters')).replace(/\s/g, '')
  await guest.fill('input[placeholder="ABCD"]', code)
  await guest.keyboard.press('Enter')
  await useSim(guest)
  await host.waitForSelector('text=Luke')
  await host.click('.seg.diff >> text=Hard')
  await host.click('.plan-card:has-text("Bus Quick 30")')
  await host.waitForTimeout(500)
  await host.click('text=Start the bus')
  if (process.env.E2E_SHOTS) {
    await host.waitForTimeout(40000)
    await host.screenshot({ path: `${process.env.E2E_SHOTS}/Zombie-Bus.png`, timeout: 120000 })
  }
  for (const p of [host, guest]) await p.waitForSelector('.res-hero', { timeout: 240000 })
  const text = await host.innerText('body')
  for (const want of ['Bus score', 'Awards', 'Crew', 'Luke'])
    if (!new RegExp(want, 'i').test(text)) throw new Error(`crew results missing "${want}"`)
}

// A watch party: the first video pasted in the lobby, the driver's pause holding the workout, a guest's queued video.
// `again`: the crew is back in the lobby after a bus ride, and the driver switches the game there.
async function watchParty(host, guest, again = false) {
  if (again) {
    for (const p of [host, guest]) await p.click('text=Ride again with this crew')
    await host.click('.game-card:has-text("Watch Party")')
  } else {
    await host.click('.home-game:has-text("Watch Party")')
    await useSim(host).catch(() => {})
  }
  await host.waitForSelector('h1:has-text("Watch Party lobby")')
  const code = (await host.innerText('.code-letters')).replace(/\s/g, '')
  await host.fill('.first-video input', 'https://youtu.be/dQw4w9WgXcQ')
  if (!again) {
    await guest.fill('input[placeholder="ABCD"]', code)
    await guest.keyboard.press('Enter')
    await useSim(guest)
  }
  await host.waitForSelector('text=Luke')
  // A watch party never offers a bus run: it opens on a steady workout, and the driver picks a shorter one.
  if (await host.locator('.plan-card:has-text("Bus Quick 30")').count())
    throw new Error('a watch party offers bus runs')
  await host.click('.chip-sel[data-g="recovery"]')
  await host.click('.plan-card:has-text("Recovery Spin")')
  await host.waitForTimeout(500)
  await host.click('text=Start the show')
  await guest.waitForFunction(
    () => /dQw4w9WgXcQ|Never|Rick/i.test(document.querySelector('.wp-now')?.textContent ?? ''),
    null,
    { timeout: 60000 },
  )
  await guest
    .waitForSelector('text=SHOW STARTS IN', { state: 'detached', timeout: 60000 })
    .catch(() => {})
  await host.waitForTimeout(3000)
  // The remote and the paste box fold into one button each.
  await host.click('.wp-toggle')
  await host.click('.wp-remote button:nth-child(2)')
  await guest.waitForSelector('text=Paused by the driver', { timeout: 10000 })
  if (process.env.E2E_SHOTS)
    for (const [p, n] of [
      [guest, 'guest'],
      [host, 'driver'],
    ])
      await p.screenshot({ path: `${process.env.E2E_SHOTS}/Watch-Party-${n}.png`, timeout: 120000 })
  await host.click('.wp-remote button:nth-child(2)')
  await guest.waitForSelector('text=Back on', { timeout: 10000 })
  await guest.click('.wp-toggle')
  await guest.fill('.wp-in', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ')
  await guest.click('.wp-add button')
  await host.waitForSelector('.wp-q', { timeout: 10000 })
  for (const p of [host, guest]) await p.waitForSelector('.res-hero', { timeout: 240000 })
  const text = await host.innerText('body')
  for (const want of ['Watch Party', 'Programme Director'])
    if (!new RegExp(want, 'i').test(text)) throw new Error(`watch party results missing "${want}"`)
}

// A road race from the home screen's Race card (Nundah, Race picked, bots on the line): the game, the podium, the
// results. A `guest` joins by code, reloads and rejoins from the home screen's Rejoin card, then races too.
async function race(page, game, laps, want, guest) {
  await page.click('.home-mode:has(b:text-is("Race"))')
  await useSim(page).catch(() => {})
  await page.waitForSelector('.road-lobby h1:has-text("Race")')
  if (!(await page.locator('.road-opts select').inputValue()).includes('nundah'))
    throw new Error('the Race card did not open on Nundah')
  if (guest) {
    const code = (await page.innerText('.code-letters')).replace(/\s/g, '')
    await guest.goto(`${URL}/?fast=60`)
    await guest.waitForSelector('.home-games')
    await guest.fill('input[placeholder="ABCD"]', code)
    await guest.keyboard.press('Enter')
    await useSim(guest).catch(() => {})
    await guest.waitForSelector('.road-lobby')
    await guest.reload()
    await guest.click('.resume button:text-is("Rejoin")', { timeout: 15000 })
    await useSim(guest).catch(() => {})
    await guest.waitForSelector('.road-lobby')
    await page.waitForSelector(`.road-rider:has-text("Luke")`)
  }
  await page.click(`.road-opts .seg >> text=${game}`)
  await page.waitForTimeout(500)
  const lapText = laps === 1 ? '1 lap' : `${laps} laps`
  for (
    let i = 0;
    i < 20 && !(await page.locator(`.road-opts b:text-is("${lapText}")`).count());
    i++
  )
    (await page.click('[aria-label="One lap fewer"]'), await page.waitForTimeout(500))
  await page.click('text=Start the race')
  for (const p of guest ? [page, guest] : [page]) {
    await p.waitForSelector('text=Back to the lobby', { timeout: 240000 })
    const text = await p.innerText('body')
    for (const w of want)
      if (!new RegExp(w, 'i').test(text)) throw new Error(`${game} results missing "${w}"`)
    await p.click('text=Back to the lobby')
  }
  if (guest) {
    await guest.click('text=Leave the ride')
    await guest.waitForSelector('.home-games')
  }
  await page.waitForSelector('text=Race again')
  await page.click('text=Leave the ride')
  await page.waitForSelector('.home-games')
}

;(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    if (process.env.E2E_ONLY === 'watch') {
      await watchParty(await rider(browser, 'Alex'), await rider(browser, 'Luke'))
      console.log('watch party: ok')
      if (errors.length) throw new Error(`page errors:\n${errors.join('\n')}`)
      return
    }
    const alex = await rider(browser, 'Alex')
    await solo(alex)
    console.log('solo workout: ok')
    const luke = await rider(browser, 'Luke')
    await crew(alex, luke)
    console.log('crew ride: ok')
    await watchParty(alex, luke, true)
    console.log('watch party: ok')
    const racer = await rider(browser, 'Kat')
    await race(racer, 'Race', 1, ['Nundah', 'race'], luke)
    await race(racer, 'Points race', 2, ['points race', 'won on points'])
    await race(racer, 'Crit', 2, ['crit', 'won the prime'])
    await race(racer, 'Handicap', 1, ['handicap race'])
    console.log('road races: ok')
    if (errors.length) throw new Error(`page errors:\n${errors.join('\n')}`)
    console.log('e2e passed')
  } catch (e) {
    console.error(String(e))
    process.exitCode = 1
  } finally {
    await browser.close()
  }
})()

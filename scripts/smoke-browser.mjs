import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js', 'preview',
  '--host', '127.0.0.1', '--port', '4173', '--strictPort',
], { stdio: 'ignore' })
let browser

const fail = (message) => { throw new Error(message) }
const waitForServer = async () => {
  for (let i = 0; i < 80; i++) {
    try {
      const response = await fetch('http://127.0.0.1:4173/')
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  fail('Vite preview server did not start')
}

try {
  await waitForServer()
  browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => {
    const state = window.__atlas?.getState()
    return state?.ready || state?.status === 'error'
  }, null, { timeout: 240000 })

  let state = await page.evaluate(() => {
    const s = window.__atlas.getState()
    return { body: s.body, ready: s.ready, error: s.error, status: s.status }
  })
  if (state.body !== 'male' || !state.ready || state.error) fail('male GLB atlas did not become ready: ' + JSON.stringify(state))

  await page.waitForFunction(() => typeof window.__drawCalls === 'function' && window.__drawCalls() > 0)
  const draws = await page.evaluate(() => window.__drawCalls())
  if (draws < 1) fail('WebGL scene did not render any draw calls')

  const search = page.getByRole('textbox', { name: 'جست‌وجوی ساختارهای بدن' })
  await search.fill('spine')
  const result = page.getByRole('option').first()
  await result.waitFor({ state: 'visible', timeout: 15000 })
  await result.click()
  await page.waitForFunction(() => {
    const selection = window.__atlas.getState().selection
    return selection && selection.partIds.length > 0
  })
  const spine = await page.evaluate(() => {
    const s = window.__atlas.getState().selection
    return { name: s.name, parts: s.partIds.length }
  })
  if (!spine.parts) fail('vertebral-column search returned no selectable parts')

  // Verify that Anatria's distinctive structures are searchable and selectable
  // through the same atlas index used by the production UI.
  for (const term of ['Articular capsule of knee joint', 'Calcaneal tendon', 'Cornea', 'brain']) {
    await search.fill(term)
    const option = page.getByRole('option').first()
    await option.waitFor({ state: 'visible', timeout: 15000 })
    await option.click()
    await page.waitForFunction(() => {
      const selection = window.__atlas.getState().selection
      return selection && selection.partIds.length > 0
    })
    const selected = await page.evaluate(() => {
      const s = window.__atlas.getState().selection
      return { name: s.name, parts: s.partIds.length }
    })
    if (!selected.parts) fail('Anatria structure search returned no selectable parts for: ' + term)
  }

  await page.getByRole('radio', { name: 'زن' }).click()
  await page.waitForFunction(() => {
    const s = window.__atlas.getState()
    return (s.body === 'female' && s.ready) || (s.body === 'female' && s.status === 'error')
  }, { timeout: 240000 })
  state = await page.evaluate(() => {
    const s = window.__atlas.getState()
    return { body: s.body, ready: s.ready, error: s.error, status: s.status }
  })
  if (state.body !== 'female' || !state.ready || state.error) fail('female reference atlas did not remain loadable: ' + JSON.stringify(state))

  await page.getByRole('radio', { name: 'مرد' }).click()
  await page.waitForFunction(() => {
    const s = window.__atlas.getState()
    return (s.body === 'male' && s.ready) || (s.body === 'male' && s.status === 'error')
  }, { timeout: 240000 })
  state = await page.evaluate(() => {
    const s = window.__atlas.getState()
    return { body: s.body, ready: s.ready, error: s.error, status: s.status }
  })
  if (state.body !== 'male' || !state.ready || state.error) fail('male atlas failed after switching back: ' + JSON.stringify(state))
  if (pageErrors.length) fail('browser runtime errors: ' + pageErrors.join(' | '))

  console.log('Browser smoke test OK: Anatria male scene rendered (' + draws + ' draw calls), spine search selected ' + spine.parts + ' parts, female atlas loaded, and switching back to male succeeded.')
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}

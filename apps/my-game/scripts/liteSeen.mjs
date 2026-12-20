// A hero of the mission outlined with a glow (`client.outline(id, { style: 'glow' })`) on both of the client's
// renderers, side by side (Babylon left), each page proven by the modules it fetched: some of `@babylonjs/core` on
// Babylon, none on lite. The mission opened as `lite.mjs` opens it, the view put over the player's first hero.
//   node scripts/liteSeen.mjs [--mission b1-saltground] [--port 3100] [--out ../../temp/lite/gaps]
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { BROWSER, H, openMission, W } from './liteOpen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', '3100')
const MISSION = arg('mission', 'b1-saltground')
const OUT = resolve(here, arg('out', '../../../temp/lite/gaps'))
mkdirSync(OUT, { recursive: true })

async function take(browser, lite) {
	const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
	const page = await context.newPage()
	const errors = []
	const modules = new Set()
	page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
	page.on('console', (message) => {
		if (message.type() === 'error' && !/404 \(Not Found\)|AudioContext/.test(message.text())) errors.push(message.text().slice(0, 300))
	})
	page.on('request', (request) => modules.add(request.url()))
	let picture
	let said
	try {
		await openMission(page, lite, MISSION, PORT)
		await page.waitForTimeout(3000)
		said = await page.evaluate(async () => {
			const game = window.game
			const me = game.session.playerId
			const all = [...game.state.entities.values()]
			const hero = all.find((each) => each.owner === me && each.isUnit && each.def.hero) ?? all.find((each) => each.owner === me && each.isUnit)
			game.camera.setPose({ x: hero.pos.x, z: hero.pos.z, distance: 16, yaw: 0, pitch: 0.8 })
			await new Promise((done) => setTimeout(done, 1500))
			game.outline(hero.id, { style: 'glow', color: [0.3, 1, 0.5], width: 3 })
			game.session.world.clock.setHour(12)
			return { hero: hero.def.id, id: hero.id }
		})
		await page.waitForTimeout(2500)
		picture = await page.screenshot({ type: 'png', scale: 'device' })
	} catch (error) {
		errors.push(`the run: ${String(error.message ?? error).split('\n')[0]}`)
	}
	const core = [...modules].filter((url) => url.includes('@babylonjs_core') || url.includes('@babylonjs/core')).length
	await context.close()
	return { picture, said, core, errors }
}

const browser = await chromium.launch(BROWSER)
const babylon = await take(browser, false)
const lite = await take(browser, true)
await browser.close()
const proven = babylon.core > 0 && lite.core === 0
console.log(`${MISSION}: babylon ${babylon.core} modules of @babylonjs/core, lite ${lite.core}${proven ? '' : ' NOT PROVEN'}; ${JSON.stringify(babylon.said)} ${JSON.stringify(lite.said)}`)
for (const [name, path] of [['babylon', babylon], ['lite', lite]]) if (path.errors.length) console.log(`  ${name} errors:\n    ${[...new Set(path.errors)].slice(0, 6).join('\n    ')}`)
if (babylon.picture && lite.picture) {
	const [w, h] = [W * 2, H * 2]
	const joined = await sharp({ create: { width: w * 2 + 32, height: h, channels: 3, background: '#000' } })
		.composite([babylon.picture, lite.picture].map((input, k) => ({ input, left: k * (w + 32), top: 0 })))
		.png()
		.toBuffer()
	await sharp(joined).resize({ width: 2400 }).jpeg({ quality: 80 }).toFile(`${OUT}/seen-looks.jpg`)
	console.log(`  ${OUT}/seen-looks.jpg`)
}
process.exitCode = proven && !babylon.errors.length && !lite.errors.length ? 0 : 1

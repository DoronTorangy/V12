// The sun's shadows' depth bias (the renderer's `cascadeBias`) on the Moot, on both of the client's renderers side by
// side (Babylon left) at the same frozen moment and hour (16:00, long shadows): acne (stripes, stipple on what lights
// itself) and peter-panning (a shadow come away from its caster's foot) over the ground, the scenery, the units and the
// foliage, near (12 cells) and far (60) over the player's first hero. Each page proven by the modules it fetched.
//   node scripts/liteShadows.mjs [--mission b2-moot] [--port 3100] [--out ../../temp/lite/gaps]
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
const MISSION = arg('mission', 'b2-moot')
const OUT = resolve(here, arg('out', '../../../temp/lite/gaps'))
mkdirSync(OUT, { recursive: true })
const ZOOMS = [
	['near', 12, 0.7],
	['far', 60, 0.85]
]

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
	const pictures = {}
	let said
	try {
		await openMission(page, lite, MISSION, PORT)
		await page.waitForTimeout(3000)
		said = await page.evaluate(() => {
			const game = window.game
			const me = game.session.playerId
			const all = [...game.state.entities.values()]
			const hero = all.find((each) => each.owner === me && each.isUnit && each.def.hero) ?? all.find((each) => each.owner === me && each.isUnit)
			window.__at = { x: hero.pos.x, z: hero.pos.z }
			return hero.def.id
		})
		for (const [zoom, distance, pitch] of ZOOMS) {
			await page.evaluate(
				({ distance, pitch }) => {
					const game = window.game
					game.session.world.clock.setHour(16)
					game.camera.setPose({ ...window.__at, distance, yaw: 0.5, pitch })
				},
				{ distance, pitch }
			)
			await page.waitForTimeout(3500)
			await page.evaluate(() => {
				window.game.session.world.clock.setHour(16)
				window.__thaw = window.game.freeze?.()
			})
			await page.waitForTimeout(300)
			pictures[zoom] = await page.screenshot({ type: 'png', scale: 'device' })
			await page.evaluate(() => window.__thaw?.())
		}
	} catch (error) {
		errors.push(`the run: ${String(error.message ?? error).split('\n')[0]}`)
	}
	const core = [...modules].filter((url) => url.includes('@babylonjs_core') || url.includes('@babylonjs/core')).length
	await context.close()
	return { pictures, said, core, errors }
}

const browser = await chromium.launch(BROWSER)
const babylon = await take(browser, false)
const lite = await take(browser, true)
await browser.close()
const proven = babylon.core > 0 && lite.core === 0
console.log(`${MISSION}: babylon ${babylon.core} modules of @babylonjs/core, lite ${lite.core}${proven ? '' : ' NOT PROVEN'}; over ${babylon.said} / ${lite.said}`)
for (const [name, path] of [['babylon', babylon], ['lite', lite]]) if (path.errors.length) console.log(`  ${name} errors:\n    ${[...new Set(path.errors)].slice(0, 6).join('\n    ')}`)
for (const [zoom] of ZOOMS) {
	if (!babylon.pictures[zoom] || !lite.pictures[zoom]) continue
	const [w, h] = [W * 2, H * 2]
	const joined = await sharp({ create: { width: w * 2 + 32, height: h, channels: 3, background: '#000' } })
		.composite([babylon.pictures[zoom], lite.pictures[zoom]].map((input, k) => ({ input, left: k * (w + 32), top: 0 })))
		.png()
		.toBuffer()
	const file = `${OUT}/shadow-bias-moot-${zoom}.jpg`
	await sharp(joined).resize({ width: 2400 }).jpeg({ quality: 82 }).toFile(file)
	console.log(`  ${file}`)
}
process.exitCode = proven && !babylon.errors.length && !lite.errors.length ? 0 : 1

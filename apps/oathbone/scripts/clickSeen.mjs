/**
 * How long a right click takes to be seen in the real page, by mouse: where one's hero is drawn is read every frame, with and without prediction.
 *
 *   node scripts/clickSeen.mjs ['<address>'] [clicks] [picture.png]
 */
import { chromium } from 'playwright'

const [address = 'http://localhost:3500/centuries.html?hero=skyquiver&vow=rc.mend&delay=80', clicks = '24', picture] = process.argv.slice(2)
const browser = await chromium.launch({
	channel: process.env.CHANNEL ?? 'chrome',
	headless: true,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio']
})
try {
	const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
	page.on('pageerror', (error) => console.log('page error:', error.message))
	await page.routeWebSocket(/./, () => {})
	await page.goto(address)
	await page.waitForFunction(() => window.game?.state?.tick > 0, undefined, { timeout: 90_000 })
	await page.waitForTimeout(8000)
	await page.evaluate(() => {
		const { game } = window
		const hero = [...game.state.entities.values()].find((entity) => entity.def.hero && entity.owner === game.session.playerId)
		const log = (window.seen = { hero: hero.id, frames: [], clicks: [] })
		addEventListener('pointerdown', () => log.clicks.push(performance.now()), true)
		const frame = (stamp) => {
			const entity = game.state.entities.get(hero.id)
			if (entity) log.frames.push([performance.now(), ...Object.values(entity.at(game.session.alpha)), stamp])
			requestAnimationFrame(frame)
		}
		requestAnimationFrame(frame)
		game.controller.select([hero.id])
	})
	for (const predicted of [true, false]) {
		await page.evaluate((on) => {
			const { session } = window.game
			if (on) delete session.predicted
			else Object.defineProperty(session, 'predicted', { get: () => undefined, configurable: true })
			window.seen.frames.length = window.seen.clicks.length = 0
		}, predicted)
		await page.waitForTimeout(500)
		for (let i = 0; i < Number(clicks); i++) {
			// a click from standing: to one side and back
			await page.mouse.click(i % 2 ? 620 : 980, i % 4 < 2 ? 380 : 520, { button: 'right' })
			await page.waitForTimeout(420)
			if (picture && predicted && i === 2) await page.screenshot({ path: picture })
			await page.keyboard.press('s')
			await page.waitForTimeout(650 + ((i * 37) % 60))
		}
		const told = await page.evaluate(() => {
			const { frames, clicks } = window.seen
			const waits = []
			for (const at of clicks) {
				const first = frames.findLastIndex(([t]) => t <= at)
				const [, x, z] = frames[first]
				const moved = frames.findIndex(([, fx, fz], i) => i > first && Math.hypot(fx - x, fz - z) > 0.02)
				if (moved > 0 && frames[moved][0] - at < 800) waits.push(frames[moved][0] - at)
			}
			// (by the frame's own time: after a slow one, the next is called at once)
			let jump = 0
			for (let i = 1; i < frames.length; i++) {
				const took = frames[i][3] - frames[i - 1][3]
				if (took > 0) jump = Math.max(jump, (Math.hypot(frames[i][1] - frames[i - 1][1], frames[i][2] - frames[i - 1][2]) / took) * 1000)
			}
			waits.sort((a, b) => a - b)
			return {
				clicks: clicks.length,
				seen: waits.length,
				mean: waits.reduce((a, b) => a + b, 0) / waits.length,
				middle: waits[waits.length >> 1],
				worst: waits.at(-1),
				fastest: jump,
				fps: (frames.length / (frames.at(-1)[0] - frames[0][0])) * 1000
			}
		})
		console.log(
			predicted ? 'predicted    ' : 'not predicted',
			Object.entries(told)
				.map(([name, value]) => `${name} ${value?.toFixed(1)}`)
				.join(', ')
		)
	}
} finally {
	await browser.close()
}

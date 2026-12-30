/**
 * Pictures of the running game, for whoever builds it: opens an address of the dev server in a browser of its own (WebGPU on), runs
 * steps in the page, and saves what is on the screen.
 *
 *   node scripts/look.mjs '<address>' <out.png> [wait seconds] ['<javascript to run in the page>' <out2.png> [wait seconds]]…
 *
 * `window.game` is the client there: `game.camera.setPose({ x, z, distance, yaw, pitch, fov })`, `game.session.world` (the rules' own
 * world), `game.play('<cinematic>')`. What the page logs as an error is printed. SIZE=1600x900 (what is drawn), HUD=0 hides the HUD
 */
import { chromium } from 'playwright'

const [address, first, wait = '8', ...steps] = process.argv.slice(2)
const [width, height] = (process.env.SIZE ?? '1600x900').split('x').map(Number)
const browser = await chromium.launch({
	channel: process.env.CHANNEL ?? 'chrome',
	headless: true,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio']
})
try {
	const page = await browser.newPage({ viewport: { width, height } })
	page.on('pageerror', (error) => console.log('page error:', error.message))
	page.on('console', (message) => message.type() === 'error' && console.log('console:', message.text().slice(0, 400)))
	// (the dev server's word of a file saved goes nowhere: the page stays as it was loaded, whoever works beside it)
	await page.routeWebSocket(/./, () => {})
	await page.goto(address)
	await page.waitForFunction(() => window.game?.state?.tick > 0, undefined, { timeout: 90_000 }).catch(() => console.log('no game started in 90 s'))
	if (process.env.HUD === '0') await page.addStyleTag({ content: '#game > * > *:not(canvas):not(:has(canvas)) { visibility: hidden !important }' })
	const shoot = async (file, seconds) => {
		await page.waitForTimeout(Number(seconds) * 1000)
		await page.screenshot({ path: file })
		console.log(`${file} ${await page.evaluate(() => `fps ${Math.round(window.game?.fps ?? 0)}`)}`)
	}
	await shoot(first, wait)
	for (let i = 0; i < steps.length;) {
		const said = await page.evaluate(async (code) => JSON.stringify(await (0, eval)(`(async () => { ${code} })()`)), steps[i])
		if (said !== undefined) console.log(said)
		const [file, seconds] = [steps[i + 1], steps[i + 2]]
		const timed = seconds !== undefined && /^[\d.]+$/.test(seconds)
		await shoot(file, timed ? seconds : '1')
		i += timed ? 3 : 2
	}
} finally {
	await browser.close()
}

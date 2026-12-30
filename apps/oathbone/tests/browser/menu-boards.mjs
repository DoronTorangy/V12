/**
 * Every board, stone, wheel and lever of every menu answers the pointer: run against the game's dev server,
 *
 *   node tests/browser/menu-boards.mjs [http://localhost:3527] [home|oathbone|settings|credits …]
 *
 * It opens each menu, and for every thing of its place that is in the picture and whose control can be pressed now, puts a
 * real pointer on it and asks the stage which thing it takes the pointer to be on (`Stage.interest`). In the settings it
 * turns to each of the three stands first. A thing in the picture that does not answer is said, and the run ends with 1.
 * Not one of the unit tests (`vitest`): it needs a browser with a graphics device, and a running server
 */
import { chromium } from 'playwright'

const address = process.argv[2] ?? 'http://localhost:3527'
const only = process.argv.slice(3)
// (never left hanging: a run that has not ended by then is stopped, and says so)
const stop = setTimeout(() => (console.log('stopped: it took too long'), process.exit(2)), Number(process.env.STOP ?? 240) * 1000)
const [width, height] = [1600, 900]
/** A menu's scene, and what to do before looking at it again (the settings' stands) */
const MENUS = [
	{ scene: 'home', turns: [[]] },
	{ scene: 'oathbone', turns: [[]] },
	{ scene: 'settings', turns: [[], ['to-sound'], ['to-picture', 'to-play']] },
	{ scene: 'credits', turns: [[]] }
]
const browser = await chromium.launch({
	channel: 'chrome',
	headless: true,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio']
})
let silent = 0
let asked = 0
try {
	for (const menu of MENUS.filter((each) => !only.length || only.includes(each.scene))) {
		const page = await (await browser.newContext({ viewport: { width, height } })).newPage()
		await page.routeWebSocket(/./, () => {})
		page.setDefaultTimeout(60000)
		await page.goto(`${address}/?${menu.scene}`)
		await page.waitForFunction(() => window.menuStage?.alive, undefined, { timeout: 120000 })
		await page.waitForTimeout(2500)
		for (const turn of menu.turns) {
			for (const id of turn) {
				await page.evaluate((id) => window.menuStage.run(id), id)
				await page.waitForTimeout(2600)
			}
			const things = await page.evaluate(() => window.menuStage.wheres().filter((each) => window.menuStage.can(each.id)))
			for (const thing of things) {
				if (thing.x < 8 || thing.y < 8 || thing.x > innerWidthOf(width) || thing.y > height - 8) continue
				asked++
				await page.mouse.move(width / 2, 4)
				await page.mouse.move(thing.x, thing.y, { steps: 6 })
				await page.waitForTimeout(260)
				const on = await page.evaluate(() => window.menuStage.interest?.id ?? null)
				if (on === thing.id) continue
				silent++
				console.log(
					`${menu.scene}${turn.length ? ` (${turn.join(', ')})` : ''}: "${thing.id}" at ${Math.round(thing.x)}, ${Math.round(thing.y)} does not answer${on ? `: "${on}" does` : ''}`
				)
			}
		}
		await page.context().close()
	}
} finally {
	await browser.close()
}
clearTimeout(stop)
console.log(`${asked} things asked, ${silent} silent`)
process.exit(silent ? 1 : 0)

function innerWidthOf(wide) {
	return wide - 8
}

/**
 * Whether the simulation comes out the same in Node and in every browser (determinism D3): the fight
 * (`bench/determinism.ts`) run 1800 ticks in Node, through the dev server's module loader, and in Chromium, Firefox
 * and WebKit (Playwright's, those installed: `npx playwright install firefox webkit`), its hash compared every 300
 * ticks; and the fight, five minutes of it, recorded as commands in Node (`recordFight`), played back in Node and in each
 * browser (`playFight`), its hash at the end compared with the game's. Fails where one differs. A browser that does
 * not start here is said, and left out. And a fire burning across the meadow in a wind (`fireHashes`), 900 ticks, its
 * hash compared every 150.
 *
 *     node scripts/benchDeterminism.mjs [--ticks 1800]
 */
import * as playwright from '@playwright/test'
import { createServer } from 'vite'
import { arg } from './benchShared.mjs'

const ticks = Number(arg('ticks', 1800))
const server = await createServer({ server: { port: 0 }, logLevel: 'error' })
await server.listen()
const base = `http://localhost:${server.httpServer.address().port}`
const results = {}
const replays = {}
const fires = {}
let recorded
try {
	const probe = await server.ssrLoadModule('/bench/determinism.ts')
	results.node = await probe.fightHashes(ticks)
	fires.node = await probe.fireHashes()
	recorded = await probe.recordFight()
	replays.node = await probe.playFight(recorded.replay)
	for (const name of ['chromium', 'firefox', 'webkit']) {
		let browser
		try {
			browser = await playwright[name].launch()
			const page = await browser.newPage()
			// a page of the dev server's origin to stand on, empty (no renderer, no game: the simulation alone), the probe
			// imported from the server. Not one of its modules opened as the page: Firefox is given nothing for that
			await page.route(`${base}/determinism.html`, (route) => route.fulfill({ body: '<!doctype html><html></html>', contentType: 'text/html' }))
			await page.goto(`${base}/determinism.html`)
			results[name] = await page.evaluate(async (count) => (await import('/bench/determinism.ts')).fightHashes(count), ticks)
			replays[name] = await page.evaluate(async (replay) => (await import('/bench/determinism.ts')).playFight(replay), recorded.replay)
			fires[name] = await page.evaluate(async () => (await import('/bench/determinism.ts')).fireHashes())
		} catch (error) {
			console.log(`${name}: not run (${String(error.message).split('\n')[0]})`)
		} finally {
			await browser?.close()
		}
	}
} finally {
	await server.close()
}
const names = Object.keys(results)
const rows = results.node.map((_, i) => results.node[i].split(':')[0])
console.log(['tick', ...names].join('\t'))
rows.forEach((tick, i) => console.log([tick, ...names.map((name) => results[name][i].split(':')[1])].join('\t')))
console.log(`\nThe fight, five minutes of it, recorded in Node (${JSON.stringify(recorded.replay).length} characters), played back:`)
for (const [name, played] of Object.entries(replays))
	console.log(`${name}\t${played.hash === recorded.hash ? 'the same to its last tick' : `apart (at ${played.apart})`}`)
console.log('\nA fire across the meadow, hashed every 150 ticks:')
console.log(['tick', ...Object.keys(fires)].join('\t'))
fires.node.forEach((at, i) => console.log([at.split(':')[0], ...Object.keys(fires).map((name) => fires[name][i]?.split(':')[1])].join('\t')))
const apart = [
	...names.filter((name) => results[name].join() !== results.node.join()),
	...Object.keys(fires)
		.filter((name) => fires[name].join() !== fires.node.join())
		.map((name) => `${name}'s fire`),
	...Object.keys(replays)
		.filter((name) => replays[name].hash !== recorded.hash)
		.map((name) => `${name}'s replay`)
]
if (apart.length) {
	console.log(`\nApart from Node: ${apart.join(', ')}`)
	process.exit(1)
}
console.log(`\nThe same in ${names.join(', ')}`)

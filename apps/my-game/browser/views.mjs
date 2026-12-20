#!/usr/bin/env node
/**
 * Pictures of a mission's map from a few places (`book-two.md` §11, the detailed maps): the mission opened from the
 * campaign's menu as `smoke.mjs` opens it, its intro skipped, the fog lifted (the debug panel's toggle, in
 * development), then for each place the minimap clicked there (the view goes to it), the camera zoomed out by the wheel
 * as far as said, and a screenshot to `browser/__screenshots__/views/<mission>-<n>.png`. Places are fractions of the
 * play area across and up (`0.5,0.5` its middle):
 *
 *     node browser/views.mjs http://localhost:5191/ b2-well 0.3,0.3 0.8,0.8 [--zoom 600] [--webgpu]
 *
 * `--webgpu` opens a browser window that draws with WebGPU, as the game does where the browser has it (headless, the
 * page draws with WebGL), and says what the page warned of
 *
 * Only where Playwright is installed, as `smoke.mjs`
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
let chromium
try {
	;({ chromium } = await import('playwright'))
} catch {
	console.log('Playwright is not installed: nothing to do')
	process.exit(0)
}

const args = process.argv.slice(2)
const zoomAt = args.indexOf('--zoom')
const zoom = zoomAt >= 0 ? Number(args.splice(zoomAt, 2)[1]) : 400
const webgpu = args.includes('--webgpu')
if (webgpu) args.splice(args.indexOf('--webgpu'), 1)
const [base = 'http://localhost:5191/', id, ...places] = args
const campaign = JSON.parse(readFileSync(join(here, '../src/campaign.json'), 'utf8'))
const missions = campaign.missions.map((mission) => mission.id)
if (!missions.includes(id)) {
	console.error(`usage: node browser/views.mjs <page> <mission: ${missions.join(', ')}> <x,z …> [--zoom <wheel pixels>]`)
	process.exit(1)
}
const out = join(here, '__screenshots__/views')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch(
	webgpu
		? { headless: false, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=metal'] }
		: { args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] }
)
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const problems = []
// where WebGPU is asked for, which shaders have more inputs than it allows: their fragment inputs, by name (`V12_INPUTS`)
if (webgpu && process.env.V12_INPUTS)
	await page.addInitScript(() => {
		const code = new WeakMap()
		const make = GPUDevice.prototype.createShaderModule
		GPUDevice.prototype.createShaderModule = function (descriptor) {
			const module = make.call(this, descriptor)
			code.set(module, descriptor.code)
			return module
		}
		const pipeline = GPUDevice.prototype.createRenderPipeline
		GPUDevice.prototype.createRenderPipeline = function (descriptor) {
			const source = code.get(descriptor.fragment?.module) ?? ''
			const inputs = source.match(/struct FragmentInputs[^}]*}/)?.[0] ?? ''
			const located = [...inputs.matchAll(/@location\((\d+)\)[^\n]*?(\w+)\s*:/g)].map((each) => each[2])
			const facing = /front_facing/.test(source)
			if (located.length + (facing ? 1 : 0) > 16) {
				const at = source.indexOf('front_facing')
				const defines = [...source.matchAll(/\/\/#define (\w+)/g)].map((each) => each[1]).filter((name) => !name.startsWith('PREPASS'))
				console.error(
					`[inputs ${located.length}${facing ? ' + front_facing' : ''}] ${located.join(' ')}\n  defines: ${defines.join(' ')}\n  near front_facing: ${source.slice(Math.max(0, at - 200), at + 100).replace(/\s+/g, ' ')}`
				)
			}
			return pipeline.call(this, descriptor)
		}
	})
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
	if (webgpu && ['error', 'warning'].includes(message.type()) && problems.length < 12)
		problems.push(`${message.type()}: ${message.text().slice(0, 1200)}`)
})
await page.goto(base)
await page.evaluate(
	({ campaign, at, before }) => {
		const done = Object.fromEntries(before.map((mission) => [mission, { seconds: 600, best: 600, finished: Date.now() }]))
		const progress = { format: 1, campaign, at, difficulty: 'warden', done, heroes: [], data: {} }
		for (const prefix of ['v12', 'my-game', 'warden']) localStorage.setItem(`${prefix}:campaign:${campaign}`, JSON.stringify(progress))
	},
	{ campaign: campaign.id, at: id, before: missions.slice(0, missions.indexOf(id)) }
)
await page.goto(`${base}?warden`)
await page.waitForTimeout(4000)
const chapter = campaign.chapters.find((each) => each.missions.includes(id))
if (chapter) await page.getByRole('tab', { name: chapter.name }).dispatchEvent('click')
await page.waitForTimeout(300)
await page.locator(`[data-mission="${id}"]`).dispatchEvent('click')
await page.getByText('Play', { exact: true }).first().dispatchEvent('click')
await page.waitForTimeout(1500)
await page.getByText('Begin', { exact: true }).first().dispatchEvent('click')
// the intro skipped, however long the mission takes to load: Escape until the HUD's debug button shows
for (let tries = 0; tries < 30; tries++) {
	await page.waitForTimeout(2000)
	if (
		await page
			.getByRole('button', { name: /The debug panel/ })
			.isVisible()
			.catch(() => false)
	)
		break
	await page.keyboard.press('Escape')
}
await page.waitForTimeout(2000)
try {
	await page.getByRole('button', { name: /The debug panel/ }).dispatchEvent('click', undefined, { timeout: 3000 })
	await page.waitForTimeout(500)
	await page.getByLabel('Fog of war').first().dispatchEvent('click', undefined, { timeout: 3000 })
	await page.waitForTimeout(300)
	await page.evaluate(() => [...document.querySelectorAll('button')].find((each) => each.textContent?.trim() === '×')?.click())
} catch (error) {
	problems.push(`note: the fog not lifted: ${error.message.split('\n')[0]}`)
}
const minimap = page
	.locator('canvas')
	.filter({ has: page.locator('xpath=.') })
	.last()
const box = await page
	.getByRole('region', { name: /minimap/i })
	.boundingBox()
	.catch(() => null)
const canvas = box ?? (await minimap.boundingBox())
for (const [n, place] of (places.length ? places : ['0.5,0.5']).entries()) {
	const [u, v] = place.split(',').map(Number)
	// the minimap draws the whole map, the play area inside it: its bounds as a part of it, as the map says
	await page.mouse.click(canvas.x + canvas.width * (0.14 + u * 0.72), canvas.y + canvas.height * (1 - (0.14 + v * 0.72)))
	await page.waitForTimeout(600)
	await page.mouse.move(640, 360)
	await page.mouse.wheel(0, zoom)
	await page.waitForTimeout(3500)
	await page.screenshot({ path: join(out, `${id}-${n + 1}.png`) })
	await page.mouse.wheel(0, -zoom)
}
console.log(`${id}: ${places.length || 1} pictures${problems.length ? `\n  ${problems.join('\n  ')}` : ''}`)
await browser.close()

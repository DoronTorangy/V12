// What the scripts that play the example on both of the client's renderers share (`lite.mjs`, `liteMeasure.mjs`): the
// browser as they open it, a page that keeps what it says and fetches, and a scene of the list opened by its name
// (as `packages/bench/scripts/frames/common.mjs`'s `openGame` opens one), with `?lite` in the address or without
export const [W, H] = [1512, 982]
export const BROWSER = {
	headless: false,
	args: [
		'--use-angle=metal',
		'--ignore-gpu-blocklist',
		'--enable-gpu',
		'--enable-unsafe-webgpu',
		'--enable-features=Vulkan,WebGPU',
		'--enable-webgpu-developer-features'
	]
}

/** A page at the owner's display (a pixel ratio of 2), with every error of the page and of the card and every address it fetches kept */
export async function openPage(browser, { scale = 2 } = {}) {
	const errors = []
	const modules = new Set()
	const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale })
	const page = await context.newPage()
	page.on('pageerror', (error) => errors.push(`page: ${error.message}${error.stack ? `\n${error.stack.slice(0, 1200)}` : ''}`))
	page.on('console', (message) => {
		const text = message.text()
		if (message.type() === 'error' || /validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text))
			if (!message.location().url.endsWith('/favicon.ico')) errors.push(`${message.type()}: ${text.slice(0, 1500)}`)
	})
	page.on('request', (request) => modules.add(request.url()))
	return { page, context, errors, modules }
}

/**
 * The errors a page kept less those known of Babylon's path alone (the Log's): its sandbox's "17 sampled textures"
 * (more than a WebGPU stage allows, one of Babylon's own pipelines) and what follows from it: the "Invalid
 * CommandBuffer", and each layout, pipeline or bind group made of it "invalid due to a previous error". On lite every
 * error is kept
 */
export function realErrors(errors, lite) {
	const known = /sampled textures \(17\)|Invalid CommandBuffer|is invalid due to a previous error/i
	return lite ? errors : errors.filter((each) => !known.test(each))
}

/** How many modules of Babylon's a page fetched, by package */
export function babylonModules(modules) {
	const count = (name) => [...modules].filter((url) => url.includes(`@babylonjs_${name}`) || url.includes(`@babylonjs/${name}`)).length
	return { core: count('core'), gui: count('gui'), loaders: count('loaders') }
}

/**
 * Opens a scene of the list by the start of its name and waits until its game has run `ticks` ticks. `query` is
 * what follows `?lite` in the address (`stress`, `worker`)
 */
export async function openScene(page, lite, { scene = 'Dev sandbox', port = process.env.PORT ?? '3000', ticks = 30, query = '' } = {}) {
	await page.goto(`http://localhost:${port}/${query ? `?${query}` : ''}`)
	const escaped = scene.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	await page
		.getByRole('button', { name: new RegExp(`^${escaped}(?!,)`) })
		.first()
		.click()
	await page.waitForFunction((ticks) => window.game && window.game.state.tick > ticks, ticks, { timeout: 180_000 })
}

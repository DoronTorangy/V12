import { test as base, type Page } from '@playwright/test'
import type { EditorClient } from '@v12-engine/editor'
import type { EditorTestHandle, EditorTestHandles } from '@v12-engine/editor/testing'

/**
 * The editor as these specs reach it: its handle, and what they look at inside it that it keeps to itself (its parts
 * marked `@internal` or private, which the editor's published types leave out: named here, against its source)
 */
type SpecEditor = EditorTestHandle & Pick<EditorClient, 'canvas' | 'drawing' | 'mapFiles' | 'options' | 'pickRequests' | 'picking' | 'viewports'>

/*
 * What every spec is written with (X9): Playwright's `test`, with a page opened for its tests (`?test` added to each
 * address it goes to), so that the page shows them its game and its editor (`window.__v12`, typed by the
 * packages' `testing` entries: a callback of `page.evaluate` that asks for a member the editor no longer has fails
 * the type-check, not the run)
 */

declare global {
	interface Window {
		/** What the page shows its browser tests (`EditorTestHandles`), with `?test` in its address */
		__v12: EditorTestHandles & { editor: SpecEditor }
		/** What `passed` counts, and where it started from */
		__passing?: () => { frame: number; tick: number }
		__passedFrom?: { frame: number; tick: number }
	}
}

/** An address with `test` among its parameters, the rest as it was */
export function forTests(url: string): string {
	const parsed = new URL(url, 'http://page.test')
	if (!parsed.searchParams.has('test')) parsed.searchParams.set('test', '')
	const search = parsed.search.replace(/test=(&|$)/, 'test$1')
	return parsed.origin === 'http://page.test'
		? `${parsed.pathname}${search}${parsed.hash}`
		: `${parsed.origin}${parsed.pathname}${search}${parsed.hash}`
}

/** A page that goes to each address opened for its tests (a page the spec makes itself, in a browser of its own) */
export function openForTests(page: Page): Page {
	const goto = page.goto.bind(page)
	page.goto = (url, options) => goto(forTests(url), options)
	return page
}

/** What `passed` waits for: frames drawn, ticks played, or both; of the game (the default), the editor, or what it plays */
export interface Passing {
	frames?: number
	ticks?: number
	/** Whose: the game on the page (or played in the editor) by default, else the editor */
	of?: 'game' | 'editor' | 'played'
	timeout?: number
}

/**
 * Waits for the page to go on, the one wait of these specs where a sleep was (X9): so many frames drawn, so many ticks
 * of the world played. Counted, not timed: a sleep of 300 ms is no frame at all to the software renderer of these
 * tests under load, and three frames are three frames on a fast page too. A thing that must stay as it is (paused,
 * held, not drawn again) is checked after frames went by that would have changed it
 */
export async function passed(page: Page, { frames = 0, ticks = 0, of, timeout = 60_000 }: Passing): Promise<void> {
	// where the page counts them: a counter of its own on the window, read by both calls below (a callback goes to the page as its text)
	await page.evaluate((whose) => {
		const { game, editor } = window.__v12
		const played = whose === 'editor' ? undefined : whose === 'played' ? editor.played : (game ?? editor?.played)
		// the page's frames, counted as the screen shows them (the renderer draws one each)
		let frames = 0
		const count = () => {
			frames++
			requestAnimationFrame(count)
		}
		requestAnimationFrame(count)
		window.__passing = () => ({ frame: frames, tick: played?.session.world.tick ?? 0 })
		window.__passedFrom = window.__passing()
	}, of)
	await page.waitForFunction(
		({ frames, ticks }) => {
			const now = window.__passing!()
			return now.frame >= window.__passedFrom!.frame + frames && now.tick >= window.__passedFrom!.tick + ticks
		},
		{ frames, ticks },
		{ timeout }
	)
}

/**
 * Waits for what the game comes to as it plays, by the game's own time and not the wall's: `check` asked at each tick,
 * until it holds, or fails once `seconds` of the game went by without. A cinematic's clock and a unit's walk go at the
 * game's time, each frame giving at most `Limits.frameTime` of it, and a page drawn in software under load plays it very
 * slowly: one measured 0.3 frames a second and 0.6 ticks a second where a card has 95 frames and 30 ticks (B27), so a limit in
 * wall seconds says how busy the machine is, this one that the thing did not come. The test's timeout bounds the wall
 */
export async function reached(page: Page, check: () => Promise<unknown>, { seconds = 30 }: { seconds?: number } = {}): Promise<void> {
	const tickNow = () => page.evaluate(() => ({ tick: window.__v12.game.session.world.tick, rate: window.__v12.game.session.tickRate }))
	const { tick, rate } = await tickNow()
	while (!(await check())) {
		if ((await tickNow()).tick - tick >= seconds * rate) throw new Error(`not reached in ${seconds} s of the game's time: ${check}`)
		await passed(page, { ticks: 1 })
	}
}

/**
 * The quality a game of these specs starts at where the browser keeps no settings of its own (`v12:settings`): the
 * lowest preset, as a player on a device drawn in software is offered (`pickPreset`). The page is WebGPU in SwiftShader
 * (`webgpu.ts`), on the processor, and at the game's own first preset (high: every pass, the screen's own pixels) a
 * sandbox draws a frame in two or three seconds on CI's machine; at low it draws several a second. A spec that looks at
 * a knob the preset turns off sets its own (`test.use({ quality: … })`, or `client.quality.set` on the page); `null`
 * leaves the settings to the game
 */
export const TEST_QUALITY: Record<string, string | number> = {
	quality: 'custom',
	shadows: 'off',
	antialias: 'fxaa',
	renderScale: 0.5,
	fx: 'low',
	debris: 'off',
	decals: 'low',
	foliage: 'low',
	lights: 'off',
	glow: 'off',
	picture: 'off',
	occlusion: 'off',
	detail: 'low'
}

export const test = base.extend<{ quality: Record<string, string | number> | null }>({
	quality: [TEST_QUALITY, { option: true }],
	page: async ({ page, quality }, use) => {
		// drawn in software (SwiftShader): the renderer waited for longer than a player's 8 s (`v12RendererWait`, the client's and the editor's)
		await page.context().addInitScript(() => {
			;(globalThis as { v12RendererWait?: number }).v12RendererWait = 60_000
		})
		if (quality)
			await page.addInitScript((settings) => {
				try {
					if (localStorage.getItem('v12:settings') === null) localStorage.setItem('v12:settings', JSON.stringify(settings))
				} catch {
					// a page with no storage: the game's own
				}
			}, quality)
		await use(openForTests(page))
	}
})

export { expect } from '@playwright/test'

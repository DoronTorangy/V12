// Babylon is gone (2026-11-22): the one path is the renderer's, at the page's own address with no flag; `--paths babylon` opens nothing of Babylon's any more.
// Lets the Hill Moot's opening cinematic play on both of the client's renderers and takes their pictures at the same
// moments of its clock: with `?lite` in the address (the library's own renderer, `packages/client/src/lite/cinematics`)
// and without (Babylon). The mission is reached as `lite.mjs` reaches it, and no cinematic is skipped on the way: the
// start (the screen black), each shot, a dissolve mid-way, the end. Then checks that the rules heard how it ended and
// went on (the game ticks, the player's hands are back, the HUD and the whole screen are back), opens the mission
// again and skips the cinematic with Escape (the rules hear `skipped`), and plays a cinematic of its own to measure
// what a frame costs during a shot that moves and during a dissolve whose old shot is drawn live (a CPU profile over
// CDP, frames counted by `requestAnimationFrame`), and one in code that goes through what the Moot's does not ask of
// the screen: every transition of the client's and a mask of the script's own, a video drawn into the picture, a
// blur, a crop, a tint. Says every error of the page and of the card and, with `?lite`,
// that no module of `@babylonjs/core`, `gui` or `loaders` was fetched.
// The dev server up on 3100 (`npx vite --port 3100`):
//   node scripts/liteCinematics.mjs [--paths lite,babylon] [--out ../../temp/lite/cinematics] [--steps play,skip,measure,stages]
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { loadavg } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { BROWSER, campaign, H, W } from './liteOpen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}
const PORT = arg('port', '3100')
const MISSION = arg('mission', 'b2-moot')
const INTRO = arg('cinematic', 'b2.moot.intro')
const PATHS = arg('paths', 'lite').split(',')
const STEPS = arg('steps', 'play,skip,measure,stages').split(',')
const OUT = resolve(here, arg('out', '../../../temp/lite/cinematics'))
mkdirSync(OUT, { recursive: true })
const f = (value, digits = 2) => (typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '-')
const card = () => Number(execSync('ioreg -r -d 1 -w 0 -c IOAccelerator').toString().match(/"Device Utilization %"=(\d+)/)?.[1] ?? -1)

/** The moments of the intro's clock a picture is taken at: its start, its shots, its two dissolves mid-way, its end */
const MOMENTS = [
	['1-start', 0.45],
	['2-shot-1', 4],
	['3-shot-1-late', 10.5],
	['4-dissolve-1', 12.08],
	['5-shot-2', 14.5],
	['6-dissolve-2', 18.08],
	['7-shot-3', 19.6],
	['8-end', 21.4]
]

/** The mission opened as a player opens it, the campaign's earlier missions done, with nothing skipped: resolves at Begin */
async function begin(page, lite) {
	const ids = campaign.missions.map((mission) => mission.id)
	await page.goto(`http://localhost:${PORT}/`)
	await page.evaluate(
		({ campaign, at, before }) => {
			const done = Object.fromEntries(before.map((mission) => [mission, { seconds: 600, best: 600, finished: Date.now() }]))
			const progress = { format: 1, campaign, at, difficulty: 'warden', done, heroes: [], data: {} }
			for (const prefix of ['v12', 'my-game', 'warden']) localStorage.setItem(`${prefix}:campaign:${campaign}`, JSON.stringify(progress))
		},
		{ campaign: campaign.id, at: MISSION, before: ids.slice(0, ids.indexOf(MISSION)) }
	)
	await page.goto(`http://localhost:${PORT}/?warden`)
	await page.waitForTimeout(4000)
	const chapter = campaign.chapters.find((each) => each.missions.includes(MISSION))
	if (chapter) await page.getByRole('tab', { name: chapter.name }).dispatchEvent('click')
	await page.waitForTimeout(300)
	await page.locator(`[data-mission="${MISSION}"]`).dispatchEvent('click')
	await page.getByText('Play', { exact: true }).first().dispatchEvent('click')
	// (a busy machine takes its time over the briefing)
	const start = page.getByText('Begin', { exact: true }).first()
	await start.waitFor({ state: 'attached', timeout: 120_000 })
	await page.waitForTimeout(1500)
	await start.dispatchEvent('click')
	// the game made: what it sends the rules is kept, and the frames are timed, from before its first tick
	await page.waitForFunction(() => !!window.game?.session, undefined, { timeout: 120_000 })
	await page.evaluate(() => {
		const game = window.game
		window.__sent = []
		const send = game.session.send.bind(game.session)
		game.session.send = (command) => (window.__sent.push({ ...command, tick: game.state.tick }), send(command))
		window.__frames = []
		let last = performance.now()
		const count = (now) => {
			window.__frames.push(now - last)
			last = now
			requestAnimationFrame(count)
		}
		requestAnimationFrame(count)
	})
}

/** In the page: the cinematic playing, its clock, and what of the client it has taken */
const playing = () => {
	const game = window.game
	const current = game?.cinematics?.current
	return {
		id: current?.id,
		time: current?.clock?.time ?? -1,
		cut: !!game?.inCinematic,
		locked: !!game?.inputLocked,
		tick: game?.state?.tick ?? -1,
		box: game?.ui?.screenBox?.(),
		pose: game?.camera?.pose?.(),
		passes: game?.lite?.post?.passes
	}
}

/** In the page: the HUD's hint of how to skip the cinematic playing, where it is drawn */
const skipHint = () => {
	const frame = document.querySelector('[data-cinematic-frame]')
	const button = frame?.querySelector('button')
	const box = button?.getBoundingClientRect()
	const style = button && getComputedStyle(button)
	let hidden = ''
	for (let at = button; at && !hidden; at = at.parentElement) {
		const each = getComputedStyle(at)
		if (each.display === 'none' || each.visibility === 'hidden' || Number(each.opacity) === 0) hidden = `${at.tagName}.${[...at.attributes].map((a) => a.name).join(',')}`
	}
	const ui = window.game.ui
	return { info: ui.cinematic(), hudHidden: ui.hudHidden(), kept: ui.hudKept() && [...ui.hudKept()], parts: [...ui.hiddenParts()], hide: window.game.view.hud?.hide, widgets: window.game.hud?.widgets?.list?.().length, overlay: !!document.querySelector('[data-hud-place=overlay]'), frame: !!frame, text: button?.textContent, box: box && [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)], color: style?.color, hidden }
}

/** The mission's opening is two cinematics and a line or two: they are let pass (skipped), so that nothing takes the place of a cinematic the script plays */
async function settled(page) {
	for (let tries = 0, clear = 0; tries < 40 && clear < 4; tries++) {
		await page.waitForTimeout(1500)
		const now = await page.evaluate(playing)
		// (by the client's own call, not the key: Escape with nothing playing opens the menu, which holds every cinematic)
		if (now.cut) await page.evaluate(() => window.game.skipCinematic())
		clear = now.cut ? 0 : clear + 1
	}
	await page.waitForTimeout(300)
}

async function run(browser, lite) {
	const name = lite ? 'lite' : 'babylon'
	const errors = []
	const modules = new Set()
	const results = []
	const check = (step, pass, said = '') => {
		results.push({ step, pass })
		console.log(`  ${pass ? 'pass' : 'FAIL'}  ${step}${said ? `: ${said}` : ''}`)
	}
	const open = async () => {
		const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
		const page = await context.newPage()
		page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
		page.on('console', (message) => {
			const text = message.text()
			if (message.type() === 'error' || /validation|GPUValidationError|WebGPU.*(error|invalid)/i.test(text)) if (!message.location().url.endsWith('/favicon.ico')) errors.push(`${message.type()}: ${text.slice(0, 500)}`)
		})
		page.on('request', (request) => modules.add(request.url()))
		return { context, page }
	}
	/** Waits for the intro to be the one playing: whatever plays before it is let play */
	const untilIntro = (page) => page.waitForFunction((id) => window.game?.cinematics?.current?.id === id, INTRO, { timeout: 300_000, polling: 'raf' })
	console.log(`\n== ${name} ==`)

	if (STEPS.includes('play')) {
		const { context, page } = await open()
		try {
			await begin(page, lite)
			await untilIntro(page)
			check('the rules played the intro and it began', true, JSON.stringify(await page.evaluate(playing)))
			const frames = await page.evaluate(() => ((window.__frames.length = 0), window.__introBegan = performance.now()))
			void frames
			for (const [step, at] of MOMENTS) {
				await page.waitForFunction(({ id, at }) => window.game?.cinematics?.current?.id !== id || window.game?.cinematics?.current?.clock.time >= at, { id: INTRO, at }, { timeout: 60_000, polling: 'raf' })
				const now = await page.evaluate(playing)
				await page.screenshot({ path: `${OUT}/${step}-${name}.jpg`, type: 'jpeg', quality: 80 })
				check(`a picture at ${at} s (${step})`, now.id === INTRO, `clock ${f(now.time)}, box ${JSON.stringify(now.box)}${now.passes === undefined ? '' : `, ${now.passes} passes`}`)
			}
			await page.waitForFunction(() => window.game && !window.game.inCinematic, undefined, { timeout: 60_000 })
			const took = await page.evaluate(() => {
				const frames = window.__frames.slice(2)
				return { seconds: (performance.now() - window.__introBegan) / 1000, frames: frames.length, over33: frames.filter((each) => each > 33).length, over20: frames.filter((each) => each > 20).length, worst: Math.max(...frames) }
			})
			console.log(`  the intro's frames (with the screenshots' own stalls among them): ${took.frames} in ${f(took.seconds, 1)} s, ${took.over20} over 20 ms, ${took.over33} over 33 ms, the longest ${f(took.worst, 0)} ms`)
			const tick = (await page.evaluate(playing)).tick
			await page.waitForTimeout(2500)
			const after = await page.evaluate(playing)
			const sent = await page.evaluate((id) => window.__sent.filter((command) => command.type === 'cinematic' && command.cinematic === id), INTRO)
			check('the rules were told it ended, by its real ending', sent.length === 1 && sent[0].outcome === 'ended', JSON.stringify(sent))
			check('the game goes on after it', after.tick > tick && !after.cut, `tick ${tick} -> ${after.tick}`)
			check("the player's hands are back", !after.locked)
			check('the whole screen is back', !after.box || (after.box.y === 0 && after.box.h === 1), JSON.stringify(after.box))
			await page.waitForTimeout(1500)
			await page.screenshot({ path: `${OUT}/9-after-${name}.jpg`, type: 'jpeg', quality: 80 })
		} catch (error) {
			check('the intro played', false, String(error).slice(0, 300))
			await page.screenshot({ path: `${OUT}/failed-${name}.jpg`, type: 'jpeg', quality: 70 }).catch(() => {})
		} finally {
			await context.close()
		}
	}

	if (STEPS.includes('skip')) {
		const { context, page } = await open()
		try {
			await begin(page, lite)
			await untilIntro(page)
			await page.waitForFunction((id) => window.game?.cinematics?.current?.id !== id || window.game?.cinematics?.current?.clock.time >= 3, INTRO, { timeout: 60_000 })
			const before = await page.evaluate(playing)
			const hint = await page.evaluate(skipHint)
			console.log(`  (the HUD's hint of how to skip, the mission's first cinematic: ${hint.text ? `"${hint.text}"` : 'not drawn'})`)
			await page.keyboard.press('Escape')
			await page.waitForFunction((id) => window.game?.cinematics?.current?.id !== id, INTRO, { timeout: 10_000 }).catch(() => {})
			await page.waitForTimeout(1500)
			const after = await page.evaluate(playing)
			const sent = await page.evaluate((id) => window.__sent.filter((command) => command.type === 'cinematic' && command.cinematic === id), INTRO)
			check('Escape skips it', before.id === INTRO && after.id !== INTRO, `at ${f(before.time)} s of its clock`)
			check('the rules were told it was skipped', sent.length === 1 && sent[0].outcome === 'skipped', JSON.stringify(sent))
			await page.waitForFunction(() => window.game && !window.game.inCinematic, undefined, { timeout: 60_000 }).catch(() => {})
			const later = await page.evaluate(playing)
			check('the game goes on after the skip', !later.cut && !later.locked && later.tick > after.tick - 1, `tick ${later.tick}`)
			await page.waitForTimeout(1200)
			await page.screenshot({ path: `${OUT}/10-skipped-${name}.jpg`, type: 'jpeg', quality: 80 })

			if (STEPS.includes('measure')) {
				await settled(page)
				// a cinematic of the script's own, the same on both: a shot that moves for six seconds, then a dissolve of
				// five whose old shot goes on moving, drawn live from its own camera
				// (over the player's hero, where the fog of war is lifted)
				const { x, z } = await page.evaluate(() => {
					const game = window.game
					const hero = [...game.state.entities.values()].find((entity) => entity.owner === game.session.playerId && entity.def.hero) ?? { pos: { x: 112, z: 94 } }
					return { x: hero.pos.x, z: hero.pos.z }
				})
				const def = {
					id: 'measure',
					length: 13,
					lanes: [
						{
							id: 'camera',
							kind: 'camera',
							items: [
								{ at: 0, value: { x, z, distance: 34, yaw: 0, pitch: 0.95 } },
								{ at: 6, value: { x, z: z + 4, distance: 28, yaw: 0.5, pitch: 0.9 }, path: 'smooth' },
								{ at: 6.5, value: { x: x + 2, z: z - 2, distance: 15, yaw: -0.6, pitch: 0.5 }, transition: { id: 'dissolve', source: 'live', seconds: 5 } },
								{ at: 12.5, value: { x: x + 2, z: z - 2, distance: 12, yaw: -0.2, pitch: 0.5 }, path: 'smooth' }
							]
						},
						{ id: 'screen', kind: 'screen', items: [{ at: 0, for: 13, letterbox: 2.39, in: 0.3, out: 0.3 }] }
					]
				}
				const cdp = await context.newCDPSession(page)
				await cdp.send('Profiler.enable')
				await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
				const measure = async (label, from, to) => {
					await page.waitForFunction((from) => (window.game?.cinematics?.current?.clock.time ?? 99) >= from, from, { timeout: 30_000, polling: 'raf' })
					await page.evaluate(() => (window.__frames.length = 0))
					await cdp.send('Profiler.start')
					await page.waitForFunction((to) => (window.game?.cinematics?.current?.clock.time ?? 99) >= to, to, { timeout: 30_000, polling: 'raf' })
					const { profile } = await cdp.send('Profiler.stop')
					const data = await page.evaluate(() => {
						const game = window.game
						const stats = game.lite?.stats?.()
						return { frames: window.__frames.slice(), gpu: stats?.gpuMs, draws: stats?.draws, passes: game.lite?.post?.passes }
					})
					const byId = new Map(profile.nodes.map((node) => [node.id, node]))
					let busy = 0
					for (let i = 0; i < profile.samples.length; i++) if ((byId.get(profile.samples[i]).callFrame.functionName || '') !== '(idle)') busy += profile.timeDeltas[i]
					const frames = data.frames.slice(2).sort((a, b) => a - b)
					const count = frames.length || 1
					const mean = frames.reduce((a, b) => a + b, 0) / count
					console.log(
						`  ${label}: ${count} frames, ${f(1000 / mean, 1)} fps, median ${f(frames[Math.floor(count / 2)], 1)} ms, p95 ${f(frames[Math.floor(count * 0.95)], 1)}, the longest ${f(frames.at(-1), 1)}, ${frames.filter((each) => each > 20).length} over 20 ms, ${frames.filter((each) => each > 33).length} over 33 | cpu ${f(busy / 1000 / count)} ms a frame | gpu ${f(data.gpu)} | ${data.draws ?? '-'} draws, ${data.passes ?? '-'} passes | load ${f(loadavg()[0], 1)}, the card ${card()}%`
					)
				}
				// (read as the game's own files are: by the client's reader, the module the page already has)
				const reader = `/@fs${resolve(here, '../../../packages/client/src/client/cinematics/def.ts')}`
				const done = page.evaluate(async ({ def, reader }) => window.game.play((await import(reader)).readCinematic(def), { skippable: true }), { def, reader })
				await page.waitForFunction(() => window.game?.cinematics?.current?.id === 'measure', undefined, { timeout: 30_000 })
				const later = await page.evaluate(skipHint)
				console.log(`  (the HUD's hint of how to skip, a cinematic played later: ${later.text ? `"${later.text}"` : 'not drawn'})`)
				await measure('a shot that moves', 1, 5.8)
				await measure('a dissolve, the old shot live', 7.2, 9.6)
				await page.screenshot({ path: `${OUT}/11-live-dissolve-${name}.jpg`, type: 'jpeg', quality: 80 })
				const last = await page.evaluate(playing)
				const ended = await done
				check('a cinematic of the script’s own played to its end (a dissolve with a live old shot)', ended === true, `the picture taken at ${f(last.time)} s of ${last.id}`)
			}

			if (STEPS.includes('stages')) {
				// what the Moot's intro does not ask of the screen, asked in code over the hero: each transition of the
				// client's and a mask in WGSL at a cut between two views, a video (the examples' fixture) drawn into the picture
				// with a border and round corners, then a blur, a crop and a tint over it
				await settled(page)
				await page.evaluate((video) => {
					window.__video = video
					const game = window.game
					const hero = [...game.state.entities.values()].find((entity) => entity.owner === game.session.playerId && entity.def.hero) ?? { pos: { x: 112, z: 94 } }
					window.__views = [
						{ x: hero.pos.x, z: hero.pos.z, distance: 30, yaw: 0, pitch: 0.95 },
						{ x: hero.pos.x + 2, z: hero.pos.z - 2, distance: 14, yaw: -0.6, pitch: 0.5 }
					]
					game.transitions.add({ id: 'script.blinds', maskWGSL: 'return step(fract(uv.x * 8.0), 1.0 - t);' })
					window.__played = game.play(async (cut) => {
						window.__cut = cut
						await cut.shot(window.__views[0])
						await new Promise((done) => (window.__end = done))
					})
				}, `/@fs${resolve(here, '../../example/browser/fixtures/keyed.webm')}`)
				await page.waitForFunction(() => !!window.__cut, undefined, { timeout: 30_000 })
				await page.waitForTimeout(600)
				let view = 0
				for (const [id, options] of [
					['fade', {}],
					['dissolve', {}],
					['wipe', { angle: 0.6 }],
					['iris', { shape: 'star' }],
					['push', { direction: 'left' }],
					['slide', { direction: 'up' }],
					['blur', {}],
					['zoom', {}],
					['flash', {}],
					['script.blinds', {}]
				]) {
					view = 1 - view
					await page.evaluate(({ id, options, view }) => void window.__cut.shot(window.__views[view], { transition: { id, seconds: 1.4, ease: 'linear', ...options } }).catch(() => {}), { id, options, view })
					await page.waitForTimeout(650)
					const drawn = await page.evaluate(() => ({ passes: window.game.lite?.post?.passes, kind: window.game.lite?.post?.settings?.screen?.transition?.kind, t: window.game.lite?.post?.settings?.screen?.transition?.t }))
					await page.screenshot({ path: `${OUT}/12-${id.replace('.', '-')}-${name}.jpg`, type: 'jpeg', quality: 70 })
					check(`the transition ${id} mid-way`, !lite || (drawn.t > 0.2 && drawn.t < 0.8), lite ? `${f(drawn.t)} of the way, ${drawn.passes} passes` : '')
					await page.waitForTimeout(1100)
				}
				await page.evaluate(() => {
					window.__film = window.__cut.video(window.__video, { layer: 'picture', loop: true, x: 0.62, y: 0.3, width: 0.3, height: 0.3, radius: 18, border: 4, borderColor: '#e8c36a', in: 0 })
				})
				await page.waitForTimeout(1800)
				const film = await page.evaluate(() => ({ ready: window.__film?.element?.readyState, size: [window.__film?.element?.videoWidth, window.__film?.element?.videoHeight], passes: window.game.lite?.post?.passes, videos: window.game.lite?.post?.settings?.screen?.videos?.length, element: !!window.__film?.element, time: window.__film?.element?.currentTime }))
				await page.screenshot({ path: `${OUT}/13-video-${name}.jpg`, type: 'jpeg', quality: 80 })
				check('a video drawn into the picture', film.ready >= 2 && (!lite || (film.videos === 1 && film.passes === 4)), JSON.stringify(film))
				await page.evaluate(() => {
					void window.__cut.screen.blur(10, 0)
					void window.__cut.screen.crop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, 0)
					void window.__cut.screen.tint('#ffb060', 0.5, 0)
					void window.__cut.screen.letterbox(2.39, 0)
				})
				await page.waitForTimeout(900)
				const blurred = await page.evaluate(() => ({ passes: window.game.lite?.post?.passes, blur: window.game.lite?.post?.settings?.screen?.blur }))
				await page.screenshot({ path: `${OUT}/14-blur-crop-tint-${name}.jpg`, type: 'jpeg', quality: 80 })
				check('a blur, a crop, a tint and bars over the picture and its video', !lite || blurred.blur === 10, JSON.stringify(blurred))
				await page.evaluate(() => window.__end())
				const over = await page.evaluate(() => window.__played)
				await page.waitForTimeout(2500)
				const left = await page.evaluate(() => ({ passes: window.game.lite?.post?.passes, screen: window.game.lite?.post?.settings?.screen && { keep: window.game.lite.post.settings.screen.keep, frame: !!window.game.lite.post.settings.screen.frame, videos: window.game.lite.post.settings.screen.videos.length, blur: window.game.lite.post.settings.screen.blur } }))
				check('it ends, and nothing of it is left on the screen', over === true && (!lite || (!left.screen.keep && left.screen.videos === 0 && left.screen.blur === 0)), JSON.stringify(left))
			}
		} catch (error) {
			check('the skip and the measure', false, String(error).slice(0, 300))
			await page.screenshot({ path: `${OUT}/failed-skip-${name}.jpg`, type: 'jpeg', quality: 70 }).catch(() => {})
		} finally {
			await context.close()
		}
	}

	const babylon = [...modules].filter((url) => /@babylonjs[/_](core|gui|loaders)|babylonjs_(core|gui|loaders)/.test(url))
	if (lite) check('no module of @babylonjs/core, gui or loaders was fetched', babylon.length === 0, babylon.slice(0, 3).join(' '))
	else console.log(`  (${babylon.length} modules of @babylonjs/core, gui, loaders)`)
	// (what Babylon says of its own passes is said, and is not this path's to fail on)
	const own = lite ? errors : errors.filter((each) => !/BJS - /.test(each))
	if (own.length < errors.length) console.log(`  (Babylon's own: ${[...new Set(errors.filter((each) => /BJS - /.test(each)).map((each) => each.replace(/\[[\d:]+\]/, '').slice(0, 160)))].join(' || ')})`)
	check('no error of the page or of the card', own.length === 0, [...new Set(own)].slice(0, 6).join(' || '))
	return results
}

console.log(`before a browser: load ${f(loadavg()[0], 1)}, the card ${card()}% busy`)
const browser = await chromium.launch(BROWSER)
let failed = 0
try {
	for (const path of PATHS) failed += (await run(browser, path === 'lite')).filter((each) => !each.pass).length
} finally {
	await browser.close()
}
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exitCode = failed ? 1 : 0

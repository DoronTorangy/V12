// What each knob of the quality and each part of the map's environment costs of the frame, on one page, paired: the
// scene as it is for a few seconds, then with the knob off (or down), back to back, twice over, and the difference
// printed as what the knob saves. Frames are drawn as fast as the page can (no vsync), so a frame's time is its cost.
// Paired in the one page because the machine's load wanders (the same scene read 17 and 33 ms a frame an hour
// apart): only the pair's difference holds. For a fresh page per configuration (presets, viewports), see the `ab` scenario.
// Run from packages/bench with the example's dev server up:
//
//   node scripts/frames/run.mjs costs --dpr 2
//   node scripts/frames/run.mjs costs --only lights,shadows,mist --repeats 3
//
// --cpu (the CPU's part of the frame by the perf counters, not the frame), --dpr 2, --viewport 1720x1184, --seconds 3 a sample, --repeats 2, --only (names below, all when left out), --scene,
// --map (see ../common.mjs), --port 3000, --warm 5, --at 64,64 (the camera over those cells), --base '{"antialias":false}'
// (knobs over the high preset that every measure starts from). Measure alone on the machine: a warning is printed when it is busy
import { chromium } from '@playwright/test'
import { arg, flag, openGame, warnIfBusy } from '../common.mjs'

const DPR = Number(arg('dpr', 2))
const SECONDS = Number(arg('seconds', 3))
const REPEATS = Number(arg('repeats', 2))
const PORT = arg('port', '3000')
const SCENE = arg('scene', 'Dev sandbox')
const MAP = arg('map', undefined)
const WARM = Number(arg('warm', 5))
const ONLY = arg('only', undefined)?.split(',')
// the CPU's part of the frame measured, not the whole frame
const CPU = flag('cpu')
// where the camera looks (`x,z` in cells): the scene's start when left out
const AT = arg('at', undefined)?.split(',').map(Number)
// knobs over the high preset that every measure starts from (`--base '{"antialias":false}'`): the preset alone when left out
const BASE = arg('base', '{}')
const [WIDTH, HEIGHT] = String(arg('viewport', '1720x1184')).split('x').map(Number)
warnIfBusy()

const browser = await chromium.launch({
	headless: !flag('headed'),
	args: [
		'--use-angle=metal',
		'--ignore-gpu-blocklist',
		'--enable-gpu',
		'--enable-unsafe-webgpu',
		'--enable-features=Vulkan,WebGPU',
		'--disable-frame-rate-limit',
		'--disable-gpu-vsync'
	]
})
const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: DPR })
const page = await context.newPage()
page.on('pageerror', (error) => console.error('page error:', error.message))
await openGame(page, { port: PORT, scene: SCENE, map: MAP })
await page.waitForTimeout(WARM * 1000)
// the computer players still, so the picture stays the same picture; the environment as the map has it, to put back
await page.evaluate((at) => {
	window.game.debugTools.toggles.find((toggle) => toggle.id === 'ai')?.set(false)
	if (at) window.game.camera.lookAt({ x: at[0], z: at[1] }, false)
	window.__env = JSON.parse(JSON.stringify(window.game.world.environment.current))
}, AT)
await page.evaluate(`window.game.quality.set("high"); window.game.quality.set(${BASE})`)
await page.waitForTimeout(1500)

/**
 * The mean frame, in milliseconds, over `seconds` of frames drawn; with `--cpu`, the CPU's part of it (the simulation,
 * the client and the renderer, by the perf counters, a second at a time): what a knob of the CPU's saves where the
 * graphics card sets the frame's pace, and less moved by another program on the card
 */
const sample = async () => {
	if (CPU)
		return page.evaluate(
			async (seconds) => {
				const { perf } = window.game.debugTools
				perf.enabled = true
				const out = []
				for (let i = 0; i < seconds; i++) {
					await new Promise((done) => setTimeout(done, 1000))
					const s = perf.sample(window.game.state.entities.size)
					if (s) out.push(s.cpuTime)
				}
				return out.reduce((a, b) => a + b, 0) / (out.length || 1)
			},
			Math.max(2, SECONDS)
		)
	const frames = await page.evaluate(
		(seconds) =>
			new Promise((resolve) => {
				const out = []
				let last = performance.now()
				const start = last
				const tick = (now) => {
					out.push(now - last)
					last = now
					if (now - start < seconds * 1000) requestAnimationFrame(tick)
					else resolve(out)
				}
				requestAnimationFrame(tick)
			}),
		SECONDS
	)
	return frames.reduce((a, b) => a + b, 0) / frames.length
}

/** As it is, then with `setup` run, `REPEATS` times over; `restore` puts it back */
const measure = async (label, setup, restore) => {
	const pairs = []
	for (let i = 0; i < REPEATS; i++) {
		await page.evaluate(restore)
		await page.waitForTimeout(1200)
		const before = await sample()
		await page.evaluate(setup)
		await page.waitForTimeout(1200)
		const after = await sample()
		pairs.push([before, after])
	}
	await page.evaluate(restore)
	const saved = pairs.reduce((sum, [before, after]) => sum + before - after, 0) / pairs.length
	const base = pairs.reduce((sum, [before]) => sum + before, 0) / pairs.length
	console.log(
		`${label.padEnd(28)} saves ${saved.toFixed(1).padStart(5)} ms (${((saved / base) * 100).toFixed(0).padStart(3)}%)  ${pairs.map(([a, b]) => `${a.toFixed(1)} -> ${b.toFixed(1)}`).join(', ')}`
	)
}

const quality = (knobs) => `window.game.quality.set(${JSON.stringify(knobs)})`
const high = `window.game.quality.set("high"); window.game.quality.set(${BASE}); window.game.renderScale = 1`
const env = (change) => `(() => { const e = JSON.parse(JSON.stringify(window.__env)); (${change})(e); window.game.world.environment.apply(e) })()`
const envBack = 'window.game.world.environment.apply(window.__env)'
// the ground's looks as the game's view and the map make them, changed (`GroundLooks`), and laid: settles once its
// textures are in (a size of them is made again, in the worker)
const ground = (change) =>
	`(() => { const w = window.game.world; const l = w.groundLooks(w.environment.current); (${change})(l); w.terrainView.setLooks(l); return w.terrainView.texturesReady })()`
const groundBack = ground('() => {}')

// the player's hero selected, else a unit of theirs: its face in the HUD's portrait box (DL2)
const selectHero =
	'(() => { const g = window.game; const mine = [...g.state.entities.values()].filter((e) => e.owner === g.session.playerId && e.isUnit); const one = mine.find((e) => e.hero) ?? mine[0]; if (one) g.controller.select([one.id]) })()'

/** Each knob: what is run to turn it down, and what puts it back */
const KNOBS = {
	scale75: ['render scale 0.75', 'window.game.renderScale = 0.75', high],
	scale50: ['render scale 0.5', 'window.game.renderScale = 0.5', high],
	lights: ['lights off', quality({ lights: 'off' }), high],
	lightsLow: ['lights low (32 nearest)', quality({ lights: 'low' }), high],
	lightsRange: ['lights: range halved', env('(e) => { for (const l of e.lights ?? []) l.range = (l.range ?? 8) / 2 }'), envBack],
	lightsThird: ['lights: a third of them', env('(e) => { e.lights = (e.lights ?? []).filter((l, i) => i % 3 === 0) }'), envBack],
	shadows: ['shadows off', quality({ shadows: 'off' }), high],
	shadowsMedium: ['shadows medium (2048 x2)', quality({ shadows: 'medium' }), high],
	shadowsLow: ['shadows low (1024 x2)', quality({ shadows: 'low' }), high],
	mist: ['no mist', env('(e) => { delete e.mist }'), envBack],
	mistGround: ['mist: the ground only', env('(e) => { if (e.mist) e.mist = { ground: e.mist.ground } }'), envBack],
	weather: ['no weather', env('(e) => { delete e.weather }'), envBack],
	rainHalf: ['rain at half', env('(e) => { if (e.weather) e.weather.amount = (e.weather.amount ?? 1) / 2 }'), envBack],
	clouds: ['no clouds', env('(e) => { delete e.cloudLayer; delete e.clouds }'), envBack],
	picture: ['picture off', quality({ picture: 'off' }), high],
	glow: ['glow off', quality({ glow: 'off' }), high],
	effects: ['effects medium', quality({ fx: 'medium' }), high],
	detail: ['detail low', quality({ detail: 'low' }), high],
	occlusion: ['occlusion off', quality({ occlusion: 'off' }), high],
	// trees and scenery in front of the player's units seen through (`GameView.world.seeThrough`, the melee game's on): off
	seeThrough: ['see-through off', 'window.game.seeThrough.look = { on: false }', 'window.game.seeThrough.look = {}'],
	seeThroughAll: ['see-through for all, not own', 'window.game.seeThrough.look = {}', "window.game.seeThrough.look = { who: 'all' }"],
	antialias: ['antialias off', quality({ antialias: false }), high],
	// the GPU's samples against the temporal blend, high's since PF5: with `--base '{"antialias":"msaa"}'`, what TAA saves
	msaaToTaa: ['MSAA to TAA', quality({ antialias: 'taa' }), high],
	// the ground drawn sharper (`SHARP_GROUND`, LK10), a part at a time: on a game whose view takes it (melee's, `--map bay`)
	groundSize: ['ground textures at 256', ground('(l) => { delete l.textureSize }'), groundBack],
	groundRelief: ['ground unlit by its normals', ground('(l) => { delete l.relief }'), groundBack],
	groundTint: ['ground untinted', ground('(l) => { delete l.tint }'), groundBack],
	groundSharp: ['ground as before LK10', ground('(l) => { delete l.textureSize; delete l.relief; delete l.tint }'), groundBack],
	// the walls of cliffs as the grid's two triangles a cell, not shaped (LK11), on a game whose view shapes them (melee's)
	cliffShape: ['cliffs not shaped', ground('(l) => { delete l.cliffShape }'), groundBack],
	// what rocks along the walls cost (LK16): laid where the game lays none, so what it "saves" is less than 0
	// what circles on the ground cost (the brush's, the aim's, the selected's: `TerrainView.rings`), as many as it draws
	groundRings: [
		'16 circles on the ground (a cost)',
		'(() => { const w = window.game.world; for (let i = 0; i < 16; i++) w.terrainView.rings.set(`cost:${i}`, { x: 30 + (i % 4) * 6, z: 40 + Math.floor(i / 4) * 6, radius: 3, color: [1, 1, 1] }) })()',
		'(() => { const w = window.game.world; for (let i = 0; i < 16; i++) w.terrainView.rings.set(`cost:${i}`, null) })()'
	],
	cliffRocks: ['rocks laid along the cliffs (a cost)', ground('(l) => { l.cliffShape = { ...l.cliffShape, rocks: { density: 1 } } }'), groundBack],
	// a style as fine as it goes (LK16): boulders, 8 x 8 a cell of a wall
	cliffFine: [
		'cliffs at detail 8, boulders (a cost)',
		ground('(l) => { l.cliffShape = { ...l.cliffShape, style: "boulders", detail: 8, roughness: 0.5 } }'),
		groundBack
	],
	// the HUD's face of the player's hero (selected) live, the default since DL2, against its picture: what a live face costs
	portraits: [
		'HUD face a picture, not live',
		`${selectHero}; window.game.hud.setPortraits('picture')`,
		`${selectHero}; window.game.hud.setPortraits('live')`
	],
	heavy: ['no lights, shadows, mist', `${quality({ lights: 'off', shadows: 'off' })}; ${env('(e) => { delete e.mist }')}`, `${high}; ${envBack}`]
}

console.log(
	`${SCENE}${MAP ? ` (${MAP})` : ''} at ${WIDTH * DPR}x${HEIGHT * DPR}${AT ? `, the camera over ${AT.join(',')}` : ''}: what each knob saves of the frame`
)
for (const [name, [label, setup, restore]] of Object.entries(KNOBS)) {
	if (ONLY && !ONLY.includes(name)) continue
	await measure(label, setup, restore)
}
warnIfBusy('ending')
await browser.close()

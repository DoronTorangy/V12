// Grass and bushes on the real card (GRASS-PLAN GR2): the scenes of `src/foliageScenes.ts` (a 256 x 256 map made in
// the page by the editor, its grass in its cells, played as the editor's Play plays it, the fog and the computer off),
// the same camera path every run (still over the middle at the game's zoom, a pan across, still zoomed all the way
// out), and each still view again with the foliage hidden (what it adds) and, zoomed out, with its far thinning off
// (what the thinning saves). Then the layout: the whole map laid again, and 100 cells changed by the rules as a game
// changes them. A fresh browser a run, `--runs` of them; each number is the median of the runs with their lowest and
// highest, and a budget is judged on the median of medians. Run from packages/bench with the example's dev server up
// (`npx vite --port 3000` in apps/example):
//
//   npm run frames -w bench -- grass --scene meadow                 prints the table (meadow, 3 runs, headless)
//   npm run frames -w bench -- grass --scene meadow,mixed,walkers   several scenes (`all` for every one built)
//   npm run frames -w bench -- grass --scene all --update            and writes them to baseline-foliage.json
//   npm run frames -w bench -- grass --scene all --compare [file]    and judges them against it (exit 1 where slower)
//   npm run frames -w bench -- grass --cpu --update                  also the CPU bench (`bench/foliage.bench.ts`) into it
//
// --runs 3, --seconds 5 a phase, --warm 4, --port 3000, --dpr 2 and --viewport 1512x982 (the owner's display: 3024 x
// 1964 pixels), --webgl (WebGL2; WebGPU when left out), --headed (a window on the real display), --capped (the display's
// rate: frames uncapped when left out, so a frame's time is what it costs), --json file (every run's numbers), --wind 0.6
// (the map's wind blowing east at that strength as the scene starts: still when left out).
//
// What means something headless: the foliage's CPU a frame, the frames' times uncapped (the page's thread and the card
// as a whole, at the size asked), the draws, triangles and instances, the heap, the layout's times. What does not: the
// fps against a display's rate (headless Chromium draws to no display: `--headed --capped` for that), and the GPU time
// where the page's renderer gives none (it says '-'). Headless WebGL uncapped hands frames back before they are drawn
// (0.2 ms a frame): its frame times mean nothing, its GPU time does. A baseline is compared only with a run on the
// renderer it was measured on. The scene `auto` (GR17) grows its grass from the ground's grass tiles, no cell painted:
// its `after 100 cells` is 100 cells of the ground painted another tile and back.
//
// The scene `fire` (GR14) is played in the example's melee with grass that burns (`grass-editor`, by its address: the
// foliage pack in the place of the bushes' concealment), its map made in that editor; after the warm-up its front is
// set alight before the camera (`lightFoliageFront`) and the first seconds of it timed (`first fire`: the worst frame
// and those over 20 ms, what the warm-up should leave none of), then the phases sampled as the front burns across:
// besides the frames, the cells burning and those of them in view, what the fire plays (flames, smoke, embers, lights,
// the crackle's level), the effect system's effects, particles and lights, and the state texture's uploads a second
// against the state's cells messages a second (what a front costs the card: none but for the cells told).
// --nowarm plays it with the warm-up off (the map's `warm: false`), to see what the warm-up saves the first fire.
//
// The three costs GR2 found, and where they show: the whole map laid again for a change of a few cells (`lay 100` ms
// as large as `lay whole`), no culling (the tufts' triangles the whole map's whatever is in view: `tris` against
// `in view`), and the far tufts collapsed in the vertex shader, not skipped (`out` and `out-nofar` draw as many
// triangles; the GPU saved is the fragments', `far` the part of the tufts past where thinning starts). Since GR3 the
// grass is laid by chunks: a whole laying goes a piece a frame (`lay whole` is its pieces' milliseconds together, with
// the longest piece, the frames it took and the worst frame meanwhile), and the chunks drawn are counted (`chunks`)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, loadavg, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { arg, flag, openGame, warnIfBusy } from '../common.mjs'
import { baselineOf, compare, compareFrames, readRecorded, TOLERANCE } from '../../baseline.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const bench = resolve(here, '../../..')
const SCENES_MODULE = resolve(bench, 'src/foliageScenes.ts')
const DEFAULT_FILE = resolve(bench, 'baseline-foliage.json')
const BUILT = ['meadow', 'mixed', 'walkers', 'auto', 'fire']
const KNOWN = BUILT
const NOWARM = flag('nowarm')

/** `--name` with a value after it, the value; with none (another flag or the end), `fallback` */
const optional = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	if (at < 0) return undefined
	const next = process.argv[at + 1]
	return next && !next.startsWith('--') ? next : fallback
}

const asked = String(arg('scene', 'meadow'))
const SCENES = asked === 'all' ? BUILT : asked.split(',')
const RUNS = Number(arg('runs', 3))
const SECONDS = Number(arg('seconds', 5))
const WARM = Number(arg('warm', 4))
const PORT = arg('port', '3000')
const DPR = Number(arg('dpr', 2))
const [WIDTH, HEIGHT] = String(arg('viewport', '1512x982')).split('x').map(Number)
const WEBGL = flag('webgl')
const HEADED = flag('headed')
const CAPPED = flag('capped')
const COMPARE = optional('compare', DEFAULT_FILE)
const UPDATE = optional('update', DEFAULT_FILE)
const CPU = flag('cpu')
const WIND = optional('wind', '0.6')
const SHOTS = optional('shots', undefined)

for (const name of SCENES)
	if (!KNOWN.includes(name)) {
		console.error(`no grass scene "${name}": ${KNOWN.join(', ')}, or all`)
		process.exit(1)
	}

/**
 * The phases of a run, in order: where the camera is, whether the foliage is hidden, whether far thinning is off. A
 * name's `-off` is the same view without the foliage, `-nofar` without its thinning
 */
const PHASES = [
	{ name: 'still', view: 'middle' },
	{ name: 'still-off', view: 'middle', hidden: true },
	{ name: 'pan', view: 'pan' },
	{ name: 'out', view: 'out' },
	{ name: 'out-nofar', view: 'out', noFar: true },
	{ name: 'out-off', view: 'out', hidden: true }
]

/**
 * The metrics of a phase kept and compared (`compareFrames`): times are judged on their spread and the load, counts
 * exactly; the frames over 20 ms and the heap are printed, not judged (a collection makes them jump)
 */
const METRICS = {
	frame: { unit: 'ms', slack: 0.1 },
	p95: { unit: 'ms', slack: 0.15 },
	foliageCpu: { unit: 'ms', slack: 0.15 },
	gpu: { unit: 'ms', slack: 0.15 },
	foliageDraws: { unit: 'draws', slack: 0.02, exact: true },
	foliageTris: { unit: 'Mtris', slack: 0.02, exact: true }
}
const LAY_METRICS = {
	layWhole: { unit: 'ms', slack: 0.15 },
	layChange: { unit: 'ms', slack: 0.15 }
}
/** Printed beside them */
const SHOWN = [
	'worst',
	'over20',
	'foliageCpuWorst',
	'cpu',
	'draws',
	'instances',
	'inView',
	'far',
	'farInView',
	'heapGrowth',
	'chunks',
	'chunksDrawn',
	'instancesDrawn'
]
/** The fire's, kept beside them in the fire scene */
const FIRE_SHOWN = [
	'burning',
	'burningInView',
	'flames',
	'smoke',
	'embers',
	'fireLights',
	'crackle',
	'fxEffects',
	'fxParticles',
	'fxLights',
	'uploads',
	'stateTold'
]

/** In the page: the scene made ready to measure. The look set, the walkers sent, the camera at the middle */
async function prepare({ module, scene, wind }) {
	const game = window.game
	const scenes = await import(`/@fs${module}`)
	// the map's wind, where the run asks for one: as the rules set it (the fire's own, in the fire scene)
	if (wind !== undefined && !scenes.FOLIAGE_SCENES[scene].fire) game.session.world.setEnvironment({ wind: { around: 90, strength: Number(wind) } })
	const { toggles, perf } = game.debugTools
	for (const id of ['fog', 'ai']) toggles.find((toggle) => toggle.id === id)?.set(false)
	scenes.setFoliageLooks(game.cellLayers, scene)
	const of = scenes.FOLIAGE_SCENES[scene]
	const layers = of.layers.map((layer) => layer.layer)
	// the bushes' models loaded and laid
	await Promise.all(layers.flatMap((layer) => game.cellLayers.of(layer).map((part) => part.models?.ready)).filter(Boolean))
	scenes.sendFoliageWalkers(game.session.world, scene, game.session.playerId)
	perf.enabled = true
	// each part's layout timed: how long, and how many cells it was told of (none: the whole map)
	window.__lays = []
	for (const layer of layers)
		for (const part of game.cellLayers.of(layer)) {
			const lay = part.lay.bind(part)
			part.lay = (changed) => {
				const start = performance.now()
				lay(changed)
				window.__lays.push({ layer, ms: performance.now() - start, cells: changed?.length ?? -1 })
			}
		}
	// the wheel stopped (a hand on the mouse over a headed window would zoom it)
	window.addEventListener('wheel', (event) => event.stopImmediatePropagation(), true)
	// the state texture's uploads that sent something, and the state's cells told (a cells message each), counted
	window.__fire = { uploads: 0, told: 0 }
	for (const layer of layers)
		for (const part of game.cellLayers.of(layer)) {
			const texture = part.state
			if (texture) {
				const upload = texture.upload.bind(texture)
				texture.upload = () => {
					if (texture.pending) window.__fire.uploads++
					upload()
				}
			}
			const layState = part.layState?.bind(part)
			if (layState)
				part.layState = (...args) => {
					window.__fire.told++
					layState(...args)
				}
		}
	window.__foliage = { layers, camera: { ...scenes.FOLIAGE_CAMERA, ...of.camera }, scenes, fire: !!of.fire, round: 0 }
	const { middle, distance } = window.__foliage.camera
	game.camera.lookAt(middle, false)
	game.camera.distance = game.camera.targetDistance = distance
	return {
		renderer: game.scene.getEngine().isWebGPU ? 'webgpu' : 'webgl',
		cells: Object.fromEntries(layers.map((layer) => [layer, game.session.world.terrain.cells[layer]?.reduce((n, v) => n + (v ? 1 : 0), 0) ?? 0])),
		// the cells grass grows on from the ground's paint (GR17's `auto`): none painted
		grown: Object.fromEntries(
			layers.map((layer) => [layer, game.cellLayers.of(layer)[0]?.tileCells?.cells.reduce((n, v) => n + (v ? 1 : 0), 0) ?? 0])
		)
	}
}

/** In the page: a phase's `seconds` of frames sampled, the camera where the phase says, the foliage hidden or not */
async function sample({ seconds, phase }) {
	const game = window.game
	const { layers, camera } = window.__foliage
	const parts = layers.flatMap((layer) => game.cellLayers.of(layer))
	const isFoliage = (mesh) => /^(foliage|bush)-/.test(mesh.name)
	const foliageMeshes = () => game.scene.meshes.filter(isFoliage)
	for (const mesh of foliageMeshes()) mesh.isVisible = !phase.hidden
	// the far thinning taken off on this screen (`client.foliage(layer)`: read as it draws, nothing laid again), and put back after
	const handles = layers.map((layer) => game.foliage(layer)).filter(Boolean)
	const levels = handles.map((handle) => handle.look.levels)
	const noLevels = { mid: undefined, far: undefined, farKeeps: undefined }
	if (phase.noFar) for (const handle of handles) handle.setLook({ levels: noLevels })
	const distance = phase.view === 'out' ? camera.farthest : camera.distance
	// the fire's front lit again a little further on as each phase begins: a front burns in view throughout
	if (window.__foliage.fire) window.__foliage.scenes.lightFoliageFront(game.session.world, ++window.__foliage.round)
	game.camera.lookAt(phase.view === 'pan' ? camera.pan.from : camera.middle, false)
	game.camera.distance = game.camera.targetDistance = distance
	await new Promise((done) => setTimeout(done, 700))

	// what of the foliage is in view, and past where far thinning starts, by the cells: once, at the start
	const inView = () => {
		const planes = game.scene.frustumPlanes
		const eye = game.scene.activeCamera.globalPosition
		const { terrain } = game.session.world
		const { width } = terrain
		let all = 0
		let seen = 0
		let far = 0
		let farSeen = 0
		const from = levels.find((each) => each?.mid !== undefined)?.mid ?? Infinity
		for (const layer of layers) {
			// (grown from the ground's paint where it is: the cells it is drawn from)
			const cells = game.cellLayers.of(layer)[0]?.tileCells?.cells ?? terrain.cells[layer]
			if (!cells) continue
			for (let c = 0; c < cells.length; c++) {
				if (!cells[c]) continue
				all++
				const x = (c % width) + 0.5
				const z = Math.floor(c / width) + 0.5
				const y = terrain.heightAt(x, z) + 0.5
				const visible = planes.every((plane) => plane.normal.x * x + plane.normal.y * y + plane.normal.z * z + plane.d >= 0)
				const past = Math.hypot(x - eye.x, y - eye.y, z - eye.z) > from
				if (visible) seen++
				if (past) far++
				if (visible && past) farSeen++
			}
		}
		return { inView: all ? seen / all : 0, far: all ? far / all : 0, farInView: seen ? farSeen / seen : 0 }
	}
	const view = inView()

	const frames = []
	const costs = []
	let draws = 0
	let tris = 0
	let rendered = 0
	// the copies drawn of a mesh whose copies out of view are left out (`CopyCulling`: the bushes): those in view alone
	const copies = game.candidates?.copies
	const counted = game.scene.onAfterRenderObservable.add(() => {
		const active = game.scene.getActiveMeshes()
		for (let i = 0; i < active.length; i++) {
			const mesh = active.data[i]
			if (!isFoliage(mesh) || !mesh.isVisible) continue
			draws += mesh.subMeshes?.length ?? 1
			tris += (mesh.getTotalIndices() / 3) * (copies?.drawnOf?.(mesh) ?? Math.max(1, mesh.thinInstanceCount ?? 0))
		}
		rendered++
	})
	const heapAt = performance.memory?.usedJSHeapSize
	const fireAt = { ...window.__fire }
	const fireRows = []
	let last = performance.now()
	let going = true
	const start = last
	const tick = (now) => {
		frames.push(now - last)
		last = now
		let cost = 0
		for (const part of parts) cost += part.cost ?? 0
		costs.push(cost)
		// the pan: across the middle and back at an edge scroll's speed, the same path every run
		if (phase.view === 'pan') {
			const { from, to, speed } = camera.pan
			const length = Math.hypot(to.x - from.x, to.z - from.z)
			const along = (((now - start) / 1000) * speed) % (2 * length)
			const t = (along > length ? 2 * length - along : along) / length
			game.camera.lookAt({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }, false)
		}
		if (going) requestAnimationFrame(tick)
	}
	requestAnimationFrame(tick)
	const rows = []
	for (let i = 0; i < seconds; i++) {
		await new Promise((done) => setTimeout(done, 1000))
		rows.push(game.debugTools.perf.sample(game.state.entities.size))
		// what burns, and what the fire plays, once a second
		const fire = parts.map((part) => part.fireStats).filter(Boolean)
		if (fire.length) {
			const { terrain } = game.session.world
			const planes = game.scene.frustumPlanes
			let burning = 0
			let burningInView = 0
			for (const layer of layers) {
				const states = terrain.cells[`${layer}.state`]
				if (!states) continue
				for (let c = 0; c < states.length; c++) {
					if (states[c] !== 3) continue
					burning++
					const x = (c % terrain.width) + 0.5
					const z = Math.floor(c / terrain.width) + 0.5
					const y = terrain.heightAt(x, z) + 0.5
					if (planes.every((plane) => plane.normal.x * x + plane.normal.y * y + plane.normal.z * z + plane.d >= 0)) burningInView++
				}
			}
			const fx = game.fx.stats()
			const sum = (key) => fire.reduce((n, each) => n + each[key], 0)
			fireRows.push({
				burning,
				burningInView,
				flames: sum('flames'),
				smoke: sum('smoke'),
				embers: sum('embers'),
				fireLights: sum('lights'),
				crackle: Math.max(...fire.map((each) => each.sound)),
				fxEffects: fx.effects,
				fxParticles: fx.particles,
				fxLights: fx.lights
			})
		}
	}
	going = false
	game.scene.onAfterRenderObservable.remove(counted)
	const heapAfter = performance.memory?.usedJSHeapSize
	for (const mesh of foliageMeshes()) mesh.isVisible = true
	handles.forEach((handle, i) => handle.setLook({ levels: levels[i] ?? noLevels }))
	const mean = (values) => {
		const kept = values.filter((value) => typeof value === 'number' && !Number.isNaN(value))
		return kept.length ? kept.reduce((a, b) => a + b, 0) / kept.length : undefined
	}
	const sorted = [...frames].sort((a, b) => a - b)
	const at = (part) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]
	const instances = parts.reduce((n, part) => n + (part.drawn ?? 0), 0)
	// the chunks of the grass (GR3), and the copies they draw, as the scene was last drawn
	const stats = parts.map((part) => part.stats).filter(Boolean)
	const fireOf = (key) => mean(fireRows.map((row) => row[key]))
	const fire = fireRows.length
		? {
				burning: fireOf('burning'),
				burningInView: fireOf('burningInView'),
				flames: fireOf('flames'),
				smoke: fireOf('smoke'),
				embers: fireOf('embers'),
				fireLights: fireOf('fireLights'),
				crackle: fireOf('crackle'),
				fxEffects: fireOf('fxEffects'),
				fxParticles: fireOf('fxParticles'),
				fxLights: fireOf('fxLights'),
				uploads: (window.__fire.uploads - fireAt.uploads) / seconds,
				stateTold: (window.__fire.told - fireAt.told) / seconds
			}
		: {}
	return {
		...fire,
		chunks: stats.length ? stats.reduce((n, each) => n + each.chunks, 0) : undefined,
		chunksDrawn: stats.length ? stats.reduce((n, each) => n + each.chunksDrawn, 0) : undefined,
		instancesDrawn: stats.length ? stats.reduce((n, each) => n + each.instancesDrawn, 0) : undefined,
		frames: frames.length,
		frame: at(0.5),
		p95: at(0.95),
		worst: sorted[sorted.length - 1],
		over20: frames.filter((interval) => interval > 20).length,
		foliageCpu: mean(costs),
		foliageCpuWorst: Math.max(0, ...costs),
		cpu: mean(rows.map((row) => row?.cpuTime)),
		gpu: mean(rows.map((row) => row?.gpuTime)),
		draws: mean(rows.map((row) => row?.drawCalls)),
		foliageDraws: rendered ? draws / rendered : 0,
		foliageTris: rendered ? tris / rendered / 1e6 : 0,
		instances,
		inView: Math.round(instances * view.inView),
		far: view.far,
		farInView: view.farInView,
		heapGrowth: heapAt !== undefined && heapAfter !== undefined ? (heapAfter - heapAt) / 1048576 : undefined,
		distance: game.camera.distance
	}
}

/** In the page: the layout's times. The whole map laid again (three times), and 100 cells changed by the rules and back */
async function layTimes() {
	const game = window.game
	const { layers, camera } = window.__foliage
	const world = game.session.world
	const { width } = world.terrain
	const wait = (ms) => new Promise((done) => setTimeout(done, ms))
	game.camera.lookAt(camera.middle, false)
	game.camera.distance = game.camera.targetDistance = camera.distance
	const result = {}
	for (const layer of layers) {
		const whole = []
		const wholeDone = []
		const wholeSlice = []
		const wholeFrames = []
		const wholeWorst = []
		const parts = game.cellLayers.of(layer)
		for (let i = 0; i < 3; i++) {
			window.__lays.length = 0
			// a laying in pieces (GR3's chunks): its pieces' milliseconds together, the longest, how many frames until no
			// chunk waits, the worst frame meanwhile; laid all at once (the models', today's grass): the call's
			let worst = 0
			let frames = 0
			let last = performance.now()
			let going = true
			const tick = (now) => {
				worst = Math.max(worst, now - last)
				last = now
				frames++
				if (going) requestAnimationFrame(tick)
			}
			requestAnimationFrame(tick)
			const started = performance.now()
			game.cellLayers.lay(layer)
			for (let tries = 0; tries < 600 && parts.some((part) => part.pending); tries++) await wait(16)
			const done = performance.now() - started
			going = false
			const called = window.__lays.filter((each) => each.layer === layer).reduce((n, each) => n + each.ms, 0)
			// (the bushes' chunks too, since GR6: `part.models.chunks`)
			const pieces = parts.flatMap((part) => [part.chunks?.laying, part.models?.chunks?.laying]).filter(Boolean)
			whole.push(pieces.length ? pieces.reduce((n, each) => n + each.ms, 0) + parts.filter((part) => !part.chunks && !part.models?.chunks).length * called : called)
			wholeDone.push(done)
			wholeSlice.push(pieces.length ? Math.max(...pieces.map((each) => each.longest)) : called)
			wholeFrames.push(frames)
			wholeWorst.push(worst)
			await wait(150)
		}
		// the 100 cells of the layer nearest the middle: cut by the rules and grown back, three times
		const cells = world.terrain.cells[layer] ?? []
		const near = []
		for (let c = 0; c < cells.length; c++)
			if (cells[c]) near.push([c, ((c % width) + 0.5 - camera.middle.x) ** 2 + (Math.floor(c / width) + 0.5 - camera.middle.z) ** 2])
		near.sort((a, b) => a[1] - b[1] || a[0] - b[0])
		const square = near.length >= 100 ? near.slice(0, 100).map(([c]) => c) : undefined
		const change = []
		const hitch = []
		// grass grown from the ground's paint, none painted (GR17's `auto`): 100 cells of the ground at the middle painted
		// another tile and back, told to the layers as the ground's change is (`layArea`, as the editor's brush and a reshape)
		const grown = parts[0]?.tileCells
		if (!square && grown) {
			const ground = game.cellLayers.terrain
			const area = { x: camera.middle.x - 5, z: camera.middle.z - 5, width: 10, depth: 10 }
			const at = []
			for (let z = area.z; z < area.z + 10; z++) for (let x = area.x; x < area.x + 10; x++) at.push(z * ground.width + x)
			const was = at.map((c) => ground.tiles[c])
			// the tile of a cell nothing grows on: what the square is painted
			const other = ground.tiles[grown.cells.findIndex((value) => !value)]
			for (let i = 0; i < 3; i++)
				for (const back of [false, true]) {
					window.__lays.length = 0
					let worst = 0
					let last = performance.now()
					let going = true
					const tick = (now) => {
						worst = Math.max(worst, now - last)
						last = now
						if (going) requestAnimationFrame(tick)
					}
					requestAnimationFrame(tick)
					at.forEach((c, k) => (ground.tiles[c] = back ? was[k] : other))
					game.cellLayers.layArea(area)
					await wait(250)
					going = false
					for (const each of window.__lays) if (each.layer === layer) change.push(each.ms)
					hitch.push(worst)
				}
		}
		if (square) {
			const values = square.map((c) => cells[c])
			for (let i = 0; i < 3; i++) {
				for (const grow of [false, true]) {
					window.__lays.length = 0
					let worst = 0
					let last = performance.now()
					let going = true
					const tick = (now) => {
						worst = Math.max(worst, now - last)
						last = now
						if (going) requestAnimationFrame(tick)
					}
					requestAnimationFrame(tick)
					if (grow) {
						const by = new Map()
						square.forEach((c, k) => by.set(values[k], [...(by.get(values[k]) ?? []), c]))
						for (const [value, list] of by) world.setCells(layer, list, value)
					} else world.setCells(layer, square, 0)
					// the cells event comes with the next tick
					for (let tries = 0; tries < 40 && !window.__lays.some((each) => each.layer === layer); tries++) await wait(50)
					await wait(200)
					going = false
					// each lay told of the cells (grown back, a lay a value: today's `setCells` takes one)
					for (const each of window.__lays) if (each.layer === layer) change.push(each.ms)
					hitch.push(worst)
				}
			}
		}
		const middle = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
		result[layer] = {
			whole: middle(whole),
			wholeDone: middle(wholeDone),
			wholeSlice: middle(wholeSlice),
			wholeFrames: middle(wholeFrames),
			wholeWorstFrame: middle(wholeWorst),
			change: change.length ? middle(change) : undefined,
			changeWorstFrame: hitch.length ? middle(hitch) : undefined,
			square: !!square || !!grown
		}
	}
	return result
}

/**
 * In the page: the fire scene's front set alight (`lightFoliageFront`), and its first seconds timed: the worst frame,
 * those over 20 ms, what was compiled and built meanwhile (`client.firstSeen`), and the effects the warm-up played
 */
async function firstFire({ seconds }) {
	const game = window.game
	const { scenes } = window.__foliage
	const frames = []
	let last = performance.now()
	let going = true
	const tick = (now) => {
		frames.push(now - last)
		last = now
		if (going) requestAnimationFrame(tick)
	}
	const before = game.firstSeen?.events?.().length ?? 0
	requestAnimationFrame(tick)
	await new Promise((done) => setTimeout(done, 300))
	const lit = scenes.lightFoliageFront(game.session.world)
	const at = frames.length
	await new Promise((done) => setTimeout(done, seconds * 1000))
	going = false
	const after = frames.slice(at)
	const events = game.firstSeen?.events?.() ?? []
	return {
		lit,
		worst: Math.max(0, ...after),
		over20: after.filter((interval) => interval > 20).length,
		frames: after.length,
		compiled: events
			.slice(before)
			.map((event) => `${event.kind}:${event.material ?? event.name ?? ''}`)
			.slice(0, 12),
		warmed: (game.warmed?.warmed ?? []).filter((item) => item.kind === 'fx').map((item) => item.name)
	}
}

/** The fire scene opened: the example's melee with grass that burns, by its address, the scene's map made in its editor and played */
async function openFire(page) {
	await page.goto(`http://localhost:${PORT}/?run=gr14&scene=grass-editor`)
	await page.waitForFunction(() => window.editor?.dock !== undefined, undefined, { timeout: 120_000 })
	await page.evaluate(
		async ({ module, nowarm }) => {
			const scenes = await import(`/@fs${module}`)
			const map = scenes.editorFoliageMap(window.editor, 'fire')
			if (nowarm) map.environment = { ...map.environment, warm: false }
			window.editor.open(map, 'fire')
			await window.editor.plays.play()
		},
		{ module: SCENES_MODULE, nowarm: NOWARM }
	)
	await page.waitForFunction(() => window.game && window.game.state.tick > 10, undefined, { timeout: 120_000 })
}

/** One run of a scene on a fresh browser: the game opened on its map, warmed, every phase sampled, then the layout */
async function run(scene) {
	const loadBefore = loadavg()[0]
	const browser = await chromium.launch({
		headless: !HEADED,
		args: [
			'--use-angle=metal',
			'--ignore-gpu-blocklist',
			'--enable-gpu',
			'--enable-precise-memory-info',
			'--enable-unsafe-webgpu',
			'--enable-webgpu-developer-features',
			'--enable-features=Vulkan,WebGPU',
			...(CAPPED ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'])
		]
	})
	try {
		const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: DPR })
		if (WEBGL) await context.addInitScript(() => localStorage.setItem('v12:renderer', 'webgl'))
		const page = await context.newPage()
		page.on('pageerror', (error) => console.error('page error:', error.message))
		page.on('console', (message) => message.type() === 'error' && console.log('console:', message.text().slice(0, 300)))
		const opened = performance.now()
		if (scene === 'fire') await openFire(page)
		else await openGame(page, { port: PORT, made: { module: SCENES_MODULE, call: 'editorFoliageMap', args: [scene] }, ticks: 10 })
		const about = await page.evaluate(prepare, { module: SCENES_MODULE, scene, wind: WIND })
		const loaded = (performance.now() - opened) / 1000
		await page.mouse.move(WIDTH / 2, HEIGHT / 2)
		await page.waitForTimeout(WARM * 1000)
		// the fire set alight once the warm-up is done: its first seconds
		const first = scene === 'fire' ? await page.evaluate(firstFire, { seconds: 3 }) : undefined
		// (--shots dir: a picture of the fire as it burns, for the eye)
		if (first && SHOTS) await page.screenshot({ path: join(SHOTS, `fire-${WEBGL ? 'webgl' : 'webgpu'}-${Date.now()}.png`) })
		const phases = {}
		for (const phase of PHASES) phases[phase.name] = await page.evaluate(sample, { seconds: SECONDS, phase })
		const lays = await page.evaluate(layTimes)
		return { about, loaded, first, phases, lays, load: Math.max(loadBefore, loadavg()[0]), loadBefore, loadAfter: loadavg()[0] }
	} finally {
		await browser.close()
	}
}

const middleOf = (values) => {
	const sorted = [...values].sort((a, b) => a - b)
	const half = sorted.length >> 1
	return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}
const spread = (values) => {
	const kept = values.filter((value) => typeof value === 'number' && !Number.isNaN(value))
	const r = (value) => Number(value.toFixed(4))
	return kept.length ? { median: r(middleOf(kept)), min: r(Math.min(...kept)), max: r(Math.max(...kept)) } : undefined
}

/** The runs of every scene as a baseline's cases: a case a scene's phase, and one for its layout */
function casesOf(runs) {
	const cases = {}
	for (const [scene, list] of Object.entries(runs)) {
		const loads = spread(list.map((each) => each.load))
		for (const phase of PHASES) {
			const metrics = {}
			for (const metric of [...Object.keys(METRICS), ...SHOWN, ...FIRE_SHOWN]) {
				const values = spread(list.map((each) => each.phases[phase.name][metric]))
				if (values) metrics[metric] = values
			}
			cases[`${scene} ${phase.name}`] = { runs: list.length, metrics, load: loads }
		}
		// the fire's first seconds, after the warm-up
		if (list[0].first) {
			const metrics = {}
			for (const metric of ['worst', 'over20', 'frames', 'lit']) {
				const values = spread(list.map((each) => each.first[metric]))
				if (values) metrics[metric] = values
			}
			cases[`${scene} first fire`] = { runs: list.length, metrics, load: loads }
		}
		const layers = Object.keys(list[0].lays)
		for (const layer of layers) {
			const metrics = {}
			const whole = spread(list.map((each) => each.lays[layer].whole))
			const change = spread(list.map((each) => each.lays[layer].change))
			const hitch = spread(list.map((each) => each.lays[layer].changeWorstFrame))
			if (whole) metrics.layWhole = whole
			for (const name of ['wholeDone', 'wholeSlice', 'wholeFrames', 'wholeWorstFrame']) {
				const values = spread(list.map((each) => each.lays[layer][name]))
				if (values) metrics[name] = values
			}
			if (change) metrics.layChange = change
			if (hitch) metrics.changeWorstFrame = hitch
			cases[`${scene} lay ${layer}`] = { runs: list.length, metrics, load: loads }
		}
	}
	return cases
}

const f = (value, digits = 2) => (typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '-')
const m = (entry, digits = 2) => (entry ? `${f(entry.median, digits)} [${f(entry.min, digits)}-${f(entry.max, digits)}]` : '-')

warnIfBusy()
const runs = {}
let renderer
for (const scene of SCENES) {
	runs[scene] = []
	for (let index = 0; index < RUNS; index++) {
		const row = await run(scene)
		renderer = row.about.renderer
		runs[scene].push(row)
		const p = row.phases
		console.log(
			`${scene} ${index + 1}/${RUNS} [${row.about.renderer}] loaded in ${f(row.loaded, 1)} s, cells ${JSON.stringify(row.about.cells)}, grown from tiles ${JSON.stringify(row.about.grown)}, load ${f(row.loadBefore, 1)}->${f(row.loadAfter, 1)}\n` +
				PHASES.map(
					({ name }) =>
						`  ${name.padEnd(9)} frame ${f(p[name].frame)} p95 ${f(p[name].p95)} worst ${f(p[name].worst, 1)} >20ms ${p[name].over20}/${p[name].frames} foliage ${f(p[name].foliageCpu, 3)} ms cpu ${f(p[name].cpu)} gpu ${f(p[name].gpu)} draws ${f(p[name].draws, 0)} (foliage ${f(p[name].foliageDraws, 0)}, ${f(p[name].foliageTris, 2)}M tris) instances ${p[name].instances} in view ${p[name].inView} (${f(p[name].farInView * 100, 0)}% of them past far.from)${p[name].chunks !== undefined ? ` chunks ${p[name].chunksDrawn}/${p[name].chunks} drawing ${p[name].instancesDrawn}` : ''} heap ${f(p[name].heapGrowth, 1)} MB`
				).join('\n') +
				'\n' +
				(row.first
					? `  first fire: ${row.first.lit} cells lit, worst frame ${f(row.first.worst, 1)} ms, >20ms ${row.first.over20}/${row.first.frames} in 3 s; compiled then ${JSON.stringify(row.first.compiled)}; warmed fx ${JSON.stringify(row.first.warmed)}\n` +
						PHASES.map(
							({ name }) =>
								`  ${name.padEnd(9)} fire: burning ${f(p[name].burning, 0)} (in view ${f(p[name].burningInView, 0)}), flames ${f(p[name].flames, 1)} smoke ${f(p[name].smoke, 1)} embers ${f(p[name].embers, 1)} lights ${f(p[name].fireLights, 1)} crackle ${f(p[name].crackle, 2)}; fx effects ${f(p[name].fxEffects, 0)} particles ${f(p[name].fxParticles, 0)} lights ${f(p[name].fxLights, 1)}; state uploads ${f(p[name].uploads, 1)}/s for ${f(p[name].stateTold, 1)} cells messages/s`
						).join('\n') +
						'\n'
					: '') +
				Object.entries(row.lays)
					.map(
						([layer, lay]) =>
							`  lay ${layer}: whole ${f(lay.whole, 1)} ms (longest piece ${f(lay.wholeSlice, 1)} ms, done in ${f(lay.wholeDone, 0)} ms over ${lay.wholeFrames} frames, worst frame ${f(lay.wholeWorstFrame, 1)} ms), after 100 cells ${f(lay.change, 2)} ms (worst frame ${f(lay.changeWorstFrame, 1)} ms)${lay.square ? '' : ' (fewer than 100 cells)'}`
					)
					.join('\n')
		)
	}
}

const cases = casesOf(runs)
if (Object.keys(cases).length) {
	console.log(
		`\nmedian [lowest-highest] of ${RUNS} runs, ${renderer}, ${HEADED ? 'headed' : 'headless'}, ${CAPPED ? 'capped' : 'uncapped'}, ${WIDTH}x${HEIGHT} at dpr ${DPR}`
	)
	console.log(
		'case                   frame ms          p95 ms            worst ms          >20ms         foliage cpu ms       gpu ms            draws (foliage)     foliage Mtris       instances  in view    in view past far.from'
	)
	for (const [name, entry] of Object.entries(cases)) {
		const x = entry.metrics
		if (name.endsWith('first fire')) {
			console.log(`${name.padEnd(22)} worst frame ${m(x.worst, 1)} ms, >20ms ${m(x.over20, 0)} of ${m(x.frames, 0)} frames, ${m(x.lit, 0)} cells lit`)
			continue
		}
		if (x.layWhole) {
			console.log(
				`${name.padEnd(22)} whole ${m(x.layWhole, 1)} ms (longest piece ${m(x.wholeSlice, 1)} ms, done in ${m(x.wholeDone, 0)} ms, worst frame ${m(x.wholeWorstFrame, 1)} ms), after 100 cells ${m(x.layChange, 2)} ms, worst frame then ${m(x.changeWorstFrame, 1)} ms`
			)
			continue
		}
		if (x.burning)
			console.log(
				`${''.padEnd(22)} fire: burning ${m(x.burning, 0)} in view ${m(x.burningInView, 0)}, flames ${m(x.flames, 1)} smoke ${m(x.smoke, 1)} embers ${m(x.embers, 1)} lights ${m(x.fireLights, 1)}, fx particles ${m(x.fxParticles, 0)} fx lights ${m(x.fxLights, 1)}, uploads ${m(x.uploads, 1)}/s for ${m(x.stateTold, 1)} cells messages/s`
			)
		console.log(
			`${name.padEnd(22)} ${m(x.frame).padEnd(17)} ${m(x.p95).padEnd(17)} ${m(x.worst, 1).padEnd(17)} ${m(x.over20, 0).padEnd(13)} ${m(x.foliageCpu, 3).padEnd(20)} ${m(x.gpu).padEnd(17)} ${`${f(x.draws?.median, 0)} (${f(x.foliageDraws?.median, 0)})`.padEnd(19)} ${m(x.foliageTris).padEnd(19)} ${f(x.instances?.median, 0).padEnd(10)} ${f(x.inView?.median, 0).padEnd(10)} ${f((x.farInView?.median ?? NaN) * 100, 0)}%`
		)
	}
	// what the foliage adds, still and zoomed out: the phase against the same view without it
	for (const scene of Object.keys(runs))
		for (const [on, off] of [
			['still', 'still-off'],
			['out', 'out-off'],
			['out', 'out-nofar']
		]) {
			const a = cases[`${scene} ${on}`].metrics
			const b = cases[`${scene} ${off}`].metrics
			console.log(
				`${scene} ${on} against ${off}: frame ${f(a.frame.median - b.frame.median)} ms, gpu ${f((a.gpu?.median ?? NaN) - (b.gpu?.median ?? NaN))} ms, foliage triangles ${f(a.foliageTris.median - b.foliageTris.median)}M`
			)
		}
}

/** The CPU bench's numbers (`bench/foliage.bench.ts`), run for them, as `baseline.mjs`'s `medians` */
function cpuBench() {
	const file = join(tmpdir(), `foliage-record-${process.pid}.jsonl`)
	try {
		execFileSync('npx', ['vitest', 'run', '--project', 'bench', 'bench/foliage.bench.ts', '--silent=false'], {
			cwd: bench,
			stdio: 'inherit',
			env: { ...process.env, BENCH_RECORD: file }
		})
		return readRecorded(existsSync(file) ? readFileSync(file, 'utf8') : '')
	} finally {
		rmSync(file, { force: true })
	}
}
const cpu = CPU ? cpuBench() : undefined

if (UPDATE) {
	const kept = existsSync(UPDATE) ? JSON.parse(readFileSync(UPDATE, 'utf8')) : {}
	const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: bench, encoding: 'utf8' }).trim()
	const written = {
		about:
			'Grass and bushes measured (GRASS-PLAN GR2): `npm run frames -w bench -- grass --scene all --update` writes `frames`, `--cpu` the CPU bench into `cpu`; `--compare` judges a run against them. Only worth something on the machine, mode and load they were measured at.',
		...kept,
		...(Object.keys(cases).length && {
			frames: {
				measured: {
					date: new Date().toISOString().slice(0, 10),
					commit,
					machine: `${cpus().length} x ${cpus()[0]?.model ?? 'a CPU'}, Node ${process.version}`,
					renderer,
					mode: `${HEADED ? 'headed' : 'headless'}, ${CAPPED ? 'capped' : 'uncapped'}`,
					viewport: `${WIDTH}x${HEIGHT}`,
					dpr: DPR,
					runs: RUNS,
					seconds: SECONDS
				},
				how: 'Each metric the median of whole runs (a fresh Chromium each, the fog and the AI off, the camera on a fixed path) with the lowest and highest. Compared by compareFrames (scripts/baseline.mjs): a time slower past max(slack, half its spread) with the machine no busier fails; a count (draws, triangles) past its slack fails whatever the load.',
				cases: { ...kept.frames?.cases, ...cases }
			}
		}),
		...(cpu && { cpu: { measured: { date: new Date().toISOString().slice(0, 10), commit }, tolerance: TOLERANCE, medians: baselineOf(cpu).medians } })
	}
	writeFileSync(UPDATE, `${JSON.stringify(written, null, '\t')}\n`)
	console.log(`${UPDATE}: written (${Object.keys(cases).length} cases${cpu ? `, ${Object.keys(cpu).length} CPU numbers` : ''})`)
}
if (COMPARE && !UPDATE) {
	const kept = JSON.parse(readFileSync(COMPARE, 'utf8'))
	let failed = false
	const keptOn = kept.frames?.measured?.renderer
	if (Object.keys(cases).length && keptOn && keptOn !== renderer)
		console.log(`\nGRASS FRAMES: ${COMPARE} was measured on ${keptOn}, this run on ${renderer}: not compared (--webgl, or a baseline of its own)`)
	else if (Object.keys(cases).length) {
		const base = { cases: Object.fromEntries(Object.entries(kept.frames?.cases ?? {}).filter(([name]) => name in cases)) }
		const result = compareFrames(base, { cases }, { metrics: { ...METRICS, ...LAY_METRICS }, minRuns: 3 })
		console.log(`\nGRASS FRAMES against ${COMPARE}\n${result.lines.join('\n')}`)
		failed ||= result.failed
	}
	if (cpu && kept.cpu) {
		const result = compare(kept.cpu, cpu)
		console.log(`\nGRASS CPU against ${COMPARE}\n${result.lines.join('\n')}`)
		failed ||= result.failed
	}
	if (failed) process.exitCode = 1
}
if (flag('json')) writeFileSync(arg('json'), JSON.stringify({ runs, cases, cpu }, null, 2))
warnIfBusy('ending')

/**
 * What a cinematic costs a frame (cinematic plan F1, first version with A2): a cut playing a def of 10 lanes and 200
 * clips a lane (2 000 clips over 100 seconds) on a stage of plain data, against a cut with nothing playing, 1 000
 * frames of a 60th of a second each. Babylon's part (the camera written, the lines drawn) needs a browser and is not
 * in here.
 *
 * Reports milliseconds per frame, and the cost of a seek (every lane scheduled again); and (A4) the same def with a
 * marker every half second, a hooks lane of 200 clips, and hooks on every marker and every clip started; and (E1)
 * the Cinematic panel's work on such a def apart from drawing it: a step of a drag of everything selected (the
 * move, the snap targets, the snap), and a frame of what the panel draws (the ruler's ticks, each lane's items in a view
 * of 20 seconds); and (B1) the camera sampled at a time of a lane of 200 shots, joined straight, by a smooth curve and
 * on a rail along a road of 200 points; and (B4) the screen lane sampled at a time of 200 clips; and (C1) the dialog's
 * queue: 200 lines said into it and taken out again, the cut's and the rules' turn about, and a frame of the box's
 * typewriter asking how much of a line shows; and (E2) the panel's preview: an edit played anew from the playhead (the
 * director making way and the lanes scheduled again), a scrub (a seek, paused), the camera lane alone as E1 scrubbed
 * for the before; and (B2) a frame of following: one unit, a group of 50 kept framed, a handheld camera; and (A5) a ref's query over 500 entities
 * of the screen's (the nearest of a type of the player's to a region), and a clip's condition; and (D2) a frame with 50
 * waits going (on keys, events and conditions), and 100 events heard by them; and (B5) the picture lane sampled at a time of 200 keys; and (E3) the camera's path in the scene of a lane of 200 shots worked
 * out again (as an edit or a drag step does), the key under the pointer found, a drag step of a key, and a field set on
 * 200 items selected; and (E4) the names of a cinematic of 10 lanes and 2 000 clips checked against a map's; and (E5) the lanes the editor knows, asked
 * for as the panel does on every touch of the editor: kept, against made again each time (before). Run with `npm run bench`.
 */
import { it } from 'vitest'
import {
	type CameraPose,
	cameraPoseAt,
	type CinematicHost,
	CinematicPlayer,
	Cut,
	DialogQueue,
	EaseRegistry,
	readCinematic,
	screenAt,
	type ScreenClip
} from '@v12-engine/client'
import { nullCinematicStage, type Stage } from '../../client/src/client/cinematic'
import { BUILT_IN_LANES } from '../../client/src/client/cinematics/lanes/index'
import { rulerTicks, snapTime } from '../../client/src/client/timelineMath'
import { itemsInView, moveSelection, selectAll, setSelected, snapTargets } from '../../editor/src/editor/cinematic'
import { cameraPaths, grabAt, moveKey } from '../../editor/src/editor/cinematicPaths'
import { cinematicProblems } from '../../editor/src/editor/cinematicCatalog'
import { defineLane, LaneRegistry } from '../../client/src/client/cinematics/lanes'
import { EditorLanes } from '../../editor/src/editor/lanes'

const FRAME = 1 / 60
const FRAMES = 1000
const LANES = 10
const CLIPS = 200

/** A def of `LANES` lanes, dialog and units turn about, `CLIPS` clips each half a second apart, and a camera */
function bigDef(hooked = false) {
	const lanes = Array.from({ length: LANES }, (_, l) => ({
		id: `lane${l}`,
		kind: l % 2 ? 'dialog' : 'units',
		items: Array.from({ length: CLIPS }, (_, i) =>
			l % 2 ? { at: i * 0.5, for: 0.4, speaker: 's', text: `line ${i}` } : { at: i * 0.5, unit: 'hero', clip: 'cheer' }
		)
	}))
	lanes.push({
		id: 'camera',
		kind: 'camera',
		items: Array.from({ length: 20 }, (_, i) => ({ at: i * 5, value: { x: i * 10, z: 0, distance: 20, yaw: 0, pitch: 0.8 } })) as never[]
	})
	if (hooked)
		lanes.push({ id: 'hooks', kind: 'hooks', items: Array.from({ length: CLIPS }, (_, i) => ({ at: i * 0.5 + 0.25, hook: 'beat' })) as never[] })
	const markers = hooked ? Array.from({ length: CLIPS }, (_, i) => ({ at: i * 0.5, name: `m${i}` })) : []
	return readCinematic({ id: 'big', lanes, markers })
}

function stage(): Stage {
	let at: CameraPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	return {
		...nullCinematicStage(),
		camera: { pose: () => at, setPose: (next) => (at = next), shake: () => {} },
		named: () => 7,
		where: () => undefined,
		playClip: () => true,
		say: () => () => {}
	}
}

/** Milliseconds a frame of `cut`, over `FRAMES` frames */
function frames(cut: Cut): number {
	const start = performance.now()
	for (let i = 0; i < FRAMES; i++) cut.frame(FRAME)
	return (performance.now() - start) / FRAMES
}

it('a cinematic of 10 lanes and 2 000 clips, a frame', () => {
	const def = bigDef()
	// warm
	for (let i = 0; i < 3; i++) {
		const cut = new Cut(stage())
		void cut.play(def).catch(() => {})
		frames(cut)
		cut.skip()
	}
	const idle = new Cut(stage())
	const nothing = frames(idle)
	const cut = new Cut(stage())
	void cut.play(def).catch(() => {})
	const playing = frames(cut)
	const seeks = 100
	const start = performance.now()
	for (let i = 0; i < seeks; i++) cut.seek((i * 7) % 100)
	const seek = (performance.now() - start) / seeks
	const live = cut.timers.size
	cut.skip()
	// with hooks heard: on every marker, every clip of the dialog and units lanes, and the hooks lane's
	const hookedDef = bigDef(true)
	const hooked = new Cut(stage())
	let heard = 0
	const hear = () => void heard++
	for (const marker of hookedDef.markers) hooked.on(`marker:${marker.name}`, hear)
	for (const name of ['lane:dialog:clip', 'lane:units:clip', 'beat', 'line']) hooked.on(name, hear)
	void hooked.play(hookedDef).catch(() => {})
	const withHooks = frames(hooked)
	hooked.skip()
	process.stdout.write(`cinematic frame with hooks: ${withHooks.toFixed(4)} ms (${heard} heard over ${FRAMES} frames)\n`)
	process.stdout.write(
		`cinematic frame: nothing playing ${nothing.toFixed(4)} ms, ${LANES} lanes × ${CLIPS} clips ${playing.toFixed(4)} ms (${live} timers live); a seek ${seek.toFixed(3)} ms\n`
	)
})

it('the Cinematic panel on a cinematic of 10 lanes and 2 000 clips: a step of a drag, what a view draws', () => {
	const def = bigDef()
	const all = selectAll(def)
	const steps = 200
	let start = performance.now()
	for (let i = 0; i < steps; i++) {
		const targets = snapTargets(def, { except: all, playhead: 3, lanes: BUILT_IN_LANES })
		const dt = snapTime(1 + i * 0.01, targets, 60) - 1
		moveSelection(def, all, dt)
	}
	const drag = (performance.now() - start) / steps
	const one = { items: [{ lane: 'lane1', index: 100 }], markers: [] }
	start = performance.now()
	for (let i = 0; i < steps; i++) {
		const targets = snapTargets(def, { except: one, playhead: 3, lanes: BUILT_IN_LANES })
		moveSelection(def, one, snapTime(50 + i * 0.01, targets, 60) - 50)
	}
	const dragOne = (performance.now() - start) / steps
	start = performance.now()
	let drawn = 0
	for (let i = 0; i < steps; i++) {
		const from = (i * 0.37) % 80
		drawn = rulerTicks(from, from + 20, 60).length
		for (const lane of def.lanes)
			drawn += itemsInView(
				lane.items,
				from,
				from + 20,
				BUILT_IN_LANES.find((each) => each.kind === lane.kind)
			).length
	}
	const view = (performance.now() - start) / steps
	process.stdout.write(
		`cinematic panel: a drag step of all ${all.items.length} items ${drag.toFixed(3)} ms, of one ${dragOne.toFixed(3)} ms; a view of 20 s ${view.toFixed(3)} ms (${drawn} drawn: the ticks and the items in view)\n`
	)
})

it('the camera lane sampled: 200 shots straight, smooth, and on a rail', () => {
	const shots = (path?: string) =>
		Array.from({ length: 200 }, (_, i) => ({
			at: i * 0.5,
			value: { x: (i * 37) % 200, z: (i * 53) % 200, distance: 20 + (i % 7), yaw: i * 0.3, pitch: 0.8, fov: 30 + (i % 5), roll: 0.01 * (i % 3) },
			...(path && { path })
		}))
	const road = Array.from({ length: 200 }, (_, i) => ({ x: i, z: (i * 31) % 50 }))
	const rail = Array.from({ length: 200 }, (_, i) => ({
		at: i * 0.5,
		value: { rail: 'road', from: (i % 10) / 10, to: ((i % 10) + 1) / 10, distance: 15, pitch: 0.7, yaw: 'along' }
	}))
	const samples = 2000
	const measure = (items: unknown[]) => {
		const lane = items as never[]
		for (let i = 0; i < 200; i++) cameraPoseAt(lane, (i * 0.37) % 100, () => undefined, { path: () => road })
		const start = performance.now()
		for (let i = 0; i < samples; i++) cameraPoseAt(lane, (i * 0.37) % 100, () => undefined, { path: () => road })
		return ((performance.now() - start) / samples) * 1000
	}
	process.stdout.write(
		`camera sampled, 200 shots: straight ${measure(shots()).toFixed(1)} µs, smooth ${measure(shots('smooth')).toFixed(1)} µs, on a rail of 200 points ${measure(rail).toFixed(1)} µs\n`
	)
})

it('the screen lane sampled: 200 clips', () => {
	const knobs = ['letterbox', 'fade', 'vignette', 'tint', 'blur', 'overlay', 'flash', 'crop']
	const clips = Array.from({ length: 200 }, (_, i) => {
		const knob = knobs[i % knobs.length]
		const value =
			knob === 'overlay'
				? '#ff0000'
				: knob === 'flash'
					? '#fff'
					: knob === 'crop'
						? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }
						: knob === 'letterbox'
							? 2.39
							: 0.5
		return { at: i * 0.5, for: 3, [knob]: value } as ScreenClip
	})
	const eases = new EaseRegistry()
	const samples = 2000
	for (let i = 0; i < 200; i++) screenAt(clips, (i * 0.37) % 100, eases)
	const start = performance.now()
	for (let i = 0; i < samples; i++) screenAt(clips, (i * 0.37) % 100, eases)
	process.stdout.write(`screen sampled, 200 clips: ${(((performance.now() - start) / samples) * 1000).toFixed(1)} µs\n`)
})

it("the dialog's queue: 200 lines said and taken out, and the typewriter's frame", () => {
	const dialog = new DialogQueue({ show: () => () => {} }, { speakers: () => ({ s: { name: 'S' } }), look: () => ({ typewriter: 40 }) })
	const rounds = 200
	const run = () => {
		const lines = Array.from({ length: 200 }, (_, i) =>
			dialog.say({ speaker: 's', text: `line ${i} of the queue, long enough to type` }, i % 2 ? { from: 'rules', id: i } : {})
		)
		for (const line of lines) line.remove()
	}
	for (let i = 0; i < 20; i++) run()
	const start = performance.now()
	for (let i = 0; i < rounds; i++) run()
	const round = (performance.now() - start) / rounds
	dialog.say({ speaker: 's', text: 'A line being typed out, character after character.' })
	const typed = 100_000
	const t0 = performance.now()
	let n = 0
	for (let i = 0; i < typed; i++) n += dialog.typed()
	const each = ((performance.now() - t0) / typed) * 1e6
	process.stdout.write(`dialog queue: 200 lines said and taken out ${round.toFixed(3)} ms; typed() ${each.toFixed(0)} ns\n`)
	void n
})

it("the Cinematic panel's preview: an edit played anew, a scrub, against the camera lane alone (E1's)", () => {
	const def = bigDef()
	const played = stage()
	const host = {
		stage: played,
		log: { error: () => {}, warn: () => {}, debug: () => {}, info: () => {} },
		entry: () => undefined,
		hold: () => () => {},
		lockInput: () => () => {},
		hideHud: () => () => {},
		frame: () => {},
		camera: { pose: () => played.camera.pose(), setPose: () => {}, easeTo: () => {} },
		held: () => false,
		preload: () => Promise.resolve()
	} as unknown as CinematicHost
	const director = new CinematicPlayer(host)
	// an edit: what was playing makes way, and the def plays anew from the playhead, paused (`CinematicPreview.show`)
	const edit = (at: number) => director.play(def, { startAt: at, skippable: false }).pause()
	for (let i = 0; i < 20; i++) edit((i * 3.7) % 99)
	const edits = 200
	let start = performance.now()
	for (let i = 0; i < edits; i++) edit((i * 3.7) % 99)
	const anew = (performance.now() - start) / edits
	// a scrub: the paused cut sought
	const playing = director.current!
	const seeks = 500
	start = performance.now()
	for (let i = 0; i < seeks; i++) playing.seek((i * 1.3) % 99)
	const seek = (performance.now() - start) / seeks
	// before: E1 sampled the camera lane alone as the playhead moved
	const camera = def.lanes.find((lane) => lane.kind === 'camera')!
	start = performance.now()
	for (let i = 0; i < seeks; i++) cameraPoseAt(camera.items as never, (i * 1.3) % 99, () => undefined)
	const before = (performance.now() - start) / seeks
	director.stopAll()
	process.stdout.write(
		`preview, 10 lanes × 200 clips: an edit played anew ${anew.toFixed(3)} ms; a scrub ${seek.toFixed(3)} ms (E1's camera lane alone ${(before * 1000).toFixed(1)} µs)\n`
	)
})

it('following: a frame of a follow of one unit, of a group of 50 kept framed, and of a handheld camera', () => {
	const where = new Map<number, { x: number; z: number }>()
	for (let i = 0; i < 50; i++) where.set(i + 1, { x: (i % 10) * 3, z: Math.floor(i / 10) * 3 })
	let at: CameraPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const followed: Stage = {
		...nullCinematicStage(),
		camera: { pose: () => at, setPose: (next) => (at = next), shake: () => {} },
		where: (id) => where.get(id),
		playClip: () => false
	}
	const time = (setUp: (cut: Cut) => void) => {
		const cut = new Cut(followed)
		setUp(cut)
		for (let i = 0; i < 200; i++) cut.frame(FRAME)
		const start = performance.now()
		for (let i = 0; i < FRAMES; i++) {
			where.get(1)!.x += 0.05
			cut.frame(FRAME)
		}
		return (performance.now() - start) / FRAMES
	}
	const none = time(() => {})
	const one = time((cut) => cut.follow(1, { lead: 0.5, deadzone: 2 }))
	const group = time((cut) => cut.follow([...where.keys()], { fit: true }))
	const hand = time((cut) => cut.handheld({ amount: 0.4 }))
	process.stdout.write(
		`following, a frame: nothing ${none.toFixed(4)} ms, one unit ${one.toFixed(4)} ms, 50 kept framed ${group.toFixed(4)} ms, handheld ${hand.toFixed(4)} ms\n`
	)
})

it('refs: a query over 500 entities, and a condition', () => {
	const entities = Array.from({ length: 500 }, (_, i) => ({
		id: i + 1,
		type: i % 5 ? 'footman' : 'hero',
		owner: i % 2 ? 1 : 2,
		x: (i * 37) % 128,
		z: (i * 61) % 128,
		mine: i % 2 === 1,
		enemy: i % 2 === 0
	}))
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => undefined,
		playClip: () => false,
		entities: () => entities,
		region: () => ({ x: 64, z: 64 })
	} as unknown as Stage
	const cut = new Cut(stage)
	void cut
		.play(readCinematic({ id: 'q', refs: { hero: { query: { type: 'hero', owner: 'me', nearest: { region: 'gate' } } } }, lanes: [] }))
		.catch(() => {})
	cut.params = { hard: true }
	const n = 2000
	let start = performance.now()
	for (let i = 0; i < n; i++) cut.ref('hero')
	const query = ((performance.now() - start) / n) * 1000
	const clip = { at: 0, when: { all: [{ param: 'hard' }, { not: { param: 'easy' } }] } }
	const lane = { id: 'l', kind: 'dialog', items: [] }
	start = performance.now()
	for (let i = 0; i < n * 10; i++) cut.plays(clip, lane)
	const condition = ((performance.now() - start) / (n * 10)) * 1e6
	process.stdout.write(`refs: a query over 500 entities ${query.toFixed(1)} µs; a clip's condition ${condition.toFixed(0)} ns\n`)
})

it('waits: a frame with 50 waits going, and 100 events heard by them', () => {
	const events = new Set<(event: { type: string; id?: number }) => void>()
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => ({ x: 0, z: 0 }),
		playClip: () => false,
		named: () => 7,
		onInput: () => () => {},
		onEvent: (listener: (event: { type: string }) => void) => (events.add(listener), () => events.delete(listener))
	} as unknown as Stage
	const cut = new Cut(stage)
	for (let i = 0; i < 50; i++) {
		const step =
			i % 3 === 0 ? cut.untilKey('Enter') : i % 3 === 1 ? cut.untilEvent('death', { unit: 'hero' }) : cut.untilWhen({ ref: 'hero', alive: false })
		step.catch(() => {})
	}
	for (let i = 0; i < 100; i++) cut.frame(FRAME)
	let start = performance.now()
	for (let i = 0; i < FRAMES; i++) cut.frame(FRAME)
	const frame = (performance.now() - start) / FRAMES
	start = performance.now()
	for (let i = 0; i < 100; i++) for (const listener of [...events]) listener({ type: 'damage', id: 3 })
	const heard = (performance.now() - start) / 100
	cut.skip()
	process.stdout.write(`waits: a frame with 50 waiting ${frame.toFixed(4)} ms; an event heard by them ${(heard * 1000).toFixed(1)} µs\n`)
})

it('the picture lane sampled: 200 keys', () => {
	let say: Record<string, unknown> = {}
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => undefined,
		playClip: () => false,
		picture: {
			get: () => say,
			set: (state: Record<string, unknown>) => (say = { ...say, ...state }),
			reset: () => (say = {}),
			now: () => ({}),
			finished: () => true
		}
	} as unknown as Stage
	const def = readCinematic({
		id: 'grade',
		lanes: [
			{
				id: 'p',
				kind: 'picture',
				items: Array.from({ length: 200 }, (_, i) => ({
					at: i * 0.5,
					value: { saturation: 1 - (i % 10) / 20, contrast: 1 + (i % 5) / 20, grain: (i % 3) / 10 }
				}))
			}
		]
	})
	const lane = BUILT_IN_LANES.find((each) => each.kind === 'picture')!
	const cut = new Cut(stage)
	const samples = 2000
	for (let i = 0; i < 200; i++) lane.sample!(cut, def.lanes[0].items, (i * 0.37) % 100)
	const start = performance.now()
	for (let i = 0; i < samples; i++) lane.sample!(cut, def.lanes[0].items, (i * 0.37) % 100)
	process.stdout.write(`picture sampled, 200 keys: ${(((performance.now() - start) / samples) * 1000).toFixed(1)} µs\n`)
})

it("the camera's path in the scene: 200 shots, worked out, picked, a key dragged; a field of 200 items set", () => {
	const def = readCinematic({
		id: 'path',
		lanes: [
			{
				id: 'camera',
				kind: 'camera',
				items: Array.from({ length: 200 }, (_, i) => ({
					at: i * 0.5,
					value: { x: 10 + (i % 20) * 4, z: 10 + Math.floor(i / 20) * 8, distance: 30, yaw: 0, pitch: 0.9 },
					path: i % 3 === 0 ? 'bezier' : 'smooth',
					handles: { in: { x: 1, z: 2 } }
				}))
			},
			{ id: 'dialog', kind: 'dialog', items: Array.from({ length: 200 }, (_, i) => ({ at: i * 0.5, speaker: 'a', text: `Line ${i}` })) }
		]
	})
	const context = { view: () => undefined }
	const times = (n: number, run: () => void) => {
		for (let i = 0; i < Math.min(n, 5); i++) run()
		const start = performance.now()
		for (let i = 0; i < n; i++) run()
		return (performance.now() - start) / n
	}
	const worked = times(50, () => cameraPaths(def, context))
	const paths = cameraPaths(def, context)
	const project = (point: { x: number; z: number }) => ({ x: point.x * 10, y: point.z * 10 })
	const picked = times(2000, () => grabAt(paths, project, 455, 333))
	const dragged = times(200, () => cameraPaths(moveKey(def, { lane: 'camera', index: 100 }, { x: 50, z: 50 }).def, context))
	const all = { items: def.lanes[1].items.map((_, index) => ({ lane: 'dialog', index })), markers: [] }
	const set = times(500, () => setSelected(def, all, 'side', 'left'))
	process.stdout.write(
		`camera path of 200 shots (${paths[0].line.length} points): worked out ${worked.toFixed(3)} ms; key under the pointer ${(picked * 1000).toFixed(1)} µs; a drag step ${dragged.toFixed(3)} ms; a field of 200 set ${set.toFixed(3)} ms\n`
	)
}, 60_000)

it("a cinematic's names checked: 10 lanes of 200 clips against a map's", () => {
	const lanes = new LaneRegistry(BUILT_IN_LANES)
	const def = readCinematic({
		id: 'names',
		lanes: Array.from({ length: 10 }, (_, lane) => ({
			id: `units-${lane}`,
			kind: 'units',
			items: Array.from({ length: 200 }, (_, i) => ({ at: i * 0.5, unit: `unit-${(i * 7 + lane) % 300}`, clip: 'walk' }))
		}))
	})
	const names = {
		units: new Set(Array.from({ length: 250 }, (_, i) => `unit-${i}`)),
		regions: new Set<string>(),
		cameras: new Set<string>(),
		paths: new Set<string>(),
		cinematics: new Set<string>()
	}
	for (let i = 0; i < 5; i++) cinematicProblems(def, names, lanes)
	const start = performance.now()
	const runs = 50
	let found = 0
	for (let i = 0; i < runs; i++) found = cinematicProblems(def, names, lanes).length
	process.stdout.write(`names of 2 000 clips checked: ${((performance.now() - start) / runs).toFixed(3)} ms (${found} not on the map)\n`)
}, 60_000)

it('the lanes the editor knows: kept, against made again on every touch', () => {
	const game = Array.from({ length: 4 }, (_, i) => defineLane({ kind: `game.${i}`, name: `Game ${i}` }))
	const view = {
		cinematics: { lanes: game }
	}
	const lanes = new EditorLanes({ view, touch: () => {} } as never)
	const runs = 20_000
	const time = (run: () => unknown) => {
		for (let i = 0; i < 100; i++) run()
		const start = performance.now()
		for (let i = 0; i < runs; i++) run()
		return ((performance.now() - start) / runs) * 1000
	}
	const kept = time(() => lanes.registry())
	const made = time(() => new LaneRegistry([...BUILT_IN_LANES, ...view.cinematics.lanes]))
	process.stdout.write(`the editor's lanes asked for: kept ${kept.toFixed(3)} µs, made again ${made.toFixed(3)} µs\n`)
}, 60_000)

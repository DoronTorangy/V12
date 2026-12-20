/**
 * The lite twin of `cinematicPreview.test.ts`: the Cinematic panel's preview on the editor on the renderer of our own,
 * where the screen (letterbox, fades) and the transitions are the lite client's (`LiteScreenPass`,
 * `LiteTransitionPass` on the renderer's stages, as `lite/index.ts`' `cinematicPasses` makes them; the test renderer
 * here) and the scene is a stand-in: every case of the old file, its setup alone changed
 */
import { describe, expect, it, vi } from 'vitest'
import { createTestRenderer } from '@v12-engine/render/testing'
import { createScreenStages, LiteScreenPass, LiteTransitionPass, ViewTimers } from '#editor/lite/client'
import { type CameraPose, type CinematicPose, CinematicPlayer, EaseRegistry, LaneRegistry, readCinematic, BUILT_IN_LANES } from '@v12-engine/client'
import { GameState } from '@v12-engine/client/common'
import { createRegistry, type GameMap, type Rules, Logger, MAP_NEUTRAL, type Snapshot, directorPack } from '@v12-engine/engine'
import { fixtureGame, fixtureMap } from '@v12-engine/engine/testing'
import { CinematicPreview, type CinematicPreviewHost } from '#editor/editor/cinematicPreview'
import type { CinematicHost } from '@v12-engine/client'

const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/** The fixture game with a director, so that the preview's world takes the cinematic's commands */
const game: Rules = { ...fixtureGame(), packs: [...(fixtureGame().packs ?? []), directorPack()] }
const registry = createRegistry(game)

/**
 * The fixture map with no bases (nobody's start: the world is small), a soldier of player 1 called hero at (10, 40)
 * and a creep of player 2 called foe, far from the camp in the middle: out of the hero's reach, or beside it for a fight
 */
function worldMap(foe: 'far' | 'near' = 'far'): GameMap {
	const map = fixtureMap()
	for (const player of map.players) delete player.start
	let id = 100
	map.objects.push({ id: id++, type: 'soldier', owner: 1, x: 10, z: 40, facing: 0, scale: 1, name: 'hero' })
	const at = foe === 'near' ? { x: 14, z: 44 } : { x: 50, z: 10 }
	map.objects.push({ id: id++, type: 'creep', owner: 2, ...at, facing: 0, scale: 1, name: 'foe' })
	return map
}

/**
 * The editor's stage on the renderer of our own as far as the preview asks of it: the lite client's screen and
 * transitions on the renderer's stages (`lite/index.ts`' `cinematicPasses`, on the test renderer), what is not there
 * said
 */
function liteStage() {
	const renderer = createTestRenderer()
	const canvas = { width: 160, height: 90, clientWidth: 160, clientHeight: 90 }
	const size = () => ({ ...canvas })
	return {
		notYet: () => undefined,
		cinematicPasses(_timers: unknown, heightAt: (x: number, z: number) => number) {
			const timers = new ViewTimers()
			renderer.onFrame((deltaMs) => timers.update(Math.min(deltaMs / 1000, 0.1)))
			const stages = (renderer.post.settings.screen ??= createScreenStages())
			const screen = new LiteScreenPass({ stages, size, picture: (source) => renderer.picture(source) }, timers)
			const transitions = new LiteTransitionPass(
				{
					stages,
					settings: () => renderer.post.settings,
					view: (viewOptions) => renderer.view(viewOptions),
					planes: () => ({ near: renderer.camera.near, far: renderer.camera.far }),
					size,
					project: () => undefined
				},
				heightAt
			)
			return { screen: screen as never, transitions: transitions as never }
		}
	}
}

/**
 * An editor of plain data: its camera's pose, the units placed on its map, its kit's calls written down, what is drawn
 * of a world (a real `GameState`, as the editor's drawing keeps one). The map is the fixture's where asked (`world`),
 * so that a world can be made of it; else a few plain objects no world is made of
 */
function editor(view: Record<string, unknown> = {}, hooks?: () => boolean, options: { world?: boolean; foe?: 'far' | 'near' } = {}) {
	let at: CinematicPose = pose(0)
	const calls: string[] = []
	const said: string[] = []
	const camera = {
		held: false,
		camera: null,
		pose: () => at,
		setPose: (next: CinematicPose) => void (at = next),
		easeTo: vi.fn()
	}
	const kit = {
		timers: { tween: () => 0, after: () => 0, cancel: () => {}, update: () => {} },
		playClip: (id: number, clip: string) => (calls.push(`clip ${id} ${clip}`), true),
		releaseClip: (id: number) => calls.push(`release ${id}`),
		hide: (id: number, hidden: boolean) => calls.push(`hide ${id} ${hidden}`),
		tint: (id: number, color: unknown) => calls.push(`tint ${id} ${color === null ? 'off' : 'on'}`),
		ink: () => {},
		flash: (id: number) => calls.push(`flash ${id}`),
		fx: { play: () => undefined },
		// no models are drawn here: no blow is told, and no clip has a swing
		onMark: () => () => {},
		swing: () => undefined
	}
	const state = new GameState(registry, MAP_NEUTRAL, -1)
	const drawing = {
		renderer: { kit },
		state,
		worldShown: false,
		showWorld(on: boolean) {
			this.worldShown = on
			if (!on) state.entities.clear()
		},
		showSnapshot(snapshot: Snapshot) {
			if (this.worldShown) state.apply(snapshot)
		},
		setAlpha() {}
	}
	// where a unit stands: the world's where one is drawn, else the seven of the plain map, as the editor's state has it
	const realGet = state.get.bind(state)
	Object.assign(state, { get: (id: number) => (drawing.worldShown ? realGet(id) : id === 7 ? { pos: { x: 3, z: 4 } } : undefined) })
	const map = options.world
		? worldMap(options.foe)
		: {
				cameras: [{ id: 1, name: 'gate', ...pose(50) }],
				paths: [],
				players: [{ id: 1 }],
				objects: [
					{ id: 7, type: 'soldier', owner: 1, x: 3, z: 4, name: 'hero' },
					{ id: 8, type: 'grunt', owner: 2, x: 9, z: 9 }
				]
			}
	const fake = {
		// (the editor on the renderer of our own: a stand-in for the scene, the stage's screen and transitions)
		scene: { animationTimeScale: 1 },
		stage: liteStage(),
		camera,
		drawing,
		map,
		doc: { version: 1, terrain: { heightAt: () => 0 } },
		options: { rules: game, view: { units: { looks: {} }, ...view } },
		data: { asData: () => ({}) },
		pack: {},
		view: {
			cinematics: { speakers: { hero: { name: 'Aldric' } } },
			units: { looks: {} },
			...view
		},
		assets: { textureUrl: (path: string) => path },
		registry,
		keys: { key: () => 'Enter' },
		say: (text: string) => said.push(text),
		redraw: () => {}
	} as unknown as CinematicPreviewHost
	const lanes = new LaneRegistry(BUILT_IN_LANES)
	const preview = new CinematicPreview(fake, { lanes: () => lanes, eases: () => new EaseRegistry(), hooks })
	return { preview, camera, at: () => at, calls, said, drawing, state }
}

const def = readCinematic({
	id: 'td.intro',
	lanes: [
		{
			id: 'camera',
			kind: 'camera',
			items: [
				{ at: 0, value: pose(0) },
				{ at: 4, value: pose(40) }
			]
		},
		{ id: 'screen', kind: 'screen', items: [{ at: 1, for: 2, letterbox: 2.39, in: 0, out: 0 }] },
		{ id: 'dialog', kind: 'dialog', items: [{ at: 1, for: 1, speaker: 'hero', text: 'Hold the line.' }] },
		{
			id: 'units',
			kind: 'units',
			items: [
				{ at: 2, for: 1, unit: 'hero', clip: 'cheer' },
				{ at: 2.5, unit: 'hero', order: 'move', to: { x: 0, z: 0 } }
			]
		}
	]
})

/** Frames of a 60th of a second, with the promises between them let go */
async function frames(preview: CinematicPreview, seconds: number): Promise<number> {
	let count = 0
	for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
		count++
		if (preview.frame(1 / 60)) return count
		await Promise.resolve()
	}
	return count
}

describe('(cinematicPreview.test.ts, lite) the preview of a cinematic in the editor', () => {
	it("runs the hooks of the game's entry where the panel says, and only then", async () => {
		const heard: string[] = []
		const entry = { def, hooks: { start: () => void heard.push('start'), 'lane:dialog:start': () => void heard.push('line') } }
		const view = { cinematics: { speakers: { hero: { name: 'Aldric' } }, defs: { 'td.intro': entry } } }
		const off = editor(view).preview
		off.show(def, 0)
		await off.settled()
		off.play()
		await frames(off, 1.5)
		off.dispose()
		expect(heard).toEqual([])
		let on = true
		const ran = editor(view, () => on).preview
		ran.show(def, 0)
		await ran.settled()
		ran.play()
		await frames(ran, 1.5)
		ran.dispose()
		expect(heard).toEqual(['start', 'line'])
		on = false
	})

	it('says a cinematic plays in the view while one does, and not once it is paused, over or taken off', async () => {
		// (first of the file: what the others leave playing, not taken off, is playing for the page's static too)
		const { preview } = editor()
		expect(CinematicPreview.playing()).toBe(false)
		preview.show(def, 0)
		await preview.settled()
		// shown, paused: nothing plays yet
		expect(CinematicPreview.playing()).toBe(false)
		preview.play()
		expect(CinematicPreview.playing()).toBe(true)
		preview.pause()
		expect(CinematicPreview.playing()).toBe(false)
		preview.play()
		expect(CinematicPreview.playing()).toBe(true)
		preview.dispose()
		expect(CinematicPreview.playing()).toBe(false)
	})

	it('scrubbing puts the camera, the screen and the line said where the cinematic has them, paused', async () => {
		const { preview, at } = editor()
		preview.show(def, 0)
		await preview.settled()
		expect(preview.running()).toBe(false)
		preview.seek(2)
		expect(at().x).toBeCloseTo(20)
		expect(preview.screen.state.bars.kind).toBe('letterbox')
		preview.seek(1.5)
		await Promise.resolve()
		expect(preview.ui.line()?.text).toBe('Hold the line.')
		expect(preview.ui.line()?.speaker).toBe('Aldric')
		// backwards is free: before the line, none; before the bars, none
		preview.seek(0.5)
		await Promise.resolve()
		expect(preview.ui.line()).toBeNull()
		expect(preview.screen.state.bars.kind).toBe('none')
		expect(at().x).toBeCloseTo(5)
		// paused, frames move nothing
		await preview.settled()
		await frames(preview, 1)
		expect(preview.time).toBeCloseTo(0.5)
	})

	it('plays to a hair before its end, and at 2× in half the frames', async () => {
		const one = editor()
		one.preview.show(def, 0)
		await one.preview.settled()
		one.preview.play()
		expect(one.camera.held).toBe(true)
		const atOne = await frames(one.preview, 10)
		expect(one.preview.running()).toBe(false)
		expect(one.camera.held).toBe(false)
		expect(one.at().x).toBeCloseTo(40)
		expect(one.preview.time).toBeCloseTo(4, 3)
		const two = editor()
		two.preview.setRate(2)
		two.preview.show(def, 0)
		await two.preview.settled()
		two.preview.play()
		const atTwo = await frames(two.preview, 10)
		expect(Math.abs(atTwo - atOne / 2)).toBeLessThanOrEqual(1)
		// played again from the end, it starts over
		two.preview.play()
		expect(two.preview.time).toBe(0)
	})

	it('loops between its in and out points', async () => {
		const { preview } = editor()
		preview.show(def, 0)
		await preview.settled()
		preview.setLoop({ from: 1, to: 2 })
		preview.play()
		// outside the loop, play starts at its in point
		expect(preview.time).toBe(1)
		await preview.settled()
		await frames(preview, 2.5)
		expect(preview.running()).toBe(true)
		expect(preview.time).toBeGreaterThanOrEqual(1)
		expect(preview.time).toBeLessThan(2)
		preview.setLoop(null)
		await preview.settled()
		await frames(preview, 4)
		expect(preview.running()).toBe(false)
	})

	it('an edit plays it anew from where it is, still playing', async () => {
		const { preview, at } = editor()
		preview.show(def, 0)
		await preview.settled()
		preview.play()
		await frames(preview, 1)
		const moved = readCinematic({
			...def,
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: pose(100) },
						{ at: 4, value: pose(140) }
					]
				}
			]
		})
		preview.show(moved, preview.time)
		expect(preview.running()).toBe(true)
		expect(preview.time).toBeCloseTo(1, 1)
		await preview.settled()
		await frames(preview, 1 / 30)
		expect(at().x).toBeGreaterThan(100)
	})

	it('plays the clips of units placed on the map by their names; a map no world can be made of is said once, and its orders go nowhere', async () => {
		const { preview, calls, said, drawing } = editor()
		preview.show(def, 0)
		await preview.settled()
		preview.play()
		await frames(preview, 3)
		expect(calls).toContain('clip 7 cheer')
		expect(said.filter((text) => text.startsWith('The preview has no world'))).toHaveLength(1)
		expect(drawing.worldShown).toBe(false)
		expect(preview.stage.world).toBeNull()
		// the stage knows the units of the map, and where they stand
		expect(preview.stage.named?.('hero')).toBe(7)
		expect(preview.stage.units?.('enemy')).toEqual([8])
		expect(preview.stage.where(7)).toEqual({ x: 3, z: 4 })
	})

	it('stands still on a line that waits until it is moved on', async () => {
		const { preview } = editor()
		const waiting = readCinematic({
			id: 'wait',
			lanes: [{ id: 'dialog', kind: 'dialog', items: [{ at: 0.5, for: 0.5, speaker: 'hero', text: 'Ready?', waits: true }] }],
			length: 3
		})
		preview.show(waiting, 0)
		await preview.settled()
		preview.play()
		await frames(preview, 2)
		expect(preview.held).toBe(true)
		expect(preview.time).toBeCloseTo(1, 1)
		expect(preview.next()).toBe(true)
		await Promise.resolve()
		await frames(preview, 0.5)
		expect(preview.held).toBe(false)
		expect(preview.time).toBeGreaterThan(1.3)
	})

	it('taken off, leaves nothing: no line, no bars, the lens eased back', async () => {
		const { preview, camera } = editor()
		preview.show(def, 0)
		await preview.settled()
		preview.seek(1.5)
		await Promise.resolve()
		expect(preview.ui.line()).not.toBeNull()
		preview.stop()
		await Promise.resolve()
		expect(preview.ui.line()).toBeNull()
		expect(preview.screen.state.bars.kind).toBe('none')
		expect(camera.easeTo).toHaveBeenCalled()
		expect(preview.cut).toBeUndefined()
	})
})

describe('(cinematicPreview.test.ts, lite) the preview’s world (CN3)', () => {
	/** The hero walks east 12 cells from 2 s; the foe is killed in a fight from 5 s */
	const walk = readCinematic({
		id: 'walk',
		lanes: [
			{
				id: 'units',
				kind: 'units',
				items: [{ at: 2, unit: 'hero', order: 'move', to: { x: 22, z: 40 } }]
			}
		],
		length: 8
	})

	it('runs a world of the map, drawn in the place of its objects: an order moves the unit, and the waits read it', async () => {
		const { preview, drawing, said } = editor({}, undefined, { world: true })
		preview.show(walk, 0)
		expect(preview.catchingUp).toBe(true)
		await preview.settled()
		expect(said).toEqual([])
		expect(drawing.worldShown).toBe(true)
		// the units are the world's, by their own ids, found by the names the map gave them
		const hero = preview.stage.named!('hero')!
		const foe = preview.stage.named!('foe')!
		expect(hero).toBeDefined()
		expect(foe).toBeDefined()
		expect(preview.stage.units!('me')).toContain(hero)
		expect(preview.stage.units!('enemy')).toContain(foe)
		const start = preview.stage.where(hero)!
		expect(start).toEqual({ x: 10, z: 40 })
		expect(preview.stage.world).not.toBeNull()
		expect(preview.stage.world!.unit(hero)).toEqual({ x: 10, z: 40, busy: false })
		// paused at the playhead: the world stands
		await frames(preview, 1)
		expect(preview.stage.where(hero)).toEqual(start)
		// played: the order lands, the world ticks with the clock, the unit walks
		preview.play()
		await frames(preview, 3.1)
		expect(preview.time).toBeCloseTo(3.1, 2)
		const after = preview.stage.where(hero)!
		expect(after.x).toBeGreaterThan(start.x + 2)
		expect(preview.stage.world!.unit(hero)!.busy).toBe(true)
		expect(preview.stage.world!.seconds()).toBeCloseTo(3.1, 1)
		// a checkpoint a tick after every whole second
		expect(preview.world.saved.map((each) => Math.floor(each.at))).toEqual([1, 2, 3])
		preview.dispose()
		expect(drawing.worldShown).toBe(false)
	})

	it('a scrub back puts the unit back, and a scrub on runs the world again from the nearest checkpoint to the same spot', async () => {
		const { preview } = editor({}, undefined, { world: true })
		preview.show(walk, 0)
		await preview.settled()
		const hero = preview.stage.named!('hero')!
		preview.play()
		await frames(preview, 2.5)
		const atHalf = { ...preview.stage.where(hero)! }
		await frames(preview, 1)
		const atLater = { ...preview.stage.where(hero)! }
		expect(atLater.x).toBeGreaterThan(atHalf.x)
		preview.pause()
		// back to the start: the world is made anew, the unit where the map has it
		preview.seek(0)
		expect(preview.time).toBe(0)
		await preview.settled()
		expect(preview.stage.named!('hero')).toBeDefined()
		expect(preview.stage.where(preview.stage.named!('hero')!)).toEqual({ x: 10, z: 40 })
		expect(preview.stage.world!.seconds()).toBe(0)
		// on to 2.5 s: from the checkpoint after 2 s, run on, the unit where it was when played there
		preview.seek(2.5)
		await preview.settled()
		expect(preview.time).toBeCloseTo(2.5, 6)
		const again = preview.stage.where(preview.stage.named!('hero')!)!
		expect(again.x).toBeCloseTo(atHalf.x, 3)
		expect(again.z).toBeCloseTo(atHalf.z, 3)
		expect(preview.stage.world!.seconds()).toBeCloseTo(2.5, 1)
		// and on to 3.5 from there, as played
		preview.seek(3.5)
		await preview.settled()
		const later = preview.stage.where(preview.stage.named!('hero')!)!
		expect(later.x).toBeCloseTo(atLater.x, 3)
		// a little on: the world runs on from where it stands (no checkpoint is nearer), the soldier's 4 cells a second
		preview.seek(3.7)
		await preview.settled()
		const little = preview.stage.where(preview.stage.named!('hero')!)!
		expect(little.x - later.x).toBeCloseTo(0.8, 1)
		expect(preview.stage.world!.seconds()).toBeCloseTo(3.7, 1)
		preview.dispose()
	})

	it('leaves the view alone while the world catches up: a scrub shows the shot at once, and where it is flown after is kept', async () => {
		const { preview, camera, at } = editor({}, undefined, { world: true })
		const shot = readCinematic({
			...walk,
			lanes: [
				...walk.lanes,
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: pose(0) },
						{ at: 4, value: pose(40) }
					]
				}
			]
		})
		preview.show(shot, 0)
		await preview.settled()
		preview.seek(2)
		expect(at().x).toBeCloseTo(20)
		// flown away before the world has caught up: the catching up (the cinematic run again from the start) does not fly it back
		camera.setPose(pose(99))
		await preview.settled()
		expect(at().x).toBe(99)
		expect(preview.stage.world!.seconds()).toBeCloseTo(2, 1)
		preview.dispose()
	})

	it('the same cinematic on the same map gives the same world twice', async () => {
		const run = async () => {
			const { preview } = editor({}, undefined, { world: true })
			preview.show(walk, 0)
			await preview.settled()
			const hero = preview.stage.named!('hero')!
			preview.play()
			await frames(preview, 3.2)
			const spot = { ...preview.stage.where(hero)! }
			preview.dispose()
			return spot
		}
		expect(await run()).toEqual(await run())
	})

	it('a fight is staged in the world: the target is killed on its seconds, the attacker stands', async () => {
		const { preview, calls } = editor({}, undefined, { world: true, foe: 'near' })
		const fight = readCinematic({
			id: 'duel',
			lanes: [{ id: 'units', kind: 'units', items: [{ at: 0.5, for: 3, unit: 'hero', fight: { target: 'foe', outcome: 'kill', seconds: 2 } }] }],
			length: 5
		})
		preview.show(fight, 0)
		await preview.settled()
		const hero = preview.stage.named!('hero')!
		const foe = preview.stage.named!('foe')!
		preview.play()
		await frames(preview, 4)
		// no model is drawn here, so no blow is told: the seconds are the blow, and the foe flashes as it falls
		expect(preview.stage.where(foe)).toBeUndefined()
		expect(preview.stage.world!.unit(foe)).toBeUndefined()
		expect(preview.stage.where(hero)).toBeDefined()
		expect(calls).toContain(`flash ${foe}`)
		preview.dispose()
	})

	it('an edit of the map makes the world anew', async () => {
		const { preview, drawing } = editor({}, undefined, { world: true })
		preview.show(walk, 0)
		await preview.settled()
		preview.play()
		await frames(preview, 2.6)
		const hero = preview.stage.named!('hero')!
		expect(preview.stage.world!.unit(hero)!.busy).toBe(true)
		const before = preview.world.saved.length
		expect(before).toBeGreaterThan(0)
		// the map changed under it (its version): the world is of the map as it is now, run again to the playhead
		;(preview as unknown as { editor: { doc: { version: number } } }).editor.doc.version++
		await frames(preview, 1 / 30)
		expect(preview.catchingUp).toBe(true)
		await preview.settled()
		expect(preview.time).toBeGreaterThan(2.5)
		expect(drawing.worldShown).toBe(true)
		expect(preview.stage.world!.unit(preview.stage.named!('hero')!)!.busy).toBe(true)
		preview.dispose()
	})
})

describe('(cinematicPreview.test.ts, lite) the preview and the view’s entry of a cinematic', () => {
	it('takes the entry’s parts of interface, never its hooks (the game’s code)', async () => {
		const title = { mount: () => {} }
		const heard: string[] = []
		const { preview } = editor({
			cinematics: { defs: { 'td.intro': { def, ui: { title }, hooks: { start: () => void heard.push('start') } } } }
		})
		preview.show(def, 0, {})
		const playing = preview.director.current!
		expect(playing.cut.uiParts.get('title')).toBe(title)
		expect(heard).toEqual([])
		preview.dispose()
	})
})

describe('(cinematicPreview.test.ts, lite) the director and a def of the view’s', () => {
	it('gives a def played as data the hooks of the view’s entry of its id', async () => {
		const heard: string[] = []
		const entry = { def: readCinematic({ id: 'td.intro', lanes: [], length: 0.1 }), hooks: { start: () => void heard.push('start') } }
		const host = {
			stage: { camera: { pose: () => pose(0), setPose: () => {} }, where: () => undefined, playClip: () => false },
			log: new Logger({ level: 'error' }),
			entry: (id: string) => (id === 'td.intro' ? entry : undefined),
			hold: () => () => {},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: () => {},
			camera: { pose: () => pose(0), setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: () => Promise.resolve()
		} as unknown as CinematicHost
		const player = new CinematicPlayer(host)
		// the editor's version of it, not the view's
		const edited = readCinematic({ id: 'td.intro', lanes: [], length: 0.2 })
		player.play(edited)
		expect(heard).toEqual(['start'])
		player.play(readCinematic({ id: 'other', lanes: [], length: 0.2 }))
		expect(heard).toEqual(['start'])
	})
})

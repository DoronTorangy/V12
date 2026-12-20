/**
 * The lite twins of `motionLooks.dom.test.ts`, `likeness.dom.test.ts`, `syncRefresh.dom.test.ts` and
 * `ownLooks.test.ts`: the units' view on the renderer of our own (`lite/units/UnitsView`, its marks `lite/units/marks`),
 * fed by a session as the client's `EntityRenderer` is, drawn by the test renderer (`@v12-engine/render/testing`).
 *
 * How a building going up stands, as its look says (grown, as it will, the game's way) and last as the game's code
 * poses it; a unit drawn as another is (`looksLike`) in the colour of the other's owner and at its size, its own type
 * to the rules; what the look is asked as snapshots come in; the rally flag and the buff's ball as data. What lite
 * does not do of these old files is `it.todo` here.
 */
import { illusion, LocalSession, underConstruction, type UnitTypeDef, type World } from '@v12-engine/engine'
import { fixtureGame, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestBatch, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import { polymorphsOfView, visualsOf } from '#client/lite/client/modelUnits'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitMarks } from '#client/lite/units/marks'
import { PART_SHADOWS, UnitParts } from '#client/lite/units/parts'
import { UnitsView, type UnitsOptions } from '#client/lite/units/UnitsView'
import { LITE_SPELL_STYLES } from '#client/lite/spells/index'
import { presetWeather } from '#client/client/weather'
import { ENEMY, flatTerrain, PLAYER, run } from './helpers'

const STEP = 1 / 20

/** A world of the fixture game (with more types), a session, the screen's state and the units' view on the test renderer */
async function stage(looks: Record<string, UnitVisual>, options: { units?: UnitTypeDef[]; visualOf?: UnitsOptions['visualOf'] } = {}) {
	const game = fixtureGame()
	const world: World = await engineWorld({ ...game, units: [...game.units, ...(options.units ?? [])] }, { terrain: flatTerrain(32) })
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [16, 30, -4], target: [16, 0, 16] })
	const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: options.visualOf ?? ((entity) => looks[entity.def.id]) })
	/** Plays `seconds`: a sync for each snapshot, a frame of the view and of the renderer */
	const play = (seconds: number) => {
		for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
			for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
			units.frame(1, STEP)
			renderer.frame(STEP * 1000)
		}
	}
	return { world, session, state, renderer, units, play }
}

/** Every copy of the units' parts there is now: where it stands, how big along x, y and z, and its colour */
function partCopies(renderer: TestRenderer, flags?: (flags: string) => boolean) {
	return renderer
		.live((batch) => batch.material.kind.name === 'unit parts' && (!flags || flags(batch.material.flags)))
		.flatMap((batch) => copiesOf(batch))
}

/** The colour laid over the copy of the units' parts that stands at `x`, and how much of it */
function overAt(renderer: TestRenderer, x: number) {
	for (const batch of renderer.live((each) => each.material.kind.name === 'unit parts')) {
		const floats = batch.material.kind.copyFloats(batch.material.flags)
		for (let i = 0; i < batch.count; i++)
			if (Math.abs(batch.matrices[i * 16 + 12] - x) < 0.5) return Array.from(batch.extra!.subarray(i * floats + 4, i * floats + 8)).map((value) => Math.round(value * 100) / 100)
	}
}

function copiesOf(batch: TestBatch) {
	const floats = batch.material.kind.copyFloats(batch.material.flags)
	return Array.from({ length: batch.count }, (_, i) => {
		const m = batch.matrices.subarray(i * 16, i * 16 + 16)
		return {
			batch,
			position: [m[12], m[13], m[14]],
			scaling: [Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])],
			colour: Array.from(batch.extra!.subarray(i * floats, i * floats + 3)).map((value) => Math.round(value * 100) / 100)
		}
	})
}

describe('how a building going up shows (motionLooks.dom.test.ts)', () => {
	/** A supply half built, drawn with a motion of this look: how it stands as the game's code is handed it, last */
	async function halfBuilt(motion?: UnitVisual['motion']) {
		const placed: { sy: number; y: number }[] = []
		const supply: UnitVisual = {
			height: 2,
			shapes: [{ shape: 'box', size: [2, 2, 2], offset: [0, 1, 0], color: 'team' }],
			...(motion && { motion }),
			pose: (_entity, place) => void placed.push({ sy: place.sy, y: place.y })
		}
		const { world, play } = await stage({ supply })
		const building = world.spawn('supply', PLAYER, { x: 10, z: 10 }, { underConstruction: true })
		underConstruction(building)!.progress = 0.5
		run(world, 1 / 30)
		play(STEP)
		return { ...placed.at(-1)!, ground: world.terrain.heightAt(10, 10) }
	}

	it('grows out of the ground where its look says nothing, and is placed last by the game’s code', async () => {
		const grown = await halfBuilt()
		expect(grown.sy).toBeCloseTo(0.2 + 0.8 * 0.5, 1)
	})

	it('stands as it will, or goes up the game’s way', async () => {
		expect((await halfBuilt({ construction: 'none' })).sy).toBeCloseTo(1)
		const risen = await halfBuilt({ construction: (progress, place) => void (place.y -= (1 - progress) * 2) })
		expect(risen.sy).toBeCloseTo(1)
		expect(risen.y).toBeLessThan(risen.ground)
	})
})

describe('a unit drawn as another is (likeness.dom.test.ts)', () => {
	const soul: UnitTypeDef = { id: 'soul', name: 'Soul', kind: 'unit', radius: 0.4, stats: { health: 10 }, sight: 12 }
	const soldierLook: UnitVisual = { height: 2, shapes: [{ shape: 'box', size: [1, 2, 1], offset: [0, 1, 0], color: 'team' }] }
	const soulLook: UnitVisual = { height: 1, shapes: [{ shape: 'box', size: [0.3, 0.3, 0.3], offset: [0, 0.2, 0], color: [0.5, 0.5, 0.5] }] }

	it('is in the colour of the fallen’s owner and at its size, and is its own type to the rules', async () => {
		// (drawn with the soldier's look here as the old view chose it: which look the lite client picks is the todo below)
		const { world, renderer, play } = await stage({ soldier: soldierLook, soul: soldierLook }, { units: [soul] })
		const fallen = world.spawn('soldier', ENEMY, { x: 10, z: 20 }, { scale: 1.5 })
		const made = world.spawn('soul', world.neutral, { x: 22, z: 20 }, { looksLike: fallen })
		play(0.3)
		expect(made.def.id).toBe('soul')
		const at = (x: number) => partCopies(renderer).find((copy) => Math.abs(copy.position[0] - x) < 0.5)!
		// the enemy's colour (the fixture's red), not the neutral's
		expect(at(22).colour).toEqual([1, 0, 0])
		expect(at(22).colour).toEqual(at(10).colour)
		// at the fallen's size
		expect(at(22).scaling[1]).toBeCloseTo(at(10).scaling[1], 5)
		expect(at(22).scaling[1]).toBeGreaterThan(2 * 1.2)
	})

	it('is drawn by its own type when it is no likeness', async () => {
		const { world, renderer, play } = await stage({}, { units: [soul], visualOf: visualsOf({ soldier: soldierLook, soul: soulLook }) })
		world.spawn('soul', world.neutral, { x: 20, z: 20 })
		play(0.3)
		const [copy] = partCopies(renderer)
		expect(copy.scaling[0]).toBeCloseTo(0.3)
		expect(copy.colour).toEqual([0.5, 0.5, 0.5])
	})

	it('has the look of the fallen (the lite client’s visualsOf picks by the likeness, the client’s typeDrawnAs)', async () => {
		const { world, renderer, play } = await stage({}, { units: [soul], visualOf: visualsOf({ soldier: soldierLook, soul: soulLook }) })
		const fallen = world.spawn('soldier', ENEMY, { x: 10, z: 20 })
		world.spawn('soul', world.neutral, { x: 22, z: 20 }, { looksLike: fallen })
		play(0.3)
		const at = (x: number) => partCopies(renderer).find((copy) => Math.abs(copy.position[0] - x) < 0.5)!
		// the soldier's box, a metre wide, in the fallen's owner's colour: not the soul's small grey one
		expect(at(22).scaling[0]).toBeCloseTo(at(10).scaling[0], 5)
		expect(at(22).scaling[0]).toBeGreaterThan(0.9)
		expect(at(22).colour).toEqual(at(10).colour)
	})

	it('has the look of the type a buff it carries draws it as (a polymorph, AbilityLook.drawnAs)', () => {
		const looks = { soldier: soldierLook, soul: soulLook }
		const visualOf = visualsOf(looks, polymorphsOfView({ fx: { abilities: { looks: { hex: { drawnAs: 'soul' }, none: { drawnAs: 'ghost' } } } } } as never, looks))
		const entity = (buffs: string[]) => ({ id: 1, def: { id: 'soldier' }, state: { buffs }, likeness: undefined }) as never
		expect(visualOf(entity([]))).toBe(soldierLook)
		expect(visualOf(entity(['hex']))).toBe(soulLook)
		// (a type no look is given for draws no polymorph)
		expect(visualOf(entity(['none']))).toBe(soldierLook)
	})
})

describe('what the looks are asked as snapshots come in (syncRefresh.dom.test.ts)', () => {
	it('is asked again for what changed, and not for the very same snapshot again', async () => {
		let looksRead = 0
		const box: UnitVisual = { height: 1, shapes: [{ shape: 'box', size: [1, 1, 1], offset: [0, 0.5, 0], color: [0.5, 0.5, 0.5] }] }
		// decides from its state alone: its model is asked for by reading its looks (the lite client's `visualsOf`)
		const archer = {
			...box,
			get looks() {
				looksRead++
				return undefined
			}
		} as UnitVisual
		const { world, session, state, units } = await stage({}, { visualOf: visualsOf({ soldier: box, archer }) })
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const shooter = world.spawn('archer', PLAYER, { x: 14, z: 10 })
		const first = session.snapshot()
		units.sync(state.apply(first))
		looksRead = 0

		// the very same snapshot again: nothing changed, nothing asked
		const same = state.apply(first)
		expect(same.changed).toEqual([])
		units.sync(same)
		expect(looksRead).toBe(0)

		// a snapshot with the archer in a state of its own
		shooter.health -= 1
		const moved = state.apply(session.snapshot())
		expect(moved.changed.length).toBeGreaterThan(0)
		units.sync(moved)
		expect(looksRead).toBeGreaterThan(0)
	})

	it('asks every time a visual that decides in code (its tint, its model), and lays the tint it decides', async () => {
		let tints = 0
		let models = 0
		let colour: [number, number, number] | undefined = [0, 0, 1]
		const box: UnitVisual = { height: 1, shapes: [{ shape: 'box', size: [1, 1, 1], offset: [0, 0.5, 0], color: [0.5, 0.5, 0.5] }] }
		const looks: Record<string, UnitVisual> = {
			soldier: { ...box, tintFor: () => (tints++, colour) },
			archer: { ...box, modelFor: () => void models++ }
		}
		const { world, session, state, units, renderer } = await stage(looks, { units: [] })
		// (with models to ask for: a renderer's assets that are never read here)
		const withModels = new UnitsView(renderer, { ground: session.terrain, state, visualOf: (entity) => looks[entity.def.id], assets: { modelUrl: (src) => src } })
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.spawn('archer', PLAYER, { x: 14, z: 10 })
		const first = session.snapshot()
		const changes = state.apply(first)
		units.sync(changes)
		withModels.sync(changes)
		tints = models = 0

		// the very same snapshot again: nothing changed, the code asked all the same
		const same = state.apply(first)
		expect(same.changed).toEqual([])
		units.sync(same)
		withModels.sync(same)
		expect(tints).toBe(2)
		expect(models).toBeGreaterThan(0)

		// the colour it decides laid over it, and taken off when it decides none
		const over = () => {
			units.frame(1, STEP)
			renderer.frame(STEP * 1000)
			return overAt(renderer, 10)
		}
		withModels.dispose()
		expect(over()).toEqual([0, 0, 1, 0.45])
		colour = undefined
		units.sync(state.apply(first))
		expect(over()).toEqual([0, 0, 0, 0])
	})

	it('lays its look’s colour over an illusion (pale blue where it says none, none for false)', async () => {
		const box: UnitVisual = { height: 1, shapes: [{ shape: 'box', size: [1, 1, 1], offset: [0, 0.5, 0], color: [0.5, 0.5, 0.5] }] }
		const { world, renderer, play } = await stage({ soldier: box, archer: { ...box, illusion: [1, 0, 0] }, worker: { ...box, illusion: false } })
		for (const [type, x] of [['soldier', 8], ['archer', 12], ['worker', 16], ['soldier', 20]] as const) {
			const made = world.spawn(type, PLAYER, { x, z: 10 })
			if (x !== 20) made.set(illusion, { of: 0, dealt: 1 / 3, taken: 2 })
		}
		play(0.2)
		expect(overAt(renderer, 8)).toEqual([0.45, 0.65, 1, 0.45])
		expect(overAt(renderer, 12)).toEqual([1, 0, 0, 0.45])
		expect(overAt(renderer, 16)).toEqual([0, 0, 0, 0])
		expect(overAt(renderer, 20)).toEqual([0, 0, 0, 0])
	})
})

describe('the looks the client drew by itself (ownLooks.test.ts)', () => {
	/** The marks of a building of the player's, selected, with its rally point set; the copies of the marks' batches */
	function marks(visual: Record<string, unknown> = {}) {
		const renderer = createTestRenderer()
		const parts = new UnitParts(renderer, 64, PART_SHADOWS)
		const made = new UnitMarks(parts, { heightAt: () => 0 } as never)
		const record = {
			entity: { id: 7 },
			visual: { height: 2, ...visual },
			matrix: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
			carried: { team: [0.2, 0.4, 1] as [number, number, number] }
		}
		const drawn = (variant: string) => {
			parts.flush()
			renderer.frame()
			return partCopies(renderer, (flags) => flags === variant)
		}
		return { renderer, made, record, drawn }
	}

	it('draw no rally flag where the view has none, and the view’s where it has one, put on the rally', () => {
		const plain = marks()
		plain.made.flag(plain.record, { x: 4, z: 5 }, undefined)
		expect(plain.drawn('mark')).toHaveLength(0)
		// (the view's ready-made flag, `presetRallyFlag()`, is `{}` as data here)
		const flagged = marks()
		flagged.made.flag(flagged.record, { x: 4, z: 5 }, {})
		const [pole, cloth] = flagged.drawn('mark').sort((a, b) => a.position[0] - b.position[0])
		expect([pole.position[0], pole.position[2]]).toEqual([4, 5])
		expect(pole.scaling.map((value) => Math.round(value * 100) / 100)).toEqual([0.07, 1.6, 0.07])
		expect(cloth.scaling.map((value) => Math.round(value * 100) / 100)).toEqual([0.6, 0.38, 0.04])
		// the cloth in the owner's colour
		expect(cloth.colour).toEqual([0.2, 0.4, 1])
		expect(flagged.made.stats.flags).toBe(1)
		// not selected: gone
		flagged.made.flag(flagged.record, undefined, {})
		expect(flagged.drawn('mark')).toHaveLength(0)
	})

	it('have presets of what they were: the glow, rain and snow, the eleven styles of abilities', () => {
		const { made, record, drawn } = marks()
		made.marker(record, 'haste', [1, 0, 0], {})
		const [ball] = drawn('unlit mark')
		expect([Math.round(ball.scaling[0] * 100) / 100, ball.position[1]]).toEqual([0.24, 2.25])
		expect(ball.colour).toEqual([1, 0, 0])
		expect(Object.keys(presetWeather())).toEqual(['rain', 'snow'])
		expect(Object.keys(presetWeather(['snow', 'hail']))).toEqual(['snow'])
		expect(Object.keys(LITE_SPELL_STYLES)).toHaveLength(11)
		expect(Object.keys(LITE_SPELL_STYLES)).toEqual(expect.arrayContaining(['ring', 'glow']))
	})

	it('take the flag and the marker as data too: a colour and a size, a building’s own over the view’s, or none (RV64)', () => {
		const viewed = marks()
		viewed.made.flag(viewed.record, { x: 4, z: 5 }, { color: [1, 0, 0], scale: 2 })
		const [, cloth] = viewed.drawn('mark').sort((a, b) => a.position[0] - b.position[0])
		expect(cloth.scaling[0]).toBeCloseTo(0.6 * 2)
		expect(cloth.colour).toEqual([1, 0, 0])
		// a building's own, from its looks: over the view's
		const own = marks({ rallyFlag: { scale: 0.5 } })
		own.made.flag(own.record, { x: 4, z: 5 }, { color: [1, 0, 0], scale: 2 })
		const [, small] = own.drawn('mark').sort((a, b) => a.position[0] - b.position[0])
		expect(small.scaling[0]).toBeCloseTo(0.6 * 0.5)
		// and none for it
		const none = marks({ rallyFlag: false })
		none.made.flag(none.record, { x: 4, z: 5 }, { color: [1, 0, 0], scale: 2 })
		expect(none.drawn('mark')).toHaveLength(0)
		// the marker: three times as big, a cell over the head
		const marker = marks()
		marker.made.marker(marker.record, 'haste', [0, 1, 0], { scale: 3, lift: 1 })
		const [ball] = marker.drawn('unlit mark')
		expect([Math.round(ball.scaling[0] * 100) / 100, ball.position[1]]).toEqual([0.72, 3])
	})
})

describe('a unit’s parts (unitParts.dom.test.ts: what is carried)', () => {
	it('show what the unit carries only while it carries it', async () => {
		const cloth = [0.8, 0.7, 0.5] as const
		const soldier: UnitVisual = {
			height: 2,
			shapes: [
				{ shape: 'cylinder', size: [0.5, 0.9, 0.5], offset: [0, 0.6, 0], color: [...cloth] },
				{ shape: 'box', size: [0.3, 0.3, 0.2], offset: [0, 0.85, -0.3], color: [1, 1, 1], carrying: 'gold' }
			]
		}
		const { world, state, renderer, play } = await stage({ soldier })
		const a = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		play(0.3)
		const grain = () => partCopies(renderer).filter((copy) => copy.colour.join() === '1,1,1')
		const body = () => partCopies(renderer).filter((copy) => copy.colour.join() === cloth.join())
		expect(grain()).toHaveLength(0)
		expect(body()).toHaveLength(1)
		Object.defineProperty(state.entities.get(a.id)!, 'load', { get: () => ({ kind: 'gold', carrying: 5, resource: 0 }), configurable: true })
		play(0.1)
		expect(grain()).toHaveLength(1)
		expect(body()).toHaveLength(1)
		// something else carried: not this part
		Object.defineProperty(state.entities.get(a.id)!, 'load', { get: () => ({ kind: 'wood', carrying: 5, resource: 0 }), configurable: true })
		play(0.1)
		expect(grain()).toHaveLength(0)
	})
})

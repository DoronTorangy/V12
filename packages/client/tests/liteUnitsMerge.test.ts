/**
 * Part of the lite twin of `mergeChoice.test.ts` (the rest: `liteModelLibrary`'s copies with their parts by name): a
 * model's say whether a unit's parts are merged (`ModelDef.merge`) on the units' models (`lite/units/models.ts`). A
 * model in parts is a model of its own (`modelKey`'s `!parts`), never drawn with a merged one's copies, whatever else
 * the two say alike; a merged model is as one that says nothing; `merge` read from looks.json and refused when it is
 * not a yes or no (the client's reader, which lite reads with).
 *
 * The game's word for every model (`GameView.units.merge`, the units' view's `merge`): a model that says nothing drawn
 * in parts where the game says not merged, one that says has the last word.
 *
 * A part by its name handed to code (the client's `UnitModels.model(id).meshes` by name): a unit in parts gives its
 * parts' names (`UnitsView.partsOf`), and one hidden or recoloured is that part alone (`setPart`), given back with
 * nothing said; a merged unit has none.
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { ModelDef } from '#client/client/looks'
import { readLooksFile } from '#client/client/looksFile'
import { modelKey } from '#client/lite/units/models'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { keptRenderer } from './liteUnitsStage'

type Anything = any

const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 1 }

describe('a model’s merge on lite (mergeChoice.test.ts)', () => {
	it('keeps a model in parts apart from the merged one, whatever else they say alike', () => {
		expect(modelKey({ ...KNIGHT, merge: false })).not.toBe(modelKey(KNIGHT))
		expect(modelKey({ ...KNIGHT, merge: true })).toBe(modelKey(KNIGHT))
		// what else the look says keeps them apart as before, in parts or not
		const held: ModelDef = { ...KNIGHT, hide: ['Knight_Cape'] }
		expect(modelKey({ ...held, merge: false })).not.toBe(modelKey(held))
		expect(modelKey({ ...held, merge: false })).not.toBe(modelKey({ ...KNIGHT, merge: false }))
	})

	it('reads merge from looks.json', () => {
		const file = readLooksFile({ footman: { model: { src: 'characters/knight.glb', scale: 1, merge: false } } } as Anything)
		expect((file.footman as Anything).model.merge).toBe(false)
		expect(() => readLooksFile({ footman: { model: { src: 'characters/knight.glb', scale: 1, merge: 'no' } } } as Anything)).toThrow(/merge/)
	})
})

describe('the game’s word on merging every model (mergeChoice.test.ts: GameView.units.merge)', () => {
	async function drawnAs(merge: boolean | undefined, model: ModelDef) {
		keptRenderer()
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [24, 8, 16], target: [24, 0, 24] })
		const visual: UnitVisual = { height: 1.8, shapes: [], model }
		const view = new UnitsView(renderer, { ground: session.terrain, state, visualOf: () => visual, assets: { modelUrl: (src) => src }, aspect: () => renderer.aspect, baked: false, merge })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		const drawn = (view as unknown as { records: Map<number, { model?: ModelDef }> }).records.get(unit.id)!.model!
		view.dispose()
		return drawn
	}

	it('draws a model that says nothing in parts where the game says not merged, the model’s own word over it', async () => {
		const parts = await drawnAs(false, KNIGHT)
		expect(parts.merge).toBe(false)
		expect(modelKey(parts)).toBe(modelKey({ ...KNIGHT, merge: false }))
		expect((await drawnAs(false, { ...KNIGHT, merge: true })).merge).toBe(true)
		expect((await drawnAs(true, KNIGHT)).merge).toBe(true)
		expect((await drawnAs(undefined, KNIGHT)).merge).toBeUndefined()
	})
})

describe('a part by its name handed to code (mergeChoice.test.ts)', () => {
	async function stage(model: ModelDef) {
		keptRenderer()
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [24, 8, 16], target: [24, 0, 24] })
		const visual: UnitVisual = { height: 1.8, shapes: [], model }
		const view = new UnitsView(renderer, { ground: session.terrain, state, visualOf: () => visual, assets: { modelUrl: (src) => src }, aspect: () => renderer.aspect, baked: false })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		const tick = () => {
			for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
			view.frame(session.alpha, 1 / 20)
		}
		for (let i = 0; i < 30 && !view.partsOf(unit.id).length && !(view as Anything).records.get(unit.id)?.body; i++) {
			tick()
			await new Promise((resolve) => setTimeout(resolve, 0))
		}
		tick()
		/** Each part's copy of the unit, as it stands in its batch: its matrix and its colour */
		const copies = () => {
			const body = (view as Anything).records.get(unit.id).body
			const pieces = body.model.levels[body.level]
			return new Map<string, { matrix: number[]; tint: number[] }>(
				body.sets.map((set: Anything, i: number) => {
					const place = set.place(body.handles[i])
					return [pieces[i].part, { matrix: Array.from(set.matrices.subarray(place * 16, place * 16 + 16)), tint: Array.from(set.extra.subarray(place * set.floats + 4, place * set.floats + 7)) }]
				})
			)
		}
		return { view, unit, tick, copies }
	}

	it('gives a unit in parts its parts by name: one hidden, or recoloured, alone, and given back', async () => {
		const { view, unit, tick, copies } = await stage({ ...KNIGHT, merge: false })
		expect(view.partsOf(unit.id)).toEqual(expect.arrayContaining(['Knight_ArmLeft', 'Knight_Body', 'Knight_HelmetVisor', 'Knight_Head']))
		const before = copies()
		const body = before.get('Knight_Body')!
		expect(body.matrix.some((value) => value !== 0)).toBe(true)
		expect(view.setPart(unit.id, 'Knight_HelmetVisor', { hidden: true })).toBe(true)
		tick()
		expect(copies().get('Knight_HelmetVisor')!.matrix.every((value) => value === 0)).toBe(true)
		expect(copies().get('Knight_Body')!.matrix).toEqual(body.matrix)
		// recoloured: its colour times gold, the body's as it was
		view.setPart(unit.id, 'Knight_HelmetVisor', { tint: [1, 0.8, 0] })
		tick()
		const visor = copies().get('Knight_HelmetVisor')!
		expect(visor.matrix.some((value) => value !== 0)).toBe(true)
		expect(visor.tint.map((value) => Math.round(value * 100) / 100)).toEqual(before.get('Knight_HelmetVisor')!.tint.map((value, i) => Math.round(value * [1, 0.8, 0][i] * 100) / 100))
		expect(copies().get('Knight_Body')!.tint).toEqual(body.tint)
		// given back: as its model draws it
		view.setPart(unit.id, 'Knight_HelmetVisor', undefined)
		tick()
		expect(copies().get('Knight_HelmetVisor')!.tint).toEqual(before.get('Knight_HelmetVisor')!.tint)
		expect(view.setPart(unit.id, 'Knight_Nothing', { hidden: true })).toBe(false)
		view.dispose()
	})

	it('has no parts by name for a merged unit', async () => {
		const { view, unit } = await stage(KNIGHT)
		expect(view.partsOf(unit.id)).toEqual([])
		view.dispose()
	})
})

/**
 * The rest of the lite twin of `rendererFrame.dom.test.ts` (its counters: `liteUnitModels`): the units' view on the
 * renderer (`lite/units/UnitsView`) asks a visual that decides in code (`tintFor`) every sync, and one that does not
 * only when its unit changed; and `fixtureView` (what these tests draw with, no renderer's) has a look for every unit
 * type of the fixture game, merged with what a test puts over it.
 *
 * The units, statics, rings and marks of a game's own in the place of the client's (`GameView.replace`, C16) are
 * `liteRenderKit`'s.
 */
import { LocalSession } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { fixtureView } from '#client/api/testing'
import { GameState } from '#client/client/GameState'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'

describe('the units’ view asking the visuals (rendererFrame.dom.test.ts)', () => {
	it('asks a visual that decides in code every sync, and one that does not only when its unit changed', async () => {
		const world = await testWorld(undefined, undefined)
		world.fog.setRevealed(PLAYER, true)
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		const renderer = createTestRenderer()
		let tints = 0
		let archers = 0
		const box = fixtureView().units.looks.soldier as UnitVisual
		const soldier: UnitVisual = { ...box, tintFor: () => void tints++ }
		const archer: UnitVisual = { ...box }
		const units = new UnitsView(renderer, {
			ground: session.terrain,
			state,
			visualOf: (entity) => {
				if (entity.def.id === 'archer') archers++
				return entity.def.id === 'soldier' ? soldier : entity.def.id === 'archer' ? archer : (fixtureView().units.looks[entity.def.id] as UnitVisual)
			},
			assets: { modelUrl: (src) => src },
			aspect: () => renderer.aspect
		})
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const bowman = world.spawn('archer', PLAYER, { x: 14, z: 10 })
		const first = session.snapshot()
		units.sync(state.apply(first))
		tints = archers = 0
		for (let i = 0; i < 5; i++) units.sync(state.apply(first))
		expect(tints).toBeGreaterThanOrEqual(5)
		expect(archers).toBe(0)
		bowman.health -= 1
		units.sync(state.apply(session.snapshot()))
		expect(archers).toBeGreaterThan(0)
		units.dispose()
	})
})

describe('fixtureView (rendererFrame.dom.test.ts)', () => {
	it('has a look for every unit type of the fixture game, merged with what a test puts over it', () => {
		const view = fixtureView({ hud: { hide: ['clock'] }, units: { looks: { soldier: { height: 9, shapes: [] } } } })
		for (const def of fixtureGame().units) expect(view.units.looks[def.id], def.id).toBeDefined()
		expect(view.units.looks.soldier!.height).toBe(9)
		expect(view.units.looks.hall!.height).toBeGreaterThan(fixtureView().units.looks.soldier!.height ?? 0)
		expect(view.hud).toEqual({ hide: ['clock'] })
	})
})

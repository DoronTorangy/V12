/** A unit its session predicts (`GameSession.predicted`): the view's `pos` is where it is shown, between snapshots and after */
import { createRegistry, type EntityState } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { EntityView } from '#client/client/GameState'
import { expect, it } from 'vitest'

const registry = createRegistry(fixtureGame())
const state = (x: number): EntityState => ({ id: 1, type: 'hero', owner: 1, x, z: 5, facing: 0, health: 300 }) as EntityState
const place = { id: 1, x: 11, z: 5, facing: 1, vx: 3, vz: 0 }

it('is drawn where it is predicted, however far the screen is between two snapshots', () => {
	const view = new EntityView(state(10), registry.unit('hero'), registry)
	view.predict(place, 1 / 30)
	for (const alpha of [0, 0.5, 1]) expect(view.at(alpha)).toMatchObject({ x: 11, z: 5 })
	expect(view.facing).toBe(1)
	// (what asks how fast it goes sees it walk)
	expect(view.pos.x - view.prevPos.x).toBeCloseTo(0.1)
})

it('is drawn from the snapshots again once it is not predicted', () => {
	const view = new EntityView(state(10), registry.unit('hero'), registry)
	view.predict(place, 1 / 30)
	view.settle()
	expect(view.at(0.5)).toMatchObject({ x: 10, z: 5 })
	view.predict(place, 1 / 30)
	view.apply(state(10.2))
	expect(view.at(1)).toMatchObject({ x: 10.2, z: 5 })
})

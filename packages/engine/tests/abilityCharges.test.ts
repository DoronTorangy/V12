/**
 * Abilities with charges (campaign plan GP5): so many uses, one back every so often while it holds fewer, the cooldown
 * between two uses; refused with none left; what a save, a refresh and the code do with them; what the player is told
 */
import { describe, expect, it } from 'vitest'
import {
	abilityRefusal,
	type AbilityDef,
	chargesLeft,
	decodeSave,
	editableFields,
	encodeSave,
	type Rules,
	loadWorld,
	LocalSession,
	notReady,
	restoreCharges,
	saveWorld,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1

/** Two uses, one back every 4 seconds, half a second between two */
const roll: AbilityDef = {
	id: 'roll',
	name: 'Roll',
	target: 'none',
	cooldown: 0.5,
	charges: { count: [2, 3], refill: 4 },
	effects: [{ type: 'mana', amount: 1, on: 'caster' }]
}
/** Makes the roll ready again, with all its uses */
const reset: AbilityDef = { id: 'reset', name: 'Reset', target: 'none', effects: [{ type: 'refresh', ability: 'roll' }] }
const roller: UnitTypeDef = {
	id: 'roller',
	name: 'Roller',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 300, mana: 100, moveSpeed: 4 },
	sight: 10,
	abilities: ['roll', 'reset']
}

const fixture = fixtureGame()
const game: Rules = { ...fixture, units: [...fixture.units, roller], abilities: [...fixture.abilities!, roll, reset] }

const steps = (world: World, seconds: number) => {
	for (let i = 0; i < Math.round(seconds * world.tickRate); i++) world.step()
}

async function rolling() {
	const world = await testWorld(game, { size: 32 })
	const unit = world.spawn('roller', PLAYER, { x: 16, z: 16 })
	const state = unit.abilities.find((known) => known.id === 'roll')!
	const cast = (ability = 'roll') => {
		world.issue({ type: 'cast', player: PLAYER, entities: [unit.id], ability })
		world.step()
	}
	return { world, unit, state, cast }
}

describe('an ability with charges', () => {
	it('is used as many times as it holds, then waits for one to come back', async () => {
		const { world, unit, state, cast } = await rolling()
		// full, and nothing said of it
		expect(state.charges).toBeUndefined()
		expect(chargesLeft(roll, state)).toBe(2)

		cast()
		expect(state).toMatchObject({ charges: 1, cooldown: expect.any(Number) })
		expect(state.refill).toBeCloseTo(4, 1)
		// the cooldown is between two uses: wait it out, and the second goes
		cast()
		expect(state.charges).toBe(1)
		steps(world, 0.5)
		cast()
		expect(state.charges).toBe(0)
		steps(world, 0.5)
		cast()
		expect(state.charges).toBe(0)
		expect(notReady(world, unit, roll)?.key).toBe('notReady')
		expect(abilityRefusal(roll, { level: 1, cooldown: 0, charges: 0, mana: 100, health: 1, maxHealth: 1 })?.key).toBe('notReady')

		// the first back 4 seconds after it was spent, the second 4 after that, and then full: nothing said of it again
		steps(world, 3)
		expect(state.charges).toBe(1)
		steps(world, 4)
		expect(state.charges).toBeUndefined()
		expect(state.refill).toBeUndefined()
	})

	it('holds what its level says', async () => {
		const { state, cast } = await rolling()
		state.level = 2
		expect(chargesLeft(roll, state)).toBe(3)
		cast()
		expect(state.charges).toBe(2)
	})

	it('is full again with a refresh, or with as many as the code gives back', async () => {
		const { world, unit, state, cast } = await rolling()
		cast()
		steps(world, 0.5)
		cast()
		expect(state.charges).toBe(0)
		restoreCharges(world, unit, 'roll', 1)
		expect(state.charges).toBe(1)
		cast('reset')
		expect(state).toMatchObject({ cooldown: 0 })
		expect(state.charges).toBeUndefined()
		expect(state.refill).toBeUndefined()
	})

	it('spends none with the debug switch for no cooldowns', async () => {
		const { world, state, cast } = await rolling()
		world.cheats.noCooldowns = true
		cast()
		cast()
		expect(state.charges).toBeUndefined()
	})

	it('keeps its uses and its refill in a save', async () => {
		const { world, unit, cast } = await rolling()
		cast()
		steps(world, 1)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const twin = loaded.get(unit.id)!.abilities.find((known) => known.id === 'roll')!
		expect(twin.charges).toBe(1)
		expect(twin.refill).toBeCloseTo(3, 1)
		steps(loaded, 3.1)
		expect(twin.charges).toBeUndefined()
	})

	it('tells its owner how many are left while it holds fewer', async () => {
		const { world, unit, cast } = await rolling()
		const session = new LocalSession(world, PLAYER)
		const told = () =>
			session
				.snapshot()
				.entities.find((entity) => entity.id === unit.id)!
				.own!.abilities!.find((known) => known.id === 'roll')!
		expect(told().charges).toBeUndefined()
		cast()
		expect(told().charges).toBe(1)
		expect(told().refill).toBeGreaterThan(3)
	})

	it('is offered its charges in the Data panel', () => {
		const paths = editableFields({ editable: 'all' }, 'abilities', roll).map((field) => field.path)
		expect(paths).toEqual(expect.arrayContaining(['charges.count.0', 'charges.refill']))
		const plain = editableFields({ editable: 'all' }, 'abilities', reset).map((field) => field.path)
		expect(plain).toEqual(expect.arrayContaining(['charges.count', 'charges.refill']))
	})
})

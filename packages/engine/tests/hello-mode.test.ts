/**
 * The smallest game mode there is, as `docs/core/systems.md` walks through it: one kind of unit and a rule
 * of its own for who wins. It uses nothing but `@v12-engine/engine`, the way a mod would, and runs here
 * without a browser, the way a server would run it.
 */
import { gameOver } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, defineComponent, dist, type Rules, type System, Terrain, type UnitTypeDef, type World } from '@v12-engine/engine'

// ---- the data: what there is

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }]
}

// ---- a rule: what makes someone win

const HILL = { x: 24, z: 24 }
const HILL_RADIUS = 4
const HOLD_FOR = 10

/**
 * King of the hill: the first team to have the hill to itself for ten seconds wins.
 *
 * A game module is one object, shared by every world made from it (a server runs many games at once),
 * so a system keeps what it remembers in the world, never in a variable of its own: world state, made from a
 * component, which also goes into a save.
 */
const hill = defineComponent<{ holder: number | null; held: number }>({ id: 'kingOfTheHill.hill', default: () => ({ holder: null, held: 0 }) })

const kingOfTheHill: System = {
	name: 'kingOfTheHill',
	update(world: World, dt: number) {
		if (world.winner !== null) return
		const state = world.state(hill)
		// the teams with someone alive on the hill
		const teams = new Set<number>()
		for (const entity of world.units.values()) {
			if (entity.alive && entity.isUnit && dist(entity.pos, HILL) <= HILL_RADIUS) teams.add(world.player(entity.owner).team)
		}
		const [only] = teams
		if (teams.size !== 1 || only !== state.holder) {
			state.holder = teams.size === 1 ? only : null
			state.held = 0
			return
		}
		state.held += dt
		if (state.held < HOLD_FOR) return
		world.winner = state.holder
		world.events.emit(gameOver, { winner: state.holder })
	}
}

// ---- the module: the data and the rules together

export const kingOfTheHillMode: Rules = {
	id: 'king-of-the-hill',
	name: 'King of the Hill',
	units: [knight],
	components: [hill],
	victory: kingOfTheHill
}

describe('a game mode of its own', () => {
	it('is played by its own rules', async () => {
		const world = await createWorld({
			terrain: new Terrain(48, 48, new Float32Array(49 * 49)),
			rules: kingOfTheHillMode,
			players: [
				{ id: 1, name: 'Red', team: 1, color: [1, 0, 0] },
				{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1] }
			]
		})
		const red = world.spawn('knight', 1, { x: 10, z: 24 })
		world.spawn('knight', 2, { x: 44, z: 44 })
		world.issue({ type: 'order', player: 1, entities: [red.id], order: { type: 'move', point: HILL } })

		for (let i = 0; i < 30 * 20 && world.winner === null; i++) world.step()
		expect(world.winner).toBe(1)
	})
})

/**
 * The bars over what is on the screen: who gets health shown. Whether something is hurt is worked out once a
 * snapshot (`EntityView.hurt`), not every frame, and has to say the same as reading its health would
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { UnitHudLayer } from '#client/client/game/unitHud'
import { GameState } from '#client/client/GameState'
import { PLAYER, testWorld } from './helpers'

async function setup() {
	const world = await testWorld()
	const soldier = world.registry.units.all().find((def) => def.attacks?.length && !def.hero && !def.harvester && !def.footprint)!
	const whole = world.spawn(soldier.id, PLAYER, { x: 20, z: 20 })
	const hurt = world.spawn(soldier.id, PLAYER, { x: 24, z: 20 })
	const tree = world.spawn('tree', 0, { x: 28.5, z: 20.5 })
	hurt.health -= 10
	// the fog worked out once, for the tree to be in sight
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const bars = new UnitHudLayer(state, session.terrain, () => 2)
	// where something is on the screen is where it is on the map, for this
	const projectTo = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
		out.x = x
		out.y = z
		return true
	}
	/** Who has a health bar, by where they stand */
	const withHealth = (selected: number[] = [], all = false) => {
		const list = bars.collect(1, new Set(selected), undefined, all, projectTo)
		return list.items.slice(0, list.count).flatMap((op) => (op.kind === 'rect' && op.tag === 'health' ? [state.get(op.entity!)!.pos.x] : []))
	}
	return { world, session, state, whole, hurt, tree, withHealth }
}

describe('health bars', () => {
	it('are over what is hurt, and what is selected', async () => {
		const { state, whole, hurt, tree, withHealth } = await setup()
		expect(state.get(hurt.id)!.hurt).toBe(true)
		expect(state.get(whole.id)!.hurt).toBe(false)
		// a tree never shows health, whatever it has left
		expect(state.get(tree.id)!.hurt).toBe(false)
		expect(withHealth()).toEqual([hurt.pos.x])
		expect(withHealth([whole.id]).sort()).toEqual([whole.pos.x, hurt.pos.x].sort())
	})

	it('follow health as it changes, snapshot by snapshot', async () => {
		const { world, session, state, whole, hurt, withHealth } = await setup()
		whole.health -= 5
		hurt.health = hurt.maxHealth
		world.step()
		state.apply(session.snapshot())
		expect(withHealth()).toEqual([whole.pos.x])
	})
})

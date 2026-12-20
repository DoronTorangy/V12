/**
 * The `summon` effect (E2E-PLAN LB3): units brought for a while that walk with their caster when idle, go for whoever
 * hits it, and are gone with their time or their master
 */
import { describe, expect, it } from 'vitest'
import {
	decodeSave,
	dist,
	encodeSave,
	type Entity,
	fighting as fightingOf,
	type Rules,
	loadWorld,
	saveWorld,
	summoned,
	summonsOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld, worldHash } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 2000, mana: 500, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 12 }],
	...extra
})

const swarm = (id: string, extra: object = {}) => ({
	id,
	name: id,
	target: 'none' as const,
	castTime: 0.2,
	effects: [{ type: 'summon' as const, unit: 'voidling', count: 4, lifetime: 8, spread: 1.5, ...extra }]
})

const game: Rules = {
	id: 'summons',
	name: 'Summons',
	units: [
		// the master does not fight
		unit('mage', { attacks: undefined, abilities: ['swarm', 'swarmNearest', 'swarmStay'] }),
		unit('voidling', {
			stats: { health: 40, attackDamage: 5, attackSpeed: 1, attackRange: 0.6, moveSpeed: 6 },
			attacks: [{ damagePoint: 0.3, acquisitionRange: 9 }]
		}),
		unit('archer', { stats: { health: 30, attackDamage: 8, attackSpeed: 1, attackRange: 7, moveSpeed: 4 } }),
		unit('footman')
	],
	abilities: [swarm('swarm'), swarm('swarmNearest', { aggro: 'nearest' }), swarm('swarmStay', { diesWithMaster: false })]
}

const cast = (world: World, mage: Entity, ability = 'swarm') =>
	world.issue({ type: 'order', player: mage.owner, entities: [mage.id], order: { type: 'cast', ability } })

async function setup(ability = 'swarm'): Promise<{ world: World; mage: Entity; swarm: Entity[] }> {
	const world = await testWorld(game)
	const mage = world.spawn('mage', PLAYER, { x: 20, z: 20 })
	cast(world, mage, ability)
	run(world, 0.5)
	return { world, mage, swarm: summonsOf(world, mage) }
}

/** An enemy that stands where it is and does not answer a thing */
const dummy = (world: World, type: string, x: number, z: number): Entity => {
	const enemy = world.spawn(type, ENEMY, { x, z })
	enemy.get(fightingOf)!.passive = true
	return enemy
}

describe('summon', () => {
	it('brings the count around where it landed, summoned by the caster, for their time', async () => {
		const { mage, swarm, world } = await setup()
		expect(swarm).toHaveLength(4)
		for (const voidling of swarm) {
			expect(voidling.owner).toBe(PLAYER)
			expect(dist(voidling.pos, mage.pos)).toBeLessThan(1.5 + 1)
			expect(voidling.get(summoned)).toMatchObject({ by: mage.id, follow: true, aggro: 'mastersAttacker', diesWithMaster: true })
			expect(voidling.expires).toBeGreaterThan(7)
			expect(voidling.expires).toBeLessThanOrEqual(8)
		}
		expect(new Set(swarm.map((voidling) => `${voidling.pos.x},${voidling.pos.z}`)).size).toBe(4)
		expect(world.get(mage.id)).toBe(mage)
	})

	it('follow the caster when they have nothing to attack', async () => {
		const { mage, swarm, world } = await setup()
		order(world, [mage], { type: 'move', point: { x: 35, z: 20 } })
		run(world, 4)
		expect(mage.pos.x).toBeGreaterThan(30)
		for (const voidling of swarm) expect(dist(voidling.pos, mage.pos)).toBeLessThan(4)
	})

	it('go for whoever hits the caster within 2 ticks, over what is nearer', async () => {
		const { mage, swarm, world } = await setup()
		const near = dummy(world, 'footman', 25, 20)
		const archer = dummy(world, 'archer', 10, 20)
		run(world, 0.5)
		for (const voidling of swarm) expect(voidling.get(fightingOf)!.autoTarget).toBe(near.id)
		world.damage(mage, 5, archer)
		world.step()
		world.step()
		for (const voidling of swarm) expect(voidling.get(fightingOf)!.autoTarget).toBe(archer.id)
		// and the nearest again once it is gone
		run(world, 8, () => !archer.alive)
		expect(archer.alive).toBe(false)
		run(world, 1)
		for (const voidling of swarm) expect(voidling.get(fightingOf)!.autoTarget).toBe(near.id)
	})

	it('go for the nearest of what they find otherwise', async () => {
		const { swarm, world } = await setup()
		const near = dummy(world, 'footman', 25, 20)
		dummy(world, 'footman', 29, 20)
		run(world, 0.5)
		for (const voidling of swarm) expect(voidling.get(fightingOf)!.autoTarget).toBe(near.id)
	})

	it('with aggro nearest do not turn on the attacker', async () => {
		const { mage, swarm, world } = await setup('swarmNearest')
		const near = dummy(world, 'footman', 25, 20)
		const archer = dummy(world, 'archer', 10, 20)
		run(world, 0.5)
		world.damage(mage, 5, archer)
		world.step()
		world.step()
		for (const voidling of swarm) expect(voidling.get(fightingOf)!.autoTarget).toBe(near.id)
	})

	it('are gone at their time', async () => {
		const { mage, swarm, world } = await setup()
		run(world, 7)
		expect(summonsOf(world, mage)).toHaveLength(4)
		run(world, 1.5)
		expect(summonsOf(world, mage)).toHaveLength(0)
		for (const voidling of swarm) expect(voidling.alive).toBe(false)
	})

	it('die with their master, unless they are told not to', async () => {
		const { mage, swarm, world } = await setup()
		world.kill(mage)
		run(world, 0.2)
		for (const voidling of swarm) expect(voidling.alive).toBe(false)
		const kept = await setup('swarmStay')
		kept.world.kill(kept.mage)
		run(kept.world, 0.2)
		for (const voidling of kept.swarm) expect(voidling.alive).toBe(true)
	})

	it('are kept by a save, which plays on as the world saved', async () => {
		const { mage, world } = await setup()
		const foe = dummy(world, 'archer', 10, 20)
		world.damage(mage, 5, foe)
		run(world, 1)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		expect(worldHash(loaded)).toBe(worldHash(world))
		const master = loaded.get(mage.id)!
		expect(summonsOf(loaded, master).map((voidling) => voidling.get(summoned))).toEqual(
			summonsOf(world, mage).map((voidling) => voidling.get(summoned))
		)
		for (let i = 0; i < 120; i++) (world.step(), loaded.step())
		expect(worldHash(loaded)).toBe(worldHash(world))
	})

	it('comes out the same twice and from a save', async () => {
		const report = await checkDeterminism(async () => {
				const made = await testWorld(game)
				const mage = made.spawn('mage', PLAYER, { x: 20, z: 20 })
				cast(made, mage)
				const archer = dummy(made, 'archer', 10, 20)
				made.damage(mage, 5, archer)
				return made
			}, { ticks: 150, from: 45, rules: game })
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})

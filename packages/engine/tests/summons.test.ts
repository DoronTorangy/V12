/**
 * Corpses and summons (rts-features F5): what dies of flesh leaves a corpse for a while; Raise Dead turns corpses into
 * units of the caster's that are summoned; illusions deal a part of the damage and take more, give nothing to who kills
 * them, and look to the enemy like the real thing
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, corpses, type Rules, illusion, LocalSession, summoned, type UnitTypeDef, type World } from '@v12-engine/engine'
import { fixtureGame, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The fixture game with a caster of each: one who raises the dead as skeletons, one who makes images of herself */
const fixture = fixtureGame()
const soldierDef = fixture.units.find((def) => def.id === 'soldier')!
const caster = (id: string, ability: string): UnitTypeDef => ({
	...soldierDef,
	id,
	name: id,
	stats: { ...soldierDef.stats, mana: 200 },
	abilities: [ability]
})
const abilities: AbilityDef[] = [
	{
		id: 'raiseDead',
		name: 'Raise Dead',
		target: 'none',
		manaCost: 60,
		cooldown: 8,
		castTime: 0.5,
		effects: [{ type: 'raiseDead', unit: 'skeleton', count: 2, radius: 7, duration: 40 }]
	},
	{
		id: 'mirrorImage',
		name: 'Mirror Image',
		target: 'none',
		manaCost: 80,
		cooldown: 15,
		castTime: 0.3,
		effects: [{ type: 'illusion', count: 2, duration: 25, dealt: 1 / 3, taken: 2 }]
	}
]
const game: Rules = {
	...fixture,
	units: [
		...fixture.units,
		caster('priest', 'raiseDead'),
		caster('sorceress', 'mirrorImage'),
		{ ...soldierDef, id: 'skeleton', name: 'Skeleton', corpse: false }
	],
	abilities: [...fixture.abilities!, ...abilities]
}
const testWorld = () => worldOf(game)

const cast = (world: World, caster: { id: number; owner: number }, ability: string) =>
	world.issue({ type: 'order', player: caster.owner, entities: [caster.id], order: { type: 'cast', ability } })

describe('corpses', () => {
	it('lie where a unit of flesh fell, for a while', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', ENEMY, { x: 20, z: 20 })
		world.kill(soldier)
		run(world, 0.1)
		expect(world.state(corpses)).toMatchObject([{ id: soldier.id, type: 'soldier', x: 20, z: 20 }])
		const seen = new LocalSession(world, ENEMY, { observer: true }).snapshot().corpses
		expect(seen?.map((corpse) => corpse.id)).toEqual([soldier.id])
		run(world, world.settings.combat.corpseTime + 1)
		expect(world.state(corpses)).toEqual([])
	})
})

describe('raise dead', () => {
	it('turns the corpses near the caster into units of theirs, summoned, that leave none themselves', async () => {
		const world = await testWorld()
		const priest = world.spawn('priest', PLAYER, { x: 20, z: 20 })
		priest.mana = 200
		for (const x of [22, 23, 24]) world.kill(world.spawn('soldier', ENEMY, { x, z: 20 }))
		run(world, 0.1)
		cast(world, priest, 'raiseDead')
		run(world, 1)
		const risen = [...world.index.ownedBy(PLAYER)].filter((entity) => entity.def.id === 'skeleton')
		expect(risen).toHaveLength(2)
		expect(risen.every((skeleton) => skeleton.get(summoned)?.by === priest.id && skeleton.expires !== null)).toBe(true)
		expect(world.state(corpses)).toHaveLength(1)
		world.kill(risen[0])
		run(world, 0.1)
		expect(world.state(corpses)).toHaveLength(1)
	})
})

describe('illusions', () => {
	async function imaged() {
		const world = await testWorld()
		const sorceress = world.spawn('sorceress', PLAYER, { x: 20, z: 20 })
		sorceress.mana = 200
		cast(world, sorceress, 'mirrorImage')
		run(world, 1)
		const images = [...world.index.ownedBy(PLAYER)].filter((entity) => entity.has(illusion))
		return { world, sorceress, images }
	}

	it('are copies that deal a third of the damage and take twice as much', async () => {
		const { world, images } = await imaged()
		expect(images).toHaveLength(2)
		expect(images[0].def.id).toBe('sorceress')
		const dummy = world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		const before = dummy.health
		world.damage(dummy, 30, images[0], { damageType: 'physical' })
		expect(before - dummy.health).toBeLessThan(30 / 3 + 0.01)
		const health = images[1].health
		world.damage(images[1], 10, dummy, { damageType: 'true' })
		expect(health - images[1].health).toBeCloseTo(20, 5)
	})

	it('give nothing to who kills them, and look real to the enemy', async () => {
		const { world, sorceress, images } = await imaged()
		const gold = world.player(ENEMY).resources.gold
		const killer = world.spawn('soldier', ENEMY, { x: 21, z: 21 })
		world.kill(images[0], killer)
		run(world, 0.1)
		expect(world.player(ENEMY).resources.gold).toBe(gold)
		expect(world.state(corpses)).toEqual([])

		world.fog.setRevealed(world.player(ENEMY).team, true)
		const enemy = new LocalSession(world, ENEMY).snapshot().entities.find((entity) => entity.id === images[1].id)!
		const mine = new LocalSession(world, PLAYER).snapshot().entities.find((entity) => entity.id === images[1].id)!
		expect(enemy.components?.[illusion.id]).toBeUndefined()
		expect(enemy.lifetime).toBeUndefined()
		expect(mine.components?.[illusion.id]).toMatchObject({ of: sorceress.id })
		expect(mine.lifetime).toBeDefined()
	})
})

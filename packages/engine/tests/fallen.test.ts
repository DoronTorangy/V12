/**
 * The heroes that fell a moment ago (E2E-PLAN LB4): the heroes pack remembers each hero as it fell (its type as
 * itself, its levels, its player, where and when) for `HeroSettings.fallenFor` seconds, saved with the world, for a game's
 * own that takes a fallen hero over (Revenant's souls)
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	decodeSave,
	encodeSave,
	entityDied,
	fallenHeroes,
	type Rules,
	learn,
	loadWorld,
	saveWorld,
	setHeroLevel,
	type UnitTypeDef,
	heroesPack,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld, worldHash } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const plain = (id: string, extra: Partial<AbilityDef> = {}): AbilityDef => ({ id, name: id, target: 'none', effects: [], ...extra })

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 3 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 6 }],
	abilities: ['shift'],
	hero: { growth: { stats: { health: 50 } }, learns: ['strike', 'guard', 'shout', 'stand'], forms: { bear: { learns: ['maul'] } } }
}
const bear: UnitTypeDef = { ...knight, id: 'bear', name: 'Bear', hero: { growth: { stats: {} }, learns: [] } }
const footman: UnitTypeDef = { id: 'footman', name: 'Footman', kind: 'unit', radius: 0.4, stats: { health: 200, moveSpeed: 3 }, sight: 8 }

const game: Rules = {
	id: 'fallen',
	name: 'Fallen',
	packs: [heroesPack()],
	units: [knight, bear, footman],
	abilities: [
		plain('strike'),
		plain('guard'),
		plain('shout'),
		plain('stand', { requiresLevel: 6, maxLevel: 1 }),
		plain('maul'),
		plain('shift', { effects: [{ type: 'morph', into: 'bear', duration: 30, back: ['time'] }] })
	]
}

/** A knight of the enemy's at level 6, Strike at 2 and Stand at 1, and a footman */
async function setup(): Promise<{ world: World; knight: ReturnType<World['spawn']> }> {
	const world = await testWorld(game)
	const hero = world.spawn('knight', ENEMY, { x: 20, z: 20 })
	setHeroLevel(world, hero, 6)
	for (const id of ['strike', 'strike', 'stand']) expect(learn(world, hero, id)).toBe(true)
	world.spawn('footman', PLAYER, { x: 30, z: 30 })
	world.step()
	return { world, knight: hero }
}

describe('fallen heroes', () => {
	it('a hero that falls is remembered as it fell for 8 s, a unit not at all', async () => {
		const { world, knight: hero } = await setup()
		const footman = [...world.entities.values()].find((entity) => entity.def.id === 'footman')!
		const killer = world.spawn('footman', PLAYER, { x: 21, z: 20 })
		world.kill(footman)
		world.kill(hero, killer)
		const at = world.time
		expect(fallenHeroes(world)).toEqual([
			{ id: hero.id, type: 'knight', owner: ENEMY, level: 6, levels: { strike: 2, stand: 1 }, at, pos: { x: 20, z: 20 }, killer: killer.id }
		])
		run(world, 7.9)
		expect(fallenHeroes(world)).toHaveLength(1)
		run(world, 0.2)
		expect(fallenHeroes(world)).toHaveLength(0)
	})

	it('is there for a death listener, as the hero it was in a form', async () => {
		const { world, knight: hero } = await setup()
		const seen: string[] = []
		world.events.on(
			entityDied,
			({ entity }) =>
				void seen.push(
					...fallenHeroes(world)
						.filter((each) => each.id === entity.id)
						.map((each) => each.type)
				)
		)
		world.issue({ type: 'cast', player: ENEMY, entities: [hero.id], ability: 'shift' })
		world.step()
		expect(hero.def.id).toBe('bear')
		world.kill(hero)
		world.step()
		expect(seen).toEqual(['knight'])
		expect(fallenHeroes(world)[0].levels).toEqual({ strike: 2, stand: 1 })
	})

	it('is saved, and restored equal', async () => {
		const { world, knight: hero } = await setup()
		world.kill(hero)
		run(world, 2)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		expect(worldHash(loaded)).toBe(worldHash(world))
		expect(fallenHeroes(loaded)).toEqual(fallenHeroes(world))
		for (let i = 0; i < 200; i++) (world.step(), loaded.step())
		expect(fallenHeroes(loaded)).toEqual([])
		expect(worldHash(loaded)).toBe(worldHash(world))
	})

	it('comes out the same twice and from a save', async () => {
		const report = await checkDeterminism(async () => {
				const made = await testWorld(game)
				const hero = made.spawn('knight', ENEMY, { x: 20, z: 20 })
				setHeroLevel(made, hero, 6)
				learn(made, hero, 'strike')
				// it falls to the knight of the player's in a few seconds: remembered, then forgotten, within the run
				hero.health = 30
				for (let i = 0; i < 3; i++) made.spawn('footman', PLAYER, { x: 21 + i * 0.5, z: 20 })
				made.spawn('knight', PLAYER, { x: 22, z: 21 })
				return made
			}, { ticks: 400, from: 60, rules: game })
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})

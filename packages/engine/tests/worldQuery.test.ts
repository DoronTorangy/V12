/**
 * Asking the world for what is in it (`world.query`): around a point or a unit, in an area, of whom, of which type and
 * kind, by what a `UnitCondition` says (a buff, health under a share, a hero, tags, enemy or ally), what a player sees,
 * or code; sorted (`nearest`, `lowestHealthShare`, `random`…) and cut to a few. And an effect's `where`, `sort` and
 * `limit`, which ask the same of what its area reaches: a heal of the most hurt, a strike of one at random
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	checkRules,
	defineArea,
	effectFields,
	type Entity,
	heroesPack,
	type Rules,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[] = [], extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 0, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4, armor: 0 },
	sight: 14,
	attacks: [],
	abilities,
	...extra
})

const buffs: BuffDef[] = [{ id: 'marked', name: 'Marked', harmful: true, duration: 30 }]

const abilities: AbilityDef[] = [
	// a heal of the two most hurt allies around the caster
	{
		id: 'mend',
		name: 'Mend',
		target: 'none',
		effects: [{ type: 'heal', amount: 100, radius: 10, affects: 'allies', sort: 'lowestHealthShare', limit: 2 }]
	},
	// a blast of every living enemy around, the mechanical spared
	{
		id: 'smite',
		name: 'Smite',
		target: 'none',
		effects: [{ type: 'damage', amount: 50, damageType: 'true', radius: 10, affects: 'enemies', where: { notTags: ['mechanical'] } }]
	},
	// the nearest enemy alone, by a limit with no sort
	{
		id: 'jab',
		name: 'Jab',
		target: 'none',
		effects: [{ type: 'damage', amount: 30, damageType: 'true', radius: 10, affects: 'enemies', limit: 1 }]
	},
	// one marked enemy at random, the more of them at higher levels
	{
		id: 'hunt',
		name: 'Hunt',
		target: 'none',
		maxLevel: 2,
		effects: [{ type: 'damage', amount: 40, damageType: 'true', radius: 10, affects: 'enemies', where: { buff: 'marked' }, sort: 'random', limit: [1, 2] }]
	},
	// code for what data cannot say: those at full health
	{
		id: 'first-blood',
		name: 'First Blood',
		target: 'none',
		effects: [{ type: 'damage', amount: 20, damageType: 'true', radius: 10, affects: 'enemies', where: (_context, target) => target.health === target.maxHealth }]
	}
]

const gate = defineArea({ id: 'test.gate', shape: { kind: 'circle', x: 50, z: 50, radius: 4 } })

const game: Rules = {
	id: 'world-query',
	name: 'World query',
	units: [
		unit('caster', abilities.map((ability) => ability.id)),
		unit('dummy'),
		unit('golem', [], { tags: ['mechanical'] }),
		unit('crystal', [], { kind: 'resource', footprint: { w: 1, d: 1 }, attacks: undefined, stats: { health: 100 } }),
		unit('champion', [], { hero: { growth: { stats: {} }, learns: [] } })
	],
	abilities,
	buffs,
	areas: [gate],
	packs: [heroesPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(seed = 1): Promise<World> {
	const world = await testWorld(game, { size: 64, seed })
	worlds.push(world)
	return world
}

const cast = (world: World, caster: Entity, ability: string) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point: { x: caster.pos.x, z: caster.pos.z } })

const lost = (entity: Entity) => entity.maxHealth - entity.health
const ids = (entities: readonly Entity[]) => entities.map((entity) => entity.id)

describe('world.query', () => {
	it('around a unit: within the radius to the edge of each, enemies of its owner alone', async () => {
		const world = await made()
		const hero = world.spawn('caster', PLAYER, { x: 20, z: 20 })
		const near = world.spawn('dummy', ENEMY, { x: 24, z: 20 })
		// its center 8.4 away, its edge 7.9: in reach of 8, as an effect's radius is
		const edge = world.spawn('dummy', ENEMY, { x: 28.4, z: 20 })
		const far = world.spawn('dummy', ENEMY, { x: 30, z: 20 })
		const friend = world.spawn('dummy', PLAYER, { x: 21, z: 20 })
		world.step()

		expect(ids(world.query({ near: hero, radius: 8, is: 'enemy' }))).toEqual(ids([near, edge]))
		expect(ids(world.query({ near: hero, radius: 8, is: 'ally' }))).toEqual(ids([hero, friend]))
		expect(ids(world.query({ near: hero, radius: 8, is: 'ally', except: hero }))).toEqual(ids([friend]))
		// a point, and whose eyes are said
		expect(world.query({ near: { x: 30, z: 20 }, radius: 1, of: PLAYER, is: 'enemy' })).toEqual([far])
		expect(() => world.query({ near: { x: 30, z: 20 }, radius: 1, is: 'enemy' })).toThrow(/needs a player/)
	})

	it('by who owns it, its type, its kind and what a UnitCondition says of it', async () => {
		const world = await made()
		const a = world.spawn('dummy', ENEMY, { x: 10, z: 10 })
		const b = world.spawn('golem', ENEMY, { x: 12, z: 10 })
		const champion = world.spawn('champion', PLAYER, { x: 14, z: 10 })
		const tree = world.spawn('crystal', 0, { x: 30, z: 30 })
		world.step()
		a.health = 200
		applyBuff(world, b, 'marked', undefined, champion)

		expect(world.query({ owner: ENEMY })).toEqual([a, b])
		expect(world.query({ owner: [ENEMY, PLAYER], type: ['golem', 'champion'] })).toEqual([b, champion])
		expect(world.query({ kinds: ['resource'] })).toContain(tree)
		expect(world.query({ kinds: ['unit'] })).not.toContain(tree)
		expect(world.query({ owner: ENEMY, healthBelow: 0.5 })).toEqual([a])
		expect(world.query({ owner: ENEMY, buff: 'marked' })).toEqual([b])
		expect(world.query({ owner: ENEMY, noBuff: 'marked' })).toEqual([a])
		expect(world.query({ tags: ['mechanical'] })).toEqual([b])
		expect(world.query({ owner: [ENEMY, PLAYER], notTags: ['mechanical'] })).toEqual([a, champion])
		expect(world.query({ hero: true })).toEqual([champion])
		expect(world.query({ owner: ENEMY, where: (entity) => entity.pos.x > 11 })).toEqual([b])
	})

	it('sorts: nearest, farthest, most hurt, ties by who came first; and cuts to a limit', async () => {
		const world = await made()
		const hero = world.spawn('caster', PLAYER, { x: 20, z: 20 })
		const one = world.spawn('dummy', ENEMY, { x: 26, z: 20 })
		const two = world.spawn('dummy', ENEMY, { x: 22, z: 20 })
		const three = world.spawn('dummy', ENEMY, { x: 20, z: 24 })
		world.step()
		one.health = 300
		two.health = 900
		three.health = 300

		const around = { near: hero, radius: 10, is: 'enemy' } as const
		expect(world.query({ ...around, sort: 'nearest' })).toEqual([two, three, one])
		expect(world.query({ ...around, sort: 'farthest', limit: 1 })).toEqual([one])
		expect(world.query({ ...around, sort: 'lowestHealthShare' })).toEqual([one, three, two])
		expect(world.query({ ...around, sort: 'highestHealth', limit: 2 })).toEqual([two, one])
		expect(world.query({ ...around, sort: (a, b) => b.pos.z - a.pos.z })).toEqual([three, one, two])
		expect(world.query({ ...around, limit: 0 })).toEqual([])
		expect(() => world.query({ owner: ENEMY, sort: 'nearest' })).toThrow(/near/)
	})

	it('random: drawn from the world’s numbers, the same from the same seed', async () => {
		const pick = async (seed: number) => {
			const world = await made(seed)
			for (let i = 0; i < 8; i++) world.spawn('dummy', ENEMY, { x: 10 + i * 2, z: 10 })
			world.step()
			return ids(world.query({ owner: ENEMY, sort: 'random', limit: 3 }))
		}
		const first = await pick(7)
		expect(first).toHaveLength(3)
		expect(await pick(7)).toEqual(first)
	})

	it('the living and in the world alone, unless asked; in an area; what a player sees', async () => {
		const world = await made()
		const scout = world.spawn('dummy', PLAYER, { x: 10, z: 10 })
		const seen = world.spawn('dummy', ENEMY, { x: 12, z: 10 })
		const unseen = world.spawn('dummy', ENEMY, { x: 55, z: 55 })
		const atGate = world.spawn('dummy', ENEMY, { x: 50, z: 51 })
		const fallen = world.spawn('dummy', ENEMY, { x: 14, z: 10 })
		const inside = world.spawn('dummy', ENEMY, { x: 16, z: 10 })
		run(world, 0.2)
		world.kill(fallen)
		world.setHidden(inside, true)
		world.step()

		expect(world.query({ owner: ENEMY })).toEqual([seen, unseen, atGate])
		expect(world.query({ owner: ENEMY, dead: 'only' })).toEqual(world.find({ owner: ENEMY, dead: true }).filter((each) => !each.alive))
		expect(world.query({ owner: ENEMY, hidden: true })).toContain(inside)
		expect(world.query({ area: 'test.gate' })).toEqual([atGate])
		expect(world.query({ area: 'test.gate', near: { x: 50, z: 50 }, radius: 20 })).toEqual([atGate])
		const visible = world.query({ owner: ENEMY, visibleTo: PLAYER })
		expect(visible).toContain(seen)
		expect(visible).not.toContain(unseen)
		expect(scout.alive).toBe(true)
	})
})

describe('an effect’s where, sort and limit', () => {
	it('heals the two most hurt allies around, not the third', async () => {
		const world = await made()
		const priest = world.spawn('caster', PLAYER, { x: 20, z: 20 })
		const bad = world.spawn('dummy', PLAYER, { x: 22, z: 20 })
		const worse = world.spawn('dummy', PLAYER, { x: 24, z: 20 })
		const scratched = world.spawn('dummy', PLAYER, { x: 21, z: 20 })
		world.step()
		bad.health = 400
		worse.health = 200
		scratched.health = 900
		cast(world, priest, 'mend')
		run(world, 0.5, () => worse.health > 200)
		expect([worse.health, bad.health, scratched.health]).toEqual([300, 500, 900])
	})

	it('where: the mechanical spared by data, the hurt spared by code', async () => {
		const world = await made()
		const hero = world.spawn('caster', PLAYER, { x: 20, z: 20 })
		const flesh = world.spawn('dummy', ENEMY, { x: 23, z: 20 })
		const golem = world.spawn('golem', ENEMY, { x: 20, z: 23 })
		world.step()
		cast(world, hero, 'smite')
		run(world, 0.5, () => lost(flesh) > 0)
		expect([lost(flesh), lost(golem)]).toEqual([50, 0])

		cast(world, hero, 'first-blood')
		run(world, 0.5, () => lost(golem) > 0)
		expect([lost(flesh), lost(golem)]).toEqual([50, 20])
	})

	it('a limit alone takes the nearest to where it landed', async () => {
		const world = await made()
		const hero = world.spawn('caster', PLAYER, { x: 20, z: 20 })
		const far = world.spawn('dummy', ENEMY, { x: 27, z: 20 })
		const close = world.spawn('dummy', ENEMY, { x: 20, z: 22 })
		world.step()
		cast(world, hero, 'jab')
		run(world, 0.5, () => lost(close) > 0)
		expect([lost(close), lost(far)]).toEqual([30, 0])
	})

	it('one marked enemy at random, two at the second level, the same from the same seed', async () => {
		const hunt = async (level: number) => {
			const world = await made(3)
			const hero = world.spawn('caster', PLAYER, { x: 20, z: 20 })
			hero.abilities.find((ability) => ability.id === 'hunt')!.level = level
			const prey = [0, 1, 2, 3].map((i) => world.spawn('dummy', ENEMY, { x: 22 + i, z: 22 }))
			const unmarked = world.spawn('dummy', ENEMY, { x: 21, z: 20 })
			world.step()
			for (const each of prey) applyBuff(world, each, 'marked', undefined, hero)
			cast(world, hero, 'hunt')
			run(world, 0.5, () => prey.some((each) => lost(each) > 0))
			expect(lost(unmarked)).toBe(0)
			return prey.map(lost)
		}
		const once = await hunt(1)
		expect(once.filter((amount) => amount === 40)).toHaveLength(1)
		expect(await hunt(1)).toEqual(once)
		expect((await hunt(2)).filter((amount) => amount === 40)).toHaveLength(2)
	})

	it('checkRules: a limit with no area, a limit under 1, a buff no one has in a where', () => {
		const odd: Rules = {
			...game,
			abilities: [
				...abilities,
				{ id: 'odd-limit', name: 'Odd', target: 'unit', effects: [{ type: 'damage', amount: 1, limit: 2 }] },
				{ id: 'no-limit', name: 'None', target: 'none', effects: [{ type: 'damage', amount: 1, radius: 4, limit: 0 }] },
				{ id: 'typo', name: 'Typo', target: 'none', effects: [{ type: 'damage', amount: 1, radius: 4, where: { buff: 'markd' } }] }
			]
		}
		const problems = checkRules(odd)
		const at = (where: string) => problems.find((problem) => problem.where?.includes(where) && problem.where.startsWith('abilities'))
		expect(problems.some((problem) => /odd-limit|abilities\[5\]/.test(problem.where ?? '') && /no radius or shape/.test(problem.message))).toBe(true)
		expect(problems.some((problem) => /under 1 it hits nothing/.test(problem.message))).toBe(true)
		expect(problems.some((problem) => problem.level === 'error' && problem.id === 'markd')).toBe(true)
		expect(at('.where.buff')).toBeDefined()
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('the Data panel offers where, sort and limit on every effect', () => {
		const paths = effectFields(game, 'damage').map((field) => field.path)
		expect(paths).toEqual(expect.arrayContaining(['where.buff', 'where.healthBelow', 'where.notTags', 'sort', 'limit']))
	})
})

/**
 * Who a player's blows and harmful effects reach among the creeps (wave 3, track K): the creeps' player is everyone's
 * enemy (`PlayerInit.creeps`, its own team), so what strikes enemies strikes a camp too: an attack, cleave, an area, a
 * zone, an aura that harms, a missile that springs on, a spell aimed at one. What is nobody's (the neutral player's: a
 * shop, a critter) is no one's enemy and is left alone by all of it, as are allies and a player's own. In a lanes game,
 * the other side's minions are enemies beside the creeps. A game says otherwise with `sides.setRelation`, and every one
 * of them follows. The same game twice and from a save
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type Entity,
	hasBuff,
	MAP_CREEPS,
	type PlayerInit,
	type Rules,
	spawnCamp,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const ME = 1
const FOE = 2
const FRIEND = 3
const CREEPS = MAP_CREEPS

const PLAYERS: PlayerInit[] = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
	{ id: ME, name: 'Me', team: 1, color: [0, 0, 1] },
	{ id: FOE, name: 'Foe', team: 2, color: [1, 0, 0] },
	{ id: FRIEND, name: 'Friend', team: 1, color: [0, 1, 0] },
	{ id: CREEPS, name: 'Creeps', team: 1000, color: [0.42, 0.36, 0.3], creeps: true }
]

const unit = (id: string, extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.4,
	stats: { health: 1000, moveSpeed: 0, armor: 0 },
	sight: 12,
	...extra
})

const abilities: AbilityDef[] = [
	{ id: 'nova', name: 'Nova', target: 'point', range: 20, effects: [{ type: 'damage', amount: 40, radius: 3, damageType: 'true' }] },
	{
		id: 'blight',
		name: 'Blight',
		target: 'point',
		range: 20,
		effects: [{ type: 'zone', duration: 1, radius: 3, effects: [{ type: 'buff', buff: 'blighted', duration: 0.5, radius: 3, affects: 'enemies' }] }]
	},
	{ id: 'withering', name: 'Withering', target: 'passive', effects: [{ type: 'aura', buff: 'withered', radius: 4 }] },
	{
		id: 'glaive',
		name: 'Glaive',
		target: 'unit',
		range: 20,
		targets: { enemies: true },
		effects: [
			{ type: 'missile', homing: true, speed: 30, bounce: { count: 8, range: 6 }, effects: [{ type: 'damage', amount: 10, damageType: 'true' }] }
		]
	},
	{ id: 'smite', name: 'Smite', target: 'unit', range: 20, targets: { enemies: true }, effects: [{ type: 'damage', amount: 25, damageType: 'true' }] }
]

const game: Rules = {
	id: 'creepTargets',
	name: 'Creep targets',
	units: [
		unit('axeman', {
			stats: { health: 1000, attackDamage: 40, attackSpeed: 1, attackRange: 0.4, moveSpeed: 0, armor: 0 },
			attacks: [{ damagePoint: 0.1, acquisitionRange: 0, cleave: { part: 0.5, radius: 4 } }]
		}),
		unit('mage', { abilities: ['nova', 'blight', 'glaive', 'smite'] }),
		unit('witch', { abilities: ['withering'] }),
		unit('dummy'),
		unit('critter'),
		{ id: 'shop', name: 'Shop', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 1000, armor: 0 }, sight: 6 }
	],
	abilities,
	buffs: [
		{ id: 'blighted', name: 'Blighted', harmful: true },
		{ id: 'withered', name: 'Withered', harmful: true }
	]
}

/** A camp of three creeps at (30, 30), and around it what must be left alone: an ally's, my own, a shop and a critter of nobody's; and an enemy's */
interface Field {
	world: World
	creeps: Entity[]
	ally: Entity
	own: Entity
	shop: Entity
	critter: Entity
	enemy: Entity
}

async function field(): Promise<Field> {
	const world = await testWorld(game, { players: PLAYERS.map((player) => ({ ...player })) })
	const camp = spawnCamp(world, CREEPS, { x: 30, z: 30 }, ['dummy', 'dummy', 'dummy'])
	const made: Field = {
		world,
		creeps: camp.members.map((id) => world.get(id)!),
		ally: world.spawn('dummy', FRIEND, { x: 31, z: 31.5 }),
		own: world.spawn('dummy', ME, { x: 29, z: 31.5 }),
		shop: world.spawn('shop', NEUTRAL, { x: 31, z: 28 }),
		critter: world.spawn('critter', NEUTRAL, { x: 29, z: 28.5 }),
		enemy: world.spawn('dummy', FOE, { x: 30, z: 31.8 })
	}
	run(world, 0.1)
	return made
}

const hurt = (entity: Entity) => entity.maxHealth - entity.health

/** Nothing reached what is not an enemy */
function spared(f: Field): void {
	for (const entity of [f.ally, f.own, f.shop, f.critter]) expect(hurt(entity), entity.def.id).toBe(0)
}

const cast = (world: World, caster: Entity, ability: string, aim: { target?: Entity; point?: { x: number; z: number } }) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		...(aim.target && { target: aim.target.id }),
		...(aim.point && { point: aim.point })
	})

describe('the creeps of a camp, to a player', () => {
	it('are enemies; what is nobody’s is not', async () => {
		const { world, creeps } = await field()
		expect(world.areEnemies(ME, CREEPS)).toBe(true)
		expect(world.areEnemies(FOE, CREEPS)).toBe(true)
		expect(world.areEnemies(ME, NEUTRAL)).toBe(false)
		expect(world.areEnemies(CREEPS, NEUTRAL)).toBe(false)
		expect(creeps).toHaveLength(3)
		world.dispose()
	})

	it('are attacked and cleaved: the creeps round the one struck take their part, the rest none', async () => {
		const f = await field()
		const [first] = f.creeps
		const axeman = f.world.spawn('axeman', ME, { x: first.pos.x - 0.85, z: first.pos.z })
		run(f.world, 0.1)
		order(f.world, [axeman], { type: 'attack', target: first.id })
		run(f.world, 3, () => hurt(first) > 0)
		expect(hurt(first)).toBe(40)
		for (const creep of f.creeps.slice(1)) expect(hurt(creep)).toBe(20)
		expect(hurt(f.enemy)).toBe(20)
		spared(f)
		f.world.dispose()
	})

	it('are struck by an area', async () => {
		const f = await field()
		const mage = f.world.spawn('mage', ME, { x: 22, z: 30 })
		run(f.world, 0.1)
		cast(f.world, mage, 'nova', { point: { x: 30, z: 30 } })
		run(f.world, 1)
		for (const creep of f.creeps) expect(hurt(creep)).toBe(40)
		expect(hurt(f.enemy)).toBe(40)
		spared(f)
		f.world.dispose()
	})

	it('are held by a zone, harmed by an aura, sprung on by a missile and aimed at by a spell', async () => {
		const f = await field()
		const mage = f.world.spawn('mage', ME, { x: 22, z: 30 })
		run(f.world, 0.1)
		cast(f.world, mage, 'blight', { point: { x: 30, z: 30 } })
		run(f.world, 0.3)
		for (const creep of f.creeps) expect(hasBuff(creep, 'blighted')).toBe(true)
		for (const entity of [f.ally, f.own, f.shop, f.critter]) expect(hasBuff(entity, 'blighted'), entity.def.id).toBe(false)
		// a glaive at one springs on to the rest of the camp and the enemy, and to nothing else
		cast(f.world, mage, 'glaive', { target: f.creeps[0] })
		run(f.world, 3)
		for (const creep of f.creeps) expect(hurt(creep)).toBeGreaterThan(0)
		expect(hurt(f.enemy)).toBeGreaterThan(0)
		spared(f)
		// a spell at one
		const before = hurt(f.creeps[1])
		cast(f.world, mage, 'smite', { target: f.creeps[1] })
		run(f.world, 1)
		expect(hurt(f.creeps[1])).toBe(before + 25)
		// an aura that harms, from the middle of them
		f.world.spawn('witch', ME, { x: 30, z: 30.6 })
		run(f.world, 1)
		for (const creep of f.creeps) expect(hasBuff(creep, 'withered')).toBe(true)
		expect(hasBuff(f.enemy, 'withered')).toBe(true)
		for (const entity of [f.ally, f.own, f.critter]) expect(hasBuff(entity, 'withered'), entity.def.id).toBe(false)
		f.world.dispose()
	})

	it('are the game’s to make no one’s enemies: a player set apart from them reaches them with nothing', async () => {
		const f = await field()
		f.world.sides.setRelation(ME, CREEPS, 'neutral')
		const mage = f.world.spawn('mage', ME, { x: 22, z: 30 })
		const [first] = f.creeps
		const axeman = f.world.spawn('axeman', ME, { x: first.pos.x - 0.85, z: first.pos.z })
		run(f.world, 0.1)
		cast(f.world, mage, 'nova', { point: { x: 30, z: 30 } })
		order(f.world, [axeman], { type: 'attack', target: first.id })
		run(f.world, 2)
		for (const creep of f.creeps) expect(hurt(creep)).toBe(0)
		// the enemy is still one
		expect(hurt(f.enemy)).toBe(40)
		f.world.dispose()
	})
})

describe('in a lanes game', () => {
	it('the other side’s minions are enemies beside the creeps; one’s own side’s are not', async () => {
		const world = await testWorld(game, { players: PLAYERS.map((player) => ({ ...player })) })
		// a lane's fight at a camp's edge: minions of both sides, an ally's, and the creeps
		const mine = [world.spawn('dummy', ME, { x: 28, z: 30 }), world.spawn('dummy', FRIEND, { x: 28, z: 31 })]
		const theirs = [world.spawn('dummy', FOE, { x: 31, z: 30 }), world.spawn('dummy', FOE, { x: 31, z: 31 })]
		const camp = spawnCamp(world, CREEPS, { x: 30, z: 28 }, ['dummy', 'dummy'])
		const mage = world.spawn('mage', ME, { x: 22, z: 30 })
		const rival = world.spawn('mage', FOE, { x: 38, z: 30 })
		run(world, 0.1)
		cast(world, mage, 'nova', { point: { x: 30, z: 29.5 } })
		run(world, 1)
		for (const minion of theirs) expect(hurt(minion)).toBe(40)
		for (const id of camp.members) expect(hurt(world.get(id)!)).toBe(40)
		for (const minion of mine) expect(hurt(minion)).toBe(0)
		// and the same from the other side
		cast(world, rival, 'nova', { point: { x: 30, z: 29.5 } })
		run(world, 1)
		for (const minion of mine) expect(hurt(minion)).toBe(40)
		for (const minion of theirs) expect(hurt(minion)).toBe(40)
		for (const id of camp.members) expect(hurt(world.get(id)!)).toBe(80)
		world.dispose()
	})
})

describe('a fight at a camp', () => {
	it('comes out the same twice and from a save', async () => {
		const make = async () => {
			const f = await field()
			const [first] = f.creeps
			const axeman = f.world.spawn('axeman', ME, { x: first.pos.x - 0.85, z: first.pos.z })
			const mage = f.world.spawn('mage', ME, { x: 22, z: 30 })
			f.world.spawn('witch', ME, { x: 30, z: 30.6 })
			order(f.world, [axeman], { type: 'attack', target: first.id })
			cast(f.world, mage, 'blight', { point: { x: 30, z: 30 } })
			cast(f.world, mage, 'glaive', { target: f.creeps[1] })
			return f.world
		}
		const report = await checkDeterminism(make, { ticks: 240, from: 30, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

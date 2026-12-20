/**
 * The fixture game: the smallest game the engine's kit has a part for each of its roles in (a hall and its workers,
 * supply, a barracks of a fighter and an archer, a tower, an altar and a hero, a gold mine and trees, a creep, an
 * upgrade, abilities and items), for the engine's own tests and a game's. Its numbers are round (health 100 or 200,
 * damage 10, speed 4) so that what a test expects reads as what it means: a soldier hits an archer ten times
 */
import type { AbilityDef, BuffDef, ItemDef, UnitTypeDef, UpgradeDef } from './defs'
import type { Rules } from './game'
import { createMap, type GameMap } from './map'
import { dist, type Vec2 } from './math'
import { heroesPack } from './packs/heroes'
import type { PlayerId } from './entity'
import type { World } from './world'

const worker: UnitTypeDef = {
	id: 'worker',
	name: 'Worker',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 100, attackDamage: 5, attackSpeed: 1, attackRange: 0.5, moveSpeed: 4 },
	sight: 8,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0, targets: ['unit', 'building'] }],
	cost: { gold: 50 },
	supply: 1,
	buildTime: 10,
	harvester: { capacity: 10, gatherTime: 1 },
	builds: ['hall', 'supply', 'barracks', 'tower', 'altar']
}

const soldier: UnitTypeDef = {
	id: 'soldier',
	name: 'Soldier',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 0.5, armor: 10, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8 }],
	cost: { gold: 100 },
	supply: 2,
	buildTime: 10,
	abilities: ['guard']
}

const archer: UnitTypeDef = {
	id: 'archer',
	name: 'Archer',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 100, attackDamage: 10, attackSpeed: 1, attackRange: 6, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 20, targets: ['ground', 'air'] }],
	cost: { gold: 100, lumber: 20 },
	supply: 2,
	buildTime: 10
}

const hero: UnitTypeDef = {
	id: 'hero',
	name: 'Hero',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 300, mana: 100, manaRegen: 1, attackDamage: 20, attackSpeed: 1, attackRange: 0.5, armor: 10, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8 }],
	hero: { growth: { stats: { health: 20, mana: 10, attackDamage: 2 } }, learns: ['heal', 'guard'] },
	inventory: 6,
	cost: { gold: 400, lumber: 100 },
	supply: 5,
	buildTime: 40
}

const creep: UnitTypeDef = {
	id: 'creep',
	name: 'Creep',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 0.5, moveSpeed: 3 },
	sight: 8,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 5 }],
	level: 1,
	bounty: [10, 10],
	xp: 20
}

const hall: UnitTypeDef = {
	id: 'hall',
	name: 'Hall',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1500, armor: 10 },
	sight: 12,
	cost: { gold: 400, lumber: 200 },
	buildTime: 40,
	supplyGiven: 10,
	trains: ['worker'],
	dropOff: true,
	upgradesTo: 'keep'
}

const keep: UnitTypeDef = {
	...hall,
	id: 'keep',
	name: 'Keep',
	stats: { health: 2000, armor: 10 },
	cost: { gold: 300, lumber: 200 },
	provides: ['hall'],
	upgradesTo: undefined
}

const supply: UnitTypeDef = {
	id: 'supply',
	name: 'Supply',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 500, armor: 10 },
	sight: 6,
	cost: { gold: 50 },
	buildTime: 10,
	supplyGiven: 10
}

const barracks: UnitTypeDef = {
	id: 'barracks',
	name: 'Barracks',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000, armor: 10 },
	sight: 9,
	cost: { gold: 150, lumber: 50 },
	buildTime: 20,
	trains: ['soldier', 'archer'],
	researches: ['armour']
}

const tower: UnitTypeDef = {
	id: 'tower',
	name: 'Tower',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 500, attackDamage: 20, attackSpeed: 1, attackRange: 8, armor: 10 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 20, targets: ['ground', 'air'] }],
	cost: { gold: 100, lumber: 50 },
	buildTime: 20,
	requires: ['barracks']
}

const altar: UnitTypeDef = {
	id: 'altar',
	name: 'Altar',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000, armor: 10 },
	sight: 9,
	cost: { gold: 200, lumber: 50 },
	buildTime: 30,
	trains: ['hero'],
	revives: true
}

const mine: UnitTypeDef = {
	id: 'mine',
	name: 'Mine',
	kind: 'resource',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	resource: { id: 'gold', amount: 10000, slots: 1, entered: true }
}

const tree: UnitTypeDef = {
	id: 'tree',
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	fellable: true,
	resource: { id: 'lumber', amount: 50, slots: 1, gatherTime: 5 }
}

const armour: UpgradeDef = {
	id: 'armour',
	name: 'Armour',
	description: '+10 armor for soldiers and archers',
	cost: { gold: 100, lumber: 50 },
	researchTime: 20,
	maxLevel: 2,
	effects: [{ units: ['soldier', 'archer'], stats: { armor: 10 } }]
}

const guarded: BuffDef = { id: 'guarded', name: 'Guarded', description: '+20 armor', duration: 10, stats: { armor: 20 } }

const abilities: AbilityDef[] = [
	{
		id: 'heal',
		name: 'Heal',
		description: 'Heals a friendly unit for 100 or 200',
		target: 'unit',
		targets: { allies: true, self: false },
		manaCost: 10,
		cooldown: 5,
		range: 6,
		effects: [{ type: 'heal', amount: [100, 200] }]
	},
	{
		id: 'guard',
		name: 'Guard',
		description: '+20 armor for 10 seconds',
		target: 'none',
		cooldown: 10,
		effects: [{ type: 'buff', buff: 'guarded', on: 'caster' }]
	},
	{ id: 'drink', name: 'Drink', description: 'Heals 100', target: 'none', cooldown: 10, effects: [{ type: 'heal', amount: 100, on: 'caster' }] }
]

const items: ItemDef[] = [
	{ id: 'sword', name: 'Sword', description: '+10 attack damage', tier: 'basic', cost: { gold: 100 }, bonus: { stats: { attackDamage: 10 } } },
	{ id: 'potion', name: 'Potion', description: 'Heals 100 when drunk', tier: 'consumable', cost: { gold: 50 }, charges: 1, ability: 'drink' }
]

/** A hall where a player starts, and five workers on the side of the closest mine */
function placeStartingBase(world: World, player: PlayerId, at: Vec2): void {
	const base = world.spawn('hall', player, at)
	let closest: Vec2 | undefined
	for (const entity of world.entities.values()) {
		if (entity.def.resource?.id !== 'gold' || dist(entity.pos, base.pos) > 20) continue
		if (!closest || dist(entity.pos, base.pos) < dist(closest, base.pos)) closest = entity.pos
	}
	const towards = closest ? { x: Math.sign(closest.x - at.x), z: Math.sign(closest.z - at.z) } : { x: 1, z: 0 }
	for (let i = 0; i < 5; i++)
		world.spawn('worker', player, { x: at.x + towards.x * 4 + (i - 2) * towards.z, z: at.z + towards.z * 4 + (i - 2) * towards.x })
}

/**
 * The fixture game (see the top of this file): every role of the kit, with round numbers. Gold and lumber, 1000 of each
 * to start with; a hall and five workers at each start; heroes on (`heroesPack`); no fog explored at the start. A new
 * one each time, for a test to change
 *
 * @beta
 */
export function fixtureGame(): Rules {
	return {
		id: 'fixture',
		name: 'Fixture',
		version: '1.0.0',
		units: [worker, soldier, archer, hero, creep, hall, keep, supply, barracks, tower, altar, mine, tree].map((def) => structuredClone(def)),
		upgrades: [structuredClone(armour)],
		abilities: structuredClone(abilities),
		buffs: [structuredClone(guarded)],
		items: structuredClone(items),
		resources: [
			{ id: 'gold', name: 'Gold', start: 1000 },
			{ id: 'lumber', name: 'Lumber', start: 1000 }
		],
		currency: 'gold',
		packs: [heroesPack()],
		startingBase: { spawn: placeStartingBase }
	}
}

/**
 * A map of the fixture game, 64 cells a side: two players, starting at opposite corners (12, 12 and 52, 52), a gold
 * mine and a row of trees by each start, and a camp of three creeps in the middle
 *
 * @beta
 */
export function fixtureMap(): GameMap {
	const map = createMap({ name: 'Fixture', width: 64, depth: 64, game: 'fixture' })
	map.players[0].start = { x: 12, z: 12 }
	map.players[1].start = { x: 52, z: 52 }
	let id = 1
	const object = (type: string, x: number, z: number) => map.objects.push({ id: id++, type, owner: 0, x, z, facing: 0, scale: 1 })
	object('mine', 12, 22)
	object('mine', 52, 42)
	for (let i = 0; i < 6; i++) {
		object('tree', 22.5 + i, 4.5)
		object('tree', 36.5 + i, 59.5)
	}
	map.camps.push({ id: id++, x: 32, z: 32, units: ['creep', 'creep', 'creep'] })
	return map
}

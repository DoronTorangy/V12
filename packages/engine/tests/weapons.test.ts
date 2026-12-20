/**
 * A second weapon (RV57): a unit type's `attacks`, as the classic RTS two. Against each target the first that reaches it
 * (or the one the game picks, `RuleSettings.combat.pickAttack`), each with its own numbers by the stats it names
 * (`AttackDef.stats`), its own damage type and attack type; one swing at a time, the cooldown that of the one that hit
 */
import { damaged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	attackTiming,
	canAttack,
	createRegistry,
	decodeSave,
	editableFields,
	encodeSave,
	fighting,
	type Rules,
	loadWorld,
	pickAttack,
	rangeAgainst,
	saveWorld,
	type UnitTypeDef,
	type World,
	type WorldEvents
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** A hunter: a blade for the ground, and a bow for the air alone, with its own damage, speed and reach */
const hunter: UnitTypeDef = {
	id: 'hunter',
	name: 'Hunter',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 500, attackDamage: 10, attackSpeed: 1, attackRange: 0.5, airDamage: 30, airSpeed: 2, airRange: 6 },
	sight: 12,
	attacks: [
		{ damagePoint: 0.2, acquisitionRange: 8 },
		{
			damagePoint: 0.1,
			acquisitionRange: 9,
			projectileSpeed: 8,
			targets: ['air'],
			stats: { damage: 'airDamage', speed: 'airSpeed', range: 'airRange' }
		}
	]
}
/** Siege: one weapon, for what is on the ground, from afar */
const siege: UnitTypeDef = {
	id: 'siege',
	name: 'Siege',
	kind: 'unit',
	radius: 0.7,
	stats: { health: 500, attackDamage: 50, attackSpeed: 0.5, attackRange: 10 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 10, projectileSpeed: 40, targets: ['ground'] }]
}
const bird: UnitTypeDef = {
	id: 'bird',
	name: 'Bird',
	kind: 'unit',
	radius: 0.5,
	flying: true,
	stats: { health: 5000 },
	sight: 4
}
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 5000 }, sight: 4 }

const game: Rules = {
	id: 'weapons',
	name: 'Weapons',
	units: [hunter, siege, bird, dummy],
	stats: [
		{ id: 'airDamage', name: 'Air damage' },
		{ id: 'airSpeed', name: 'Air speed', format: 'decimal' },
		{ id: 'airRange', name: 'Air range', format: 'decimal' }
	]
}

/** What each target took, blow by blow */
function blows(world: World): Map<number, number[]> {
	const taken = new Map<number, number[]>()
	world.events.on(damaged, (event: WorldEvents['damaged']) => {
		const list = taken.get(event.target.id) ?? []
		list.push(event.amount)
		taken.set(event.target.id, list)
	})
	return taken
}

describe('a unit with two weapons', () => {
	it('picks the one that reaches the target, with that one’s range and timing', async () => {
		const world = await testWorld(game)
		const unit = world.spawn('hunter', PLAYER, { x: 20, z: 20 })
		const flyer = world.spawn('bird', ENEMY, { x: 24, z: 20 })
		const walker = world.spawn('dummy', ENEMY, { x: 20, z: 24 })
		expect(pickAttack(world, unit, walker)).toBe(0)
		expect(pickAttack(world, unit, flyer)).toBe(1)
		expect(rangeAgainst(world, unit, walker)).toBe(0.5)
		expect(rangeAgainst(world, unit, flyer)).toBe(6)
		expect(attackTiming(world, unit).period).toBe(1)
		expect(attackTiming(world, unit, 1).period).toBe(0.5)
		expect(canAttack(world, unit, flyer)).toBe(true)
		// how far it looks: the farther of its two
		expect(world.settings.combat.acquisitionRange(world, unit)).toBe(9)
	})

	it('shoots the air with its bow, its damage and its type, and strikes the ground with its blade', async () => {
		const world = await testWorld(game)
		const taken = blows(world)
		const unit = world.spawn('hunter', PLAYER, { x: 20, z: 20 })
		const flyer = world.spawn('bird', ENEMY, { x: 24, z: 20 })
		// a tick to be seen first: an order at what its owner does not see is dropped
		world.step()
		order(world, [unit], { type: 'attack', target: flyer.id })
		run(world, 3)
		// 30 from the bow, twice a second, from where it stands: it has no feet
		const shots = taken.get(flyer.id) ?? []
		expect(shots.length).toBeGreaterThanOrEqual(5)
		expect(shots.length).toBeLessThanOrEqual(6)
		expect(new Set(shots)).toEqual(new Set([30]))
		expect(unit.get(fighting)?.weapon).toBe(1)

		const walker = world.spawn('dummy', ENEMY, { x: 20.9, z: 20 })
		world.step()
		order(world, [unit], { type: 'attack', target: walker.id })
		run(world, 3)
		// 10 from the blade, once a second
		const cuts = taken.get(walker.id) ?? []
		expect(cuts.length).toBeGreaterThanOrEqual(2)
		expect(cuts.length).toBeLessThanOrEqual(3)
		expect(new Set(cuts)).toEqual(new Set([10]))
		expect(unit.get(fighting)?.weapon).toBe(0)
	})

	it('does as the game picks (`pickAttack`): the bow at the ground too', async () => {
		const bows: Rules = { ...game, settings: { combat: { pickAttack: () => 1 } } }
		const world = await testWorld(bows)
		const taken = blows(world)
		const unit = world.spawn('hunter', PLAYER, { x: 20, z: 20 })
		const walker = world.spawn('dummy', ENEMY, { x: 25, z: 20 })
		expect(rangeAgainst(world, unit, walker)).toBe(6)
		world.step()
		order(world, [unit], { type: 'attack', target: walker.id })
		run(world, 2)
		expect(new Set(taken.get(walker.id))).toEqual(new Set([30]))
	})
})

describe('a siege weapon', () => {
	it('reaches only the ground: never the air, and what is on the ground from afar', async () => {
		const world = await testWorld(game)
		const taken = blows(world)
		const engine = world.spawn('siege', PLAYER, { x: 20, z: 20 })
		const flyer = world.spawn('bird', ENEMY, { x: 26, z: 20 })
		const walker = world.spawn('dummy', ENEMY, { x: 20, z: 28 })
		expect(canAttack(world, engine, flyer)).toBe(false)
		expect(pickAttack(world, engine, flyer)).toBe(-1)
		expect(canAttack(world, engine, walker)).toBe(true)
		// left to itself, it takes what it can hit
		run(world, 5)
		expect(taken.get(flyer.id)).toBeUndefined()
		expect(taken.get(walker.id)?.length).toBeGreaterThanOrEqual(2)
		// told to hit the bird, it cannot
		order(world, [engine], { type: 'attack', target: flyer.id })
		run(world, 2)
		expect(taken.get(flyer.id)).toBeUndefined()
	})
})

describe('the second weapon in a save', () => {
	/** A hunter at a bird and a dummy, both in reach: its bow's swing and shots under way when it is saved */
	async function fight(): Promise<World> {
		const world = await testWorld(game)
		const unit = world.spawn('hunter', PLAYER, { x: 20, z: 20 })
		const flyer = world.spawn('bird', ENEMY, { x: 24, z: 20 })
		world.spawn('dummy', ENEMY, { x: 20.9, z: 20 })
		// a tick to be seen first: an order at what its owner does not see is dropped
		world.step()
		order(world, [unit], { type: 'attack', target: flyer.id })
		return world
	}

	it('keeps which weapon swings, and its shots in the air', async () => {
		const world = await fight()
		const unit = [...world.entities.values()].find((entity) => entity.def.id === 'hunter')!
		// a swing begun while a shot of the one before is still on its way
		run(world, 3, () => unit.get(fighting)!.swing > 0 && world.projectiles.length > 0)
		expect(unit.get(fighting)!.weapon).toBe(1)
		expect(world.projectiles[0].weapon).toBe(1)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const again = loaded.get(unit.id)!
		expect(again.get(fighting)).toEqual(unit.get(fighting))
		expect(loaded.projectiles).toEqual(world.projectiles)
	})

	it('comes out the same, twice and on from a save', async () => {
		expect(await checkDeterminism(fight, { ticks: 300, from: 40, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})

describe('the definition', () => {
	it('is refused with a stat the game has not got', () => {
		const typo: UnitTypeDef = { ...hunter, id: 'typo', attacks: [hunter.attacks![0], { ...hunter.attacks![1], stats: { damage: 'airDamge' } }] }
		expect(() => createRegistry({ ...game, units: [...game.units, typo] })).toThrow(/Attack 2 of "typo" reads the stat "airDamge"/)
	})

	it('has its attacks’ fields in the editor, each attack by place under its own heading', () => {
		const fields = editableFields({ editable: 'all' }, 'units', hunter)
		expect(fields.find((field) => field.path === 'attacks.1.acquisitionRange')).toMatchObject({ name: 'acquisitionRange', group: 'attacks 2' })
		expect(fields.find((field) => field.path === 'attacks.1.stats.damage')).toMatchObject({ kind: 'text', group: 'attacks 2' })
	})
})

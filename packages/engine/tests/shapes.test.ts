/**
 * Shapes for areas (E2E-PLAN AB10): what an effect covers, `EffectCommon.shape` (`circle`, `cone`, `line`, `rect`,
 * `ring`, `arc`, `cross`) turned from the caster to where it was aimed, for every effect and inside zones; the aim drawn
 * the same (`aimOf`). Breath of Fire, Shockwave, Axeman's Decimate, Harpooner's Drowning Cross, a crescent and a wall of fire
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	aimOf,
	checkRules,
	effectArea,
	effectFields,
	type Entity,
	inArea,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], moveSpeed = 4): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

const abilities: AbilityDef[] = [
	// the Brewmaster's Breath of Fire: a fan in front of him, the way it was aimed
	{
		id: 'breath',
		name: 'Breath of Fire',
		target: 'point',
		range: 6,
		effects: [{ type: 'damage', amount: 100, damageType: 'true', shape: 'cone', length: 6, angle: Math.PI / 2 }]
	},
	// a chieftain's Shockwave, all at once: a line from him, a unit wide either side
	{
		id: 'shockwave',
		name: 'Shockwave',
		target: 'direction',
		range: 12,
		effects: [{ type: 'damage', amount: 100, damageType: 'true', shape: 'line', length: 12, width: 1 }]
	},
	// Axeman's Decimate: the blade hurts, the handle does not
	{
		id: 'decimate',
		name: 'Decimate',
		target: 'none',
		effects: [{ type: 'damage', amount: 100, damageType: 'true', shape: 'ring', radius: 4.25, width: 2 }]
	},
	// Harpooner's Drowning Cross: an X where it lands
	{
		id: 'below',
		name: 'Drowning Cross',
		target: 'point',
		range: 12,
		effects: [{ type: 'damage', amount: 100, damageType: 'true', shape: 'cross', length: 8, width: 0.6 }]
	},
	// a crescent: a quarter of a ring in front, five out
	{
		id: 'crescent',
		name: 'Crescent',
		target: 'direction',
		range: 5,
		effects: [{ type: 'damage', amount: 100, damageType: 'true', shape: 'arc', radius: 5, width: 1, angle: Math.PI / 2 }]
	},
	// a wall of fire laid along the way it was aimed, burning for two seconds
	{
		id: 'firewall',
		name: 'Wall of Fire',
		target: 'point',
		range: 12,
		effects: [{ type: 'zone', duration: 2, effects: [{ type: 'damage', amount: 10, damageType: 'true', shape: 'rect', length: 6, width: 0.5 }] }]
	}
]

const game: Rules = {
	id: 'shapes',
	name: 'Shapes',
	units: [unit('hero', abilities.map((ability) => ability.id)), unit('dummy', [], 0)],
	abilities
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(): Promise<World> {
	const world = await testWorld(game, { size: 64 })
	worlds.push(world)
	return world
}

const cast = (world: World, caster: Entity, ability: string, point?: Vec2) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point: point ?? { x: caster.pos.x, z: caster.pos.z } })

const hurt = (entity: Entity) => entity.health < entity.maxHealth

/** A caster at (20, 30) and dummies at the places given, the cast, and who was hurt */
async function struck(ability: string, at: Vec2[], point?: Vec2, facing?: number): Promise<boolean[]> {
	const world = await made()
	const caster = world.spawn('hero', PLAYER, { x: 20, z: 30 })
	if (facing !== undefined) caster.facing = facing
	const dummies = at.map((place) => world.spawn('dummy', ENEMY, place))
	world.step()
	cast(world, caster, ability, point)
	run(world, 1, () => dummies.some(hurt))
	world.step()
	return dummies.map(hurt)
}

describe('the shapes of what an effect covers', () => {
	it('Breath of Fire: a fan the way it was aimed, not behind, not beside, not past its length', async () => {
		// aimed along +x: in front 4 away, 3 out at 30 degrees, behind, beside, 7 in front
		expect(
			await struck(
				'breath',
				[
					{ x: 24, z: 30 },
					{ x: 22.6, z: 31.5 },
					{ x: 16, z: 30 },
					{ x: 20, z: 34 },
					{ x: 27, z: 30 }
				],
				{ x: 25, z: 30 }
			)
		).toEqual([true, true, false, false, false])
	})

	it('Shockwave: a line from the caster, a unit out either side, its whole length', async () => {
		expect(
			await struck(
				'shockwave',
				[
					{ x: 31, z: 30 },
					{ x: 26, z: 31.3 },
					{ x: 26, z: 32.5 },
					{ x: 14, z: 30 }
				],
				{ x: 30, z: 30 }
			)
		).toEqual([true, true, false, false])
	})

	it('Decimate: the ring around the caster hurts, its middle does not', async () => {
		expect(
			await struck('decimate', [
				{ x: 23.5, z: 30 },
				{ x: 20, z: 26.5 },
				{ x: 21, z: 30 },
				{ x: 26, z: 30 }
			])
		).toEqual([true, true, false, false])
	})

	it('Drowning Cross: an X at the spot, turned an eighth from the way it was aimed', async () => {
		// aimed at (28, 30) along +x: its bars run corner to corner, not straight on
		expect(
			await struck(
				'below',
				[
					{ x: 30, z: 32 },
					{ x: 26, z: 32 },
					{ x: 30, z: 28 },
					{ x: 30.5, z: 30 },
					{ x: 28, z: 32.3 }
				],
				{ x: 28, z: 30 }
			)
		).toEqual([true, true, true, false, false])
	})

	it('a crescent: a stretch of a ring in front, not what is near, not behind', async () => {
		expect(
			await struck(
				'crescent',
				[
					{ x: 24.5, z: 30 },
					{ x: 23.2, z: 33.2 },
					{ x: 22, z: 30 },
					{ x: 15.5, z: 30 }
				],
				{ x: 30, z: 30 }
			)
		).toEqual([true, true, false, false])
	})

	it('a fan aimed at the feet faces the way the caster does', async () => {
		expect(await struck('breath', [{ x: 20, z: 34 }, { x: 24, z: 30 }], undefined, 0)).toEqual([true, false])
	})
})

describe('a zone of a shape', () => {
	it('a wall of fire keeps the way it was cast while the caster walks off: along it burns, across does not', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const along = world.spawn('dummy', ENEMY, { x: 30, z: 30 })
		const across = world.spawn('dummy', ENEMY, { x: 28, z: 31.5 })
		world.step()
		cast(world, caster, 'firewall', { x: 28, z: 30 })
		run(world, 1, () => world.zones.length > 0)
		// off the other way: the wall does not turn with it
		order(world, [caster], { type: 'move', point: { x: 20, z: 45 } })
		run(world, 2.5)
		expect(along.maxHealth - along.health).toBe(80)
		expect(hurt(across)).toBe(false)
	})

	it('comes out the same twice and from a save while the wall burns', async () => {
		const make = async () => {
			const world = await made()
			const caster = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			world.spawn('dummy', ENEMY, { x: 30, z: 30 })
			world.spawn('dummy', ENEMY, { x: 28, z: 31.5 })
			world.step()
			cast(world, caster, 'firewall', { x: 28, z: 30 })
			run(world, 0.5, () => world.zones.length > 0)
			order(world, [caster], { type: 'move', point: { x: 20, z: 45 } })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the aim, the code twin, the checks and the Data panel', () => {
	it('aimOf draws what the effects cover', () => {
		const of = (id: string) => aimOf(game.abilities!.find((ability) => ability.id === id)!, 1)
		expect(of('breath')).toEqual({ shape: 'cone', length: 6, angle: Math.PI / 2 })
		expect(of('shockwave')).toEqual({ shape: 'line', length: 12, width: 1 })
		expect(of('decimate')).toEqual({ shape: 'ring', radius: 4.25, width: 2 })
		expect(of('below')).toEqual({ shape: 'cross', length: 8, width: 0.6 })
		expect(of('crescent')).toEqual({ shape: 'arc', radius: 5, angle: Math.PI / 2, width: 1 })
		expect(of('firewall')).toEqual({ shape: 'rect', length: 6, width: 0.5 })
	})

	it('effectArea and inArea: what a game asks for its own effect', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const ability = world.registry.ability('breath')
		const area = effectArea({ world, caster, ability, level: 1, point: { x: 25, z: 30 } }, ability.effects[0])!
		expect(area).toMatchObject({ shape: 'cone', x: 20, z: 30, length: 6 })
		expect(inArea(area, { x: 24, z: 30 })).toBe(true)
		expect(inArea(area, { x: 16, z: 30 }, 0.5)).toBe(false)
		// turned another way, by the context's heading
		const behind = effectArea({ world, caster, ability, level: 1, point: { x: 25, z: 30 }, heading: -Math.PI / 2 }, ability.effects[0])!
		expect(inArea(behind, { x: 16, z: 30 })).toBe(true)
	})

	it('checkRules: a shape misspelt, a cone with no angle', () => {
		const problems = checkRules({
			...game,
			abilities: [
				{ id: 'a', name: 'A', target: 'point', effects: [{ type: 'damage', amount: 1, shape: 'cnoe' as 'cone', length: 3, angle: 1 }] },
				{ id: 'b', name: 'B', target: 'point', effects: [{ type: 'damage', amount: 1, shape: 'cone', length: 3 }] }
			]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'error', where: 'abilities.a.effects[0].shape', message: expect.stringContaining('"cone"') }),
				expect.objectContaining({ level: 'warning', where: 'abilities.b.effects[0].angle' })
			])
		)
	})

	it('the Data panel offers the shape and its sizes on every effect', () => {
		for (const type of ['damage', 'buff', 'zone']) {
			const paths = effectFields(game, type).map((field) => field.path)
			expect(paths).toEqual(expect.arrayContaining(['shape', 'length', 'width', 'angle']))
		}
	})
})

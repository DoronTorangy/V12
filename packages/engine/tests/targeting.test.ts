/**
 * Escape hatch IV (E2E-PLAN AB4): how an ability is aimed. Two points (`vector`: where it starts, and the way it goes
 * from there), the shapes a ring and an arc, and a game's own way of aiming (`defineTargeting`: what may be aimed at,
 * where the effects go, what the indicator draws). Inventor's Death Ray, Tinkerer's Firestorm Line, Icebird's Crystallize
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	aimKind,
	aimOf,
	checkRules,
	defineEffect,
	defineTargeting,
	type EffectDef,
	type Entity,
	messageSent,
	type Rules,
	runEffects,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

declare module '@v12-engine/engine' {
	interface AbilityTargetings {
		/** Icebird's wall: a point on open ground, across the way from the caster */
		aimWall: true
	}
	interface EffectTypes {
		/** Tinkerer's R: zones laid from where it starts the way of the second point */
		aimEqualizer: { effects?: EffectDef[] }
	}
}

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[]): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

/** Three zones, two apart, from the first point on the way of the second */
const equalizer = defineEffect({
	type: 'aimEqualizer',
	run: (context, effect) => {
		const from = context.origin && !('pos' in context.origin) ? context.origin : context.caster.pos
		const dx = context.point.x - from.x
		const dz = context.point.z - from.z
		const length = Math.hypot(dx, dz) || 1
		for (let i = 0; i < 3; i++) {
			const point = { x: from.x + (dx / length) * i * 2, z: from.z + (dz / length) * i * 2 }
			runEffects({ ...context, point }, [{ type: 'zone', duration: 1, radius: 1, effects: effect.effects }])
		}
	}
})

/** Icebird's Crystallize: on open ground only, its wall across the way she looks at it */
const wall = defineTargeting({
	id: 'aimWall',
	like: 'point',
	check: (world, _caster, _ability, { point }) =>
		point && world.spatial.query(point.x, point.z, 1.5, []).some((entity) => entity.alive && entity.isUnit) ? { key: 'notOpenGround' } : undefined,
	indicator: ({ from, pointer }) => {
		if (!pointer) return undefined
		const heading = Math.atan2(pointer.x - from.x, pointer.z - from.z)
		// a line across: turned a quarter from the way it is aimed, from one end to the other
		const across = heading + Math.PI / 2
		return [
			{ shape: 'line', length: 4, width: 0.4, at: { x: pointer.x - Math.sin(across) * 2, z: pointer.z - Math.cos(across) * 2 }, heading: across }
		]
	}
})

const abilities: AbilityDef[] = [
	// Inventor's E: a ray from where it starts, the way of the second point
	{
		id: 'deathRay',
		name: 'Death Ray',
		target: 'vector',
		range: 6,
		aim: { shape: 'line', length: 7, width: 0.6 },
		effects: [{ type: 'missile', speed: 30, distance: 7, radius: 0.6, effects: [{ type: 'damage', amount: 90, damageType: 'true' }] }]
	},
	{
		id: 'equalizer',
		name: 'Firestorm Line',
		target: 'vector',
		range: 10,
		effects: [{ type: 'aimEqualizer', effects: [{ type: 'damage', amount: 10, radius: 1, damageType: 'true' }] }]
	},
	{ id: 'crystallize', name: 'Crystallize', target: 'aimWall', range: 10, effects: [{ type: 'spawn', unit: 'ice', duration: 5 }] },
	{ id: 'storm', name: 'Storm', target: 'point', range: 10, aim: { shape: 'ring', radius: 4, width: 1.5 }, effects: [] },
	{ id: 'sweep', name: 'Sweep', target: 'direction', range: 10, aim: { shape: 'arc', radius: [3, 4], angle: Math.PI / 2, width: 1 }, effects: [] }
]

const game: Rules = {
	id: 'aiming',
	name: 'Aiming',
	units: [unit('champion', ['deathRay', 'equalizer', 'crystallize']), unit('dummy', []), unit('ice', [])],
	abilities,
	effects: [equalizer],
	targetings: [wall]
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

const cast = (world: World, caster: Entity, ability: string, point: Vec2, to?: Vec2) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point, ...(to && { to }) })

describe('two points (vector)', () => {
	it('Death Ray goes off from the first point the way of the second, hitting what is on that way only', async () => {
		const world = await made()
		const inventor = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		// across from her: the ray starts beside them and runs along z
		const onIt = world.spawn('dummy', ENEMY, { x: 14, z: 34 })
		const behind = world.spawn('dummy', ENEMY, { x: 14, z: 27 })
		world.step()
		cast(world, inventor, 'deathRay', { x: 14, z: 30 }, { x: 14, z: 31 })
		run(world, 0.2, () => world.missiles.length > 0)
		expect(world.missiles[0]).toMatchObject({ x: 14, z: 30 })
		const state = inventor.abilities.find((known) => known.id === 'deathRay')!
		expect(state).toMatchObject({ point: { x: 14, z: 30 }, to: { x: 14, z: 31 } })
		run(world, 1)
		expect(onIt.maxHealth - onIt.health).toBe(90)
		expect(behind.health).toBe(behind.maxHealth)
	})

	it('walks into range of the first point, and is not taken without the second', async () => {
		const world = await made()
		const inventor = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		world.step()
		cast(world, inventor, 'deathRay', { x: 25, z: 30 })
		world.step()
		expect(inventor.orders).toHaveLength(0)
		cast(world, inventor, 'deathRay', { x: 25, z: 30 }, { x: 26, z: 30 })
		run(world, 3, () => world.missiles.length > 0)
		expect(Math.hypot(inventor.pos.x - 25, inventor.pos.z - 30)).toBeLessThanOrEqual(6.05)
		expect(world.missiles[0]).toMatchObject({ x: 25, z: 30 })
	})

	it("Firestorm Line: a game's effect lays its zones from the first point on", async () => {
		const world = await made()
		const tinkerer = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const last = world.spawn('dummy', ENEMY, { x: 18, z: 34 })
		world.step()
		cast(world, tinkerer, 'equalizer', { x: 14, z: 34 }, { x: 15, z: 34 })
		run(world, 0.3, () => world.zones.length > 0)
		expect(world.zones.map((zone) => [zone.x, zone.z])).toEqual([
			[14, 34],
			[16, 34],
			[18, 34]
		])
		run(world, 1.5)
		expect(last.health).toBeLessThan(last.maxHealth)
	})

	it('comes out the same twice and from a save with the ray in the air', async () => {
		const make = async () => {
			const world = await made()
			const inventor = world.spawn('champion', PLAYER, { x: 10, z: 30 })
			world.spawn('dummy', ENEMY, { x: 14, z: 34 })
			world.step()
			cast(world, inventor, 'deathRay', { x: 14, z: 30 }, { x: 14, z: 31 })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 30, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe("a game's own way of aiming", () => {
	it('Crystallize: on open ground only, the player told why not; aimed like a point', async () => {
		const world = await made()
		const icebird = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		world.spawn('dummy', ENEMY, { x: 16, z: 30 })
		world.step()
		const ability = world.registry.ability('crystallize')
		expect(aimKind(world.registry, ability)).toBe('point')
		const told: string[] = []
		world.events.on(messageSent, (message) => void told.push(message.message.key))
		// where someone stands: not taken
		cast(world, icebird, 'crystallize', { x: 16, z: 30 })
		run(world, 0.3)
		expect([...world.entities.values()].some((entity) => entity.def.id === 'ice')).toBe(false)
		cast(world, icebird, 'crystallize', { x: 14, z: 34 })
		run(world, 0.5)
		const ice = [...world.entities.values()].find((entity) => entity.def.id === 'ice')
		expect(ice?.pos).toMatchObject({ x: 14, z: 34 })
		expect(told).toEqual(['notOpenGround'])
	})

	it('says what its indicator draws: a line across the way it is aimed', () => {
		const pieces = wall.indicator!({ ability: abilities[2], level: 1, from: { x: 0, z: 0 }, pointer: { x: 0, z: 5 } })!
		expect(pieces).toHaveLength(1)
		const [line] = pieces
		expect(line.shape).toBe('line')
		expect(line.heading).toBeCloseTo(Math.PI / 2)
		expect(line.at.x).toBeCloseTo(-2)
		expect(line.at.z).toBeCloseTo(5)
	})

	it('checkRules names a way of aiming that is none, and a game may not take an engine name', () => {
		const problems = checkRules({ ...game, abilities: [...abilities, { id: 'typo', name: 'Typo', target: 'vectr' as 'vector', effects: [] }] })
		expect(problems.filter((problem) => problem.where === 'abilities.typo.target').map((problem) => problem.level)).toEqual(['error'])
		expect(problems.filter((problem) => problem.where.endsWith('.target') && problem.where !== 'abilities.typo.target')).toEqual([])
		expect(() => defineTargeting({ id: 'point', like: 'point' })).toThrow(/engine/)
	})
})

describe('a ring and an arc', () => {
	it('are shapes an ability aims with, at its level', () => {
		expect(aimOf(abilities[3], 1)).toEqual({ shape: 'ring', radius: 4, width: 1.5 })
		expect(aimOf(abilities[4], 2)).toEqual({ shape: 'arc', radius: 4, angle: Math.PI / 2, width: 1 })
	})
})

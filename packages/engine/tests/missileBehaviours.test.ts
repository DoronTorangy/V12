/**
 * Missile behaviours (E2E-PLAN AB11): hits on the way back (`hitsOnReturn`), through so many and less on each (`pierce: n`,
 * `falloff`), finding its own targets (`seek`), what happens at a wall (`onWall`), a split (`split`, `splitMissile`), steered
 * by its owner (`steer`, the `steer` command); zones that go with a unit (`follow`) and see to who comes, goes and crosses
 * (`onEnter`, `onLeave`, `edge`). Vixen's Glimmer Orb and Seeking Wisps, Lightmage's Binding Light, Wanderer's Star Binding,
 * Eyebeast's Split Bolt, Familiar's Steered Bolt, Tinkerer's Scorchspray, Darkling's Star Cage, Shadowblade's shroud
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type BuffDef,
	checkRules,
	effectFields,
	type Entity,
	type Rules,
	splitMissile,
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
	stats: { health: 1000, mana: 1000, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

const buffs: BuffDef[] = [
	{ id: 'stun', name: 'Stun', duration: 1.5, harmful: true, stun: true },
	{ id: 'slow', name: 'Slow', duration: 2, harmful: true }
]

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

const abilities: AbilityDef[] = [
	// Vixen's Glimmer Orb: out and back, hitting each on both ways
	{
		id: 'orb',
		name: 'Glimmer Orb',
		target: 'direction',
		range: 10,
		effects: [{ type: 'missile', speed: 15, distance: 10, radius: 0.6, returns: true, hitsOnReturn: true, effects: [hit(50)] }]
	},
	// the same, touching nobody on the way back
	{
		id: 'boomerang',
		name: 'Boomerang',
		target: 'direction',
		range: 10,
		effects: [{ type: 'missile', speed: 15, distance: 10, radius: 0.6, returns: true, effects: [hit(50)] }]
	},
	// Lightmage's Binding Light: through one, used up by the second, half as much on it
	{
		id: 'binding',
		name: 'Binding Light',
		target: 'direction',
		range: 14,
		effects: [{ type: 'missile', speed: 20, distance: 14, radius: 0.5, pierce: 1, falloff: 0.5, effects: [hit(100)] }]
	},
	// Vixen's Seeking Wisps: three that find their own, near her (and near where the last left them)
	{
		id: 'foxfire',
		name: 'Seeking Wisps',
		target: 'none',
		effects: [{ type: 'missile', count: 3, spread: 2, speed: 10, distance: 4, radius: 0.3, seek: 10, effects: [hit(40)] }]
	},
	// Wanderer's Star Binding: through the first, and a stun on it where it meets a wall behind it
	{
		id: 'binding2',
		name: 'Star Binding',
		target: 'direction',
		range: 12,
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: 12,
				radius: 0.5,
				pierce: 1,
				effects: [{ type: 'buff', buff: 'slow' }],
				onWall: [{ type: 'buff', buff: 'stun' }]
			}
		]
	},
	// Eyebeast's Split Bolt: at its end, two more a quarter turn either side
	{
		id: 'fission',
		name: 'Split Bolt',
		target: 'direction',
		range: 6,
		effects: [
			{
				type: 'missile',
				speed: 15,
				distance: 6,
				radius: 0.5,
				effects: [hit(80)],
				split: [{ type: 'missile', count: 2, spread: Math.PI, speed: 15, distance: 5, radius: 0.5, effects: [hit(80)] }]
			}
		]
	},
	// Familiar's Steered Bolt: turned by its owner as it flies
	{
		id: 'prowl',
		name: 'Steered Bolt',
		target: 'direction',
		range: 20,
		effects: [{ type: 'missile', speed: 8, distance: 20, radius: 0.5, steer: { rate: 3 }, effects: [hit(60)] }]
	},
	// Tinkerer's Scorchspray: a fan in front of him, going with him, the way he faces
	{
		id: 'flamespitter',
		name: 'Scorchspray',
		target: 'none',
		effects: [{ type: 'zone', duration: 3, follow: 'caster', effects: [{ ...hit(5), shape: 'cone', length: 5, angle: Math.PI / 2 }] }]
	},
	// Darkling's Star Cage: who crosses its edge is stunned, those inside as it forms are not
	{
		id: 'horizon',
		name: 'Star Cage',
		target: 'point',
		range: 12,
		effects: [{ type: 'zone', duration: 3, radius: 3, edge: [{ type: 'buff', buff: 'stun' }] }]
	},
	// a shroud: slowed as one comes in, hurt as one goes out
	{
		id: 'shroud',
		name: 'Shroud',
		target: 'point',
		range: 12,
		effects: [{ type: 'zone', duration: 4, radius: 3, onEnter: [{ type: 'buff', buff: 'slow' }], onLeave: [hit(70)] }]
	}
]

const game: Rules = {
	id: 'missileBehaviours',
	name: 'Missile behaviours',
	units: [unit('hero', abilities.map((ability) => ability.id)), unit('dummy', [], 0), unit('runner', [], 4)],
	abilities,
	buffs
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

const lost = (entity: Entity) => entity.maxHealth - entity.health
const has = (entity: Entity, buff: string) => entity.buffs.some((carried) => carried.id === buff)

async function scene(...dummies: Vec2[]) {
	const world = await made()
	const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
	const them = dummies.map((at) => world.spawn('dummy', ENEMY, at))
	world.step()
	return { world, hero, them }
}

describe('missiles', () => {
	it("Glimmer Orb: hits each on the way out and on the way back; one that does not, once", async () => {
		for (const [ability, times] of [
			['orb', 2],
			['boomerang', 1]
		] as const) {
			const { world, hero, them } = await scene({ x: 25, z: 30 })
			cast(world, hero, ability, { x: 30, z: 30 })
			run(world, 3, () => world.missiles.length === 0 && lost(them[0]) > 0)
			expect(lost(them[0])).toBe(50 * times)
		}
	})

	it('Binding Light: through the first, used up by the second, which takes half; the third untouched', async () => {
		const { world, hero, them } = await scene({ x: 23, z: 30 }, { x: 26, z: 30 }, { x: 29, z: 30 })
		cast(world, hero, 'binding', { x: 30, z: 30 })
		run(world, 2, () => world.missiles.length === 0)
		expect(them.map(lost)).toEqual([100, 50, 0])
	})

	it('Seeking Wisps: three find three around her, each its own', async () => {
		const { world, hero, them } = await scene({ x: 24, z: 31 }, { x: 17, z: 33 }, { x: 21, z: 25 })
		hero.facing = 0
		cast(world, hero, 'foxfire')
		run(world, 3, () => world.missiles.length === 0)
		expect(them.map(lost)).toEqual([40, 40, 40])
	})

	it('Star Binding: a cliff behind the one it went through stuns it; on open ground it is only slowed', async () => {
		for (const cliff of [true, false]) {
			const { world, hero, them } = await scene({ x: 24, z: 30 })
			if (cliff) for (let z = 20; z < 40; z++) world.terrain.levels[z * world.terrain.width + 27] = 1
			cast(world, hero, 'binding2', { x: 30, z: 30 })
			run(world, 2, () => world.missiles.length === 0)
			expect(has(them[0], 'slow')).toBe(true)
			expect(has(them[0], 'stun')).toBe(cliff)
		}
	})

	it("Split Bolt: at its end it splits a quarter turn either side; split early by the game's recast", async () => {
		// flying along +x, its end at 26: one 3 to the side of it on either hand
		const ended = await scene({ x: 26, z: 33 }, { x: 26, z: 27 }, { x: 23, z: 33 })
		cast(ended.world, ended.hero, 'fission', { x: 30, z: 30 })
		run(ended.world, 2, () => ended.world.missiles.length === 0 && lost(ended.them[0]) > 0)
		run(ended.world, 1, () => ended.world.missiles.length === 0)
		expect(ended.them.map(lost)).toEqual([80, 80, 0])

		const early = await scene({ x: 26, z: 33 }, { x: 23, z: 33 })
		cast(early.world, early.hero, 'fission', { x: 30, z: 30 })
		run(early.world, 1, () => early.world.missiles.some((missile) => missile.x >= 23))
		expect(splitMissile(early.world, early.world.missiles[0])).toBe(true)
		run(early.world, 1.5, () => early.world.missiles.length === 0)
		expect(early.them.map(lost)).toEqual([0, 80])
	})

	it('Steered Bolt: its owner turns it after one off to the side, which it would have flown past', async () => {
		for (const steered of [true, false]) {
			const { world, hero, them } = await scene({ x: 28, z: 36 })
			cast(world, hero, 'prowl', { x: 40, z: 30 })
			run(world, 0.3, () => world.missiles.length > 0)
			if (steered) world.issue({ type: 'steer', player: PLAYER, ability: 'prowl', point: { x: 28, z: 36 } })
			run(world, 3, () => world.missiles.length === 0)
			expect(lost(them[0])).toBe(steered ? 60 : 0)
		}
	})
})

describe('zones that go with a unit and see to who comes and goes', () => {
	it('Scorchspray: the fan goes with Tinkerer and faces his way', async () => {
		const { world, hero, them } = await scene({ x: 20, z: 40 })
		hero.facing = Math.PI / 2
		cast(world, hero, 'flamespitter')
		run(world, 0.5)
		// facing +x, the one up +z is not in front
		expect(lost(them[0])).toBe(0)
		order(world, [hero], { type: 'move', point: { x: 20, z: 36 } })
		run(world, 2)
		expect(lost(them[0])).toBeGreaterThan(0)
	})

	it('Star Cage: who crosses its edge is stunned; who stood inside as it formed, not until it walks out', async () => {
		const world = await made()
		const darkling = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const inside = world.spawn('runner', ENEMY, { x: 20, z: 30 })
		const outside = world.spawn('runner', ENEMY, { x: 20, z: 36 })
		world.step()
		cast(world, darkling, 'horizon', { x: 20, z: 30 })
		run(world, 1, () => world.zones.length > 0)
		world.step()
		expect([has(inside, 'stun'), has(outside, 'stun')]).toEqual([false, false])
		order(world, [outside], { type: 'move', point: { x: 20, z: 30 } })
		run(world, 2, () => has(outside, 'stun'))
		expect(has(outside, 'stun')).toBe(true)
		expect(has(inside, 'stun')).toBe(false)
		order(world, [inside], { type: 'move', point: { x: 20, z: 24 } })
		run(world, 2, () => has(inside, 'stun'))
		expect(has(inside, 'stun')).toBe(true)
	})

	it('a shroud: slowed coming in (those inside too), hurt going out', async () => {
		const world = await made()
		const shadowblade = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const inside = world.spawn('runner', ENEMY, { x: 20, z: 30 })
		world.step()
		cast(world, shadowblade, 'shroud', { x: 20, z: 30 })
		run(world, 1, () => world.zones.length > 0)
		world.step()
		expect(has(inside, 'slow')).toBe(true)
		expect(lost(inside)).toBe(0)
		order(world, [inside], { type: 'move', point: { x: 20, z: 40 } })
		run(world, 3, () => lost(inside) > 0)
		expect(lost(inside)).toBe(70)
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('comes out the same twice and from a save with an orb on its way back, a split in the air and a zone that follows', async () => {
		const make = async () => {
			const world = await made()
			const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			world.spawn('dummy', ENEMY, { x: 25, z: 30 })
			world.spawn('dummy', ENEMY, { x: 26, z: 33 })
			world.spawn('runner', ENEMY, { x: 30, z: 36 })
			world.step()
			cast(world, hero, 'orb', { x: 30, z: 30 })
			run(world, 0.2)
			cast(world, hero, 'fission', { x: 30, z: 30 })
			run(world, 0.2)
			cast(world, hero, 'flamespitter')
			cast(world, hero, 'prowl', { x: 30, z: 40 })
			world.issue({ type: 'steer', player: PLAYER, ability: 'prowl', point: { x: 30, z: 36 } })
			cast(world, hero, 'shroud', { x: 30, z: 36 })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: hits on a way back it never takes, a zone that sees to who comes with no ground, a missile field on a buff', () => {
		const problems = checkRules({
			...game,
			abilities: [
				{ id: 'a', name: 'A', target: 'point', effects: [{ type: 'missile', hitsOnReturn: true, effects: [hit(1)] }] },
				{ id: 'b', name: 'B', target: 'point', effects: [{ type: 'zone', duration: 1, edge: [hit(1)] }] },
				{ id: 'c', name: 'C', target: 'unit', effects: [{ type: 'buff', buff: 'slow', seek: 3 } as AbilityDef['effects'][number]] }
			]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'warning', where: 'abilities.a.effects[0].hitsOnReturn' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.b.effects[0].radius' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.c.effects[0].seek' })
			])
		)
	})

	it('the Data panel offers a missile its behaviours and a zone its own', () => {
		expect(effectFields(game, 'missile').map((field) => field.path)).toEqual(
			expect.arrayContaining(['pierce', 'falloff', 'returns', 'hitsOnReturn', 'seek', 'steer.rate', 'onWall', 'split'])
		)
		expect(effectFields(game, 'zone').map((field) => field.path)).toEqual(
			expect.arrayContaining(['follow', 'onEnter', 'onLeave', 'edge', 'shape', 'radius'])
		)
	})
})

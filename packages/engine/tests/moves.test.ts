/**
 * Moves (E2E-PLAN AB12), the moves pack (`movesPack`): a dash to a unit, after it (Hammerguard's Pinning Charge) or through it
 * (Windblade's Passing Blade); a knockback that throws the way it is told (Jailer's Flay, Alchemist's Fling, a yank), what the
 * one moved meets on its way (Monk's Dragon Kick, Armadillo's Rolling Charge) and at a wall (Nighthunter's Pinning Bolt); two units
 * trading places (Nether Swap); one riding another (Familiar's Ride Along, Spearwraith's Oathbound Throw)
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type BuffDef,
	checkRules,
	dashing,
	effectFields,
	effectTypesOf,
	type Entity,
	movesPack,
	type Rules,
	riding,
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

const buffs: BuffDef[] = [{ id: 'stun', name: 'Stun', duration: 1.5, harmful: true, stun: true }]

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })
const enemies = { enemies: true }
const allies = { allies: true }

const abilities: AbilityDef[] = [
	// Monk's Dragon Kick: kicked away, and who it flies into is hurt and thrown up
	{
		id: 'rage',
		name: "Dragon Kick",
		target: 'unit',
		targets: enemies,
		range: 3,
		effects: [{ type: 'knockback', distance: 8, speed: 16, collide: [hit(100), { type: 'knockback', distance: 1.5, leap: 2, speed: 3 }] }]
	},
	// Nighthunter's Pinning Bolt: thrown back, stunned where it meets a wall
	{
		id: 'condemn',
		name: 'Pinning Bolt',
		target: 'unit',
		targets: enemies,
		range: 6,
		effects: [{ type: 'knockback', distance: 5, speed: 20, onWall: [{ type: 'buff', buff: 'stun' }] }]
	},
	// Hammerguard's Pinning Charge: after the one she charges, who is then carried on the way she went
	{
		id: 'charge',
		name: 'Pinning Charge',
		target: 'unit',
		targets: enemies,
		range: 6,
		effects: [{ type: 'dash', to: 'target', speed: 14, effects: [hit(60), { type: 'knockback', direction: 'aim', distance: 3, speed: 6 }] }]
	},
	// Windblade's Passing Blade: through the one he goes for, a fixed way past it
	{
		id: 'blade',
		name: 'Passing Blade',
		target: 'unit',
		targets: enemies,
		range: 4,
		effects: [{ type: 'dash', to: 'target', through: 2, speed: 20, effects: [hit(70)] }]
	},
	// Jailer's Flay: what is in front of him thrown the way he faces
	{
		id: 'flay',
		name: 'Flay',
		target: 'direction',
		range: 4,
		effects: [{ type: 'knockback', direction: 'aim', distance: 3, shape: 'line', length: 6, width: 1.5 }]
	},
	// Alchemist's Fling: over his shoulder, to land behind him
	{
		id: 'fling',
		name: 'Fling',
		target: 'unit',
		targets: enemies,
		range: 3,
		effects: [{ type: 'knockback', direction: 'over', distance: 3, leap: 2, speed: 12 }]
	},
	// a yank: to the caster's edge, however far it was
	{
		id: 'yank',
		name: 'Yank',
		target: 'unit',
		targets: enemies,
		range: 10,
		effects: [{ type: 'knockback', direction: 'towards', distance: 20, speed: 20 }]
	},
	// Armadillo's Rolling Charge: rolls on until the first he meets, who is hurt and thrown
	{
		id: 'powerball',
		name: 'Rolling Charge',
		target: 'direction',
		range: 12,
		effects: [{ type: 'dash', distance: 12, speed: 16, stops: true, collide: [hit(90), { type: 'knockback', distance: 2 }] }]
	},
	// Nether Swap
	{ id: 'swap', name: 'Nether Swap', target: 'unit', targets: { ...enemies, ...allies }, range: 12, effects: [{ type: 'swap' }] },
	// Familiar's Ride Along: on an ally until cast again, or the ally falls
	{ id: 'youandme', name: 'Ride Along', target: 'unit', targets: allies, range: 3, cooldown: 5, effects: [{ type: 'attach' }] },
	// Spearwraith's Oathbound Throw: the ally held on her, then sent where she aims (cast again on herself), or let go after 2 s
	{
		id: 'fate',
		name: "Oathbound Throw",
		target: 'unit',
		targets: { ...allies, self: true },
		range: 12,
		cooldown: 10,
		effects: [{ type: 'attach', rider: 'target', duration: 2, onEnd: [{ type: 'dash', distance: 8, speed: 20, effects: [{ ...hit(50), radius: 2 }] }] }]
	},
	// a nova around the caster, for who is out of the world to be passed by
	{ id: 'nova', name: 'Nova', target: 'none', effects: [{ ...hit(40), radius: 6 }] }
]

const game: Rules = {
	id: 'moves',
	name: 'Moves',
	units: [unit('hero', abilities.map((ability) => ability.id)), unit('runner', [], 4)],
	abilities,
	buffs,
	packs: [movesPack()]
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

const cast = (world: World, caster: Entity, ability: string, at: Vec2 | Entity) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		...('pos' in at ? { target: at.id, point: { x: at.pos.x, z: at.pos.z } } : { point: at })
	})

const lost = (entity: Entity) => entity.maxHealth - entity.health
const has = (entity: Entity, buff: string) => entity.buffs.some((carried) => carried.id === buff)
const resting = (...entities: Entity[]) => () => entities.every((entity) => !entity.get(dashing))

async function scene(...enemiesAt: Vec2[]) {
	const world = await made()
	const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
	const them = enemiesAt.map((at) => world.spawn('runner', ENEMY, at))
	world.step()
	return { world, hero, them }
}

describe('throws', () => {
	it("Dragon Kick: the kicked one flies, and those it flies into are hurt and thrown up, once; the one beside its way is not", async () => {
		const { world, hero, them } = await scene({ x: 21.5, z: 30 }, { x: 25, z: 30.3 }, { x: 25, z: 34 })
		const [kicked, inTheWay, aside] = them
		cast(world, hero, 'rage', kicked)
		let flew = false
		run(world, 2, () => {
			flew ||= !!inTheWay.get(dashing)?.height
			return flew && !kicked.get(dashing)
		})
		run(world, 1, resting(...them))
		expect(flew).toBe(true)
		expect(kicked.pos.x).toBeGreaterThan(28)
		expect(lost(inTheWay)).toBe(100)
		expect(lost(kicked)).toBe(0)
		expect(lost(aside)).toBe(0)
	})

	it('Pinning Bolt: stunned against a cliff, stopped in front of it; in the open thrown its whole way, and not stunned', async () => {
		for (const cliff of [true, false]) {
			const { world, hero, them } = await scene({ x: 22, z: 30 })
			if (cliff) for (let z = 20; z < 40; z++) world.terrain.levels[z * world.terrain.width + 25] = 1
			cast(world, hero, 'condemn', them[0])
			run(world, 1, () => lost(them[0]) > 0 || has(them[0], 'stun') || (!!them[0].get(dashing) === false && them[0].pos.x > 23))
			run(world, 1, resting(them[0]))
			expect(has(them[0], 'stun')).toBe(cliff)
			if (cliff) expect(them[0].pos.x).toBeLessThan(25)
			else expect(them[0].pos.x).toBeGreaterThan(26)
		}
	})

	it('Flay: those in front thrown the way he faces, not away from him', async () => {
		const { world, hero, them } = await scene({ x: 22, z: 31 }, { x: 24, z: 29 })
		cast(world, hero, 'flay', { x: 30, z: 30 })
		run(world, 1.5, () => them.some((one) => !!one.get(dashing)))
		run(world, 1, resting(...them))
		expect(them[0].pos.x).toBeCloseTo(25, 0)
		expect(them[0].pos.z).toBeCloseTo(31, 0)
		expect(them[1].pos.x).toBeCloseTo(27, 0)
		expect(them[1].pos.z).toBeCloseTo(29, 0)
	})

	it('Fling: over his shoulder, to land behind him', async () => {
		const { world, hero, them } = await scene({ x: 21.5, z: 30 })
		cast(world, hero, 'fling', them[0])
		let leapt = false
		run(world, 2, () => {
			leapt ||= !!them[0].get(dashing)?.height
			return leapt && !them[0].get(dashing)
		})
		expect(leapt).toBe(true)
		expect(them[0].pos.x).toBeCloseTo(17, 0)
	})

	it('a yank: to his edge, however far it was', async () => {
		const { world, hero, them } = await scene({ x: 28, z: 30 })
		cast(world, hero, 'yank', them[0])
		run(world, 1, () => !!them[0].get(dashing))
		run(world, 2, resting(them[0]))
		expect(them[0].pos.x).toBeCloseTo(21, 0)
	})
})

describe('rushes', () => {
	it('Pinning Charge: after the one she charges as it runs, to its edge; it is hurt and carried on her way', async () => {
		const { world, hero, them } = await scene({ x: 24, z: 30 })
		order(world, [them[0]], { type: 'move', point: { x: 24, z: 40 } })
		run(world, 0.2)
		cast(world, hero, 'charge', them[0])
		run(world, 2, () => lost(them[0]) > 0)
		expect(lost(them[0])).toBe(60)
		// she ended at its edge, wherever it had run to
		expect(Math.hypot(hero.pos.x - them[0].pos.x, hero.pos.z - them[0].pos.z)).toBeLessThan(1.5)
		const before = { x: them[0].pos.x, z: them[0].pos.z }
		const way = { x: before.x - hero.pos.x, z: before.z - hero.pos.z }
		run(world, 1, resting(them[0]))
		const moved = { x: them[0].pos.x - before.x, z: them[0].pos.z - before.z }
		expect(Math.hypot(moved.x, moved.z)).toBeGreaterThan(2)
		// thrown on along her way, not back
		expect(moved.x * way.x + moved.z * way.z).toBeGreaterThan(0)
	})

	it('Passing Blade: through the one he goes for, a fixed way past it; it is hurt', async () => {
		const { world, hero, them } = await scene({ x: 23, z: 30 })
		cast(world, hero, 'blade', them[0])
		run(world, 1, () => lost(them[0]) > 0)
		expect(lost(them[0])).toBe(70)
		expect(hero.pos.x).toBeCloseTo(25, 0)
	})

	it('Rolling Charge: stops at the first he meets, who is hurt and thrown; the one behind is not met', async () => {
		const { world, hero, them } = await scene({ x: 26, z: 30 }, { x: 29, z: 30 })
		cast(world, hero, 'powerball', { x: 32, z: 30 })
		run(world, 2, () => lost(them[0]) > 0)
		run(world, 1, resting(hero, ...them))
		expect(lost(them[0])).toBe(90)
		expect(lost(them[1])).toBe(0)
		expect(hero.pos.x).toBeLessThan(26)
		expect(them[0].pos.x).toBeGreaterThan(26.5)
	})

	it('Nether Swap: the two trade places', async () => {
		const { world, hero, them } = await scene({ x: 30, z: 34 })
		cast(world, hero, 'swap', them[0])
		run(world, 1, () => hero.pos.x > 25)
		expect([hero.pos.x, hero.pos.z]).toEqual([30, 34])
		expect([them[0].pos.x, them[0].pos.z]).toEqual([20, 30])
	})
})

describe('riding', () => {
	it('Ride Along: on her ally, out of the world, where it goes; let go cast again, the cooldown from then; let go as it falls', async () => {
		const world = await made()
		const familiar = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const ally = world.spawn('hero', PLAYER, { x: 21.5, z: 30 })
		const foe = world.spawn('hero', ENEMY, { x: 30, z: 30 })
		world.step()
		cast(world, familiar, 'youandme', ally)
		run(world, 1, () => familiar.hidden)
		expect(familiar.get(riding)?.host).toBe(ally.id)
		order(world, [ally], { type: 'move', point: { x: 27, z: 30 } })
		run(world, 2)
		expect(familiar.pos.x).toBeCloseTo(ally.pos.x, 5)
		// a nova around them passes her by
		cast(world, foe, 'nova', foe)
		run(world, 0.5, () => lost(ally) > 0)
		expect(lost(ally)).toBe(40)
		expect(lost(familiar)).toBe(0)
		// the cooldown waits
		expect(familiar.abilities.find((state) => state.id === 'youandme')?.cooldown).toBe(0)
		cast(world, familiar, 'youandme', ally)
		world.step()
		expect(familiar.hidden).toBe(false)
		expect(familiar.has(riding)).toBe(false)
		expect(familiar.abilities.find((state) => state.id === 'youandme')?.cooldown).toBeGreaterThan(4)

		// on again, and the ally falls
		familiar.abilities.find((state) => state.id === 'youandme')!.cooldown = 0
		cast(world, familiar, 'youandme', ally)
		run(world, 1, () => familiar.hidden)
		world.damage(ally, 5000)
		world.step()
		expect(familiar.hidden).toBe(false)
		expect(familiar.alive).toBe(true)
	})

	it("Oathbound Throw: the ally held on her, sent where she aims as she casts it again; let go where she stands when its time is up", async () => {
		for (const recast of [true, false]) {
			const world = await made()
			const spearwraith = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			const ally = world.spawn('hero', PLAYER, { x: 26, z: 30 })
			const foe = world.spawn('runner', ENEMY, { x: 20, z: 38 })
			world.step()
			cast(world, spearwraith, 'fate', ally)
			run(world, 1, () => ally.hidden)
			expect(ally.get(riding)?.host).toBe(spearwraith.id)
			if (recast) {
				world.issue({ type: 'cast', player: PLAYER, entities: [spearwraith.id], ability: 'fate', target: spearwraith.id, point: { x: 20, z: 38 } })
				run(world, 2, () => lost(foe) > 0)
				expect(lost(foe)).toBe(50)
				expect(ally.pos.z).toBeGreaterThan(35)
			} else {
				run(world, 3, () => !ally.hidden)
				run(world, 1)
				expect(ally.hidden).toBe(false)
				expect(Math.hypot(ally.pos.x - 20, ally.pos.z - 30)).toBeLessThan(2)
				expect(lost(foe)).toBe(0)
			}
		}
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('comes out the same twice and from a save mid-throw, mid-charge and mid-ride', async () => {
		const make = async () => {
			const world = await made()
			const lee = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			const hammerguard = world.spawn('hero', PLAYER, { x: 20, z: 20 })
			const familiar = world.spawn('hero', PLAYER, { x: 30, z: 20 })
			const ally = world.spawn('hero', PLAYER, { x: 31, z: 20 })
			const kicked = world.spawn('runner', ENEMY, { x: 21.5, z: 30 })
			world.spawn('runner', ENEMY, { x: 25, z: 30.2 })
			const fleeing = world.spawn('runner', ENEMY, { x: 24, z: 20 })
			for (let z = 10; z < 50; z++) world.terrain.levels[z * world.terrain.width + 33] = 1
			world.step()
			cast(world, lee, 'rage', kicked)
			order(world, [fleeing], { type: 'move', point: { x: 24, z: 10 } })
			cast(world, hammerguard, 'charge', fleeing)
			cast(world, familiar, 'youandme', ally)
			order(world, [ally], { type: 'move', point: { x: 28, z: 26 } })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
		const later = await checkDeterminism(make, { ticks: 30, from: 4, rules: game })
		expect(later).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: a way to throw that is none, through nobody, a stop with nothing met, the fields without the pack', () => {
		const problems = checkRules({
			...game,
			abilities: [
				{ id: 'a', name: 'A', target: 'unit', effects: [{ type: 'knockback', direction: 'up' as 'aim' }] },
				{ id: 'b', name: 'B', target: 'unit', effects: [{ type: 'dash', through: 2 }] },
				{ id: 'c', name: 'C', target: 'unit', effects: [{ type: 'dash', stops: true }] },
				{ id: 'd', name: 'D', target: 'unit', effects: [{ type: 'buff', buff: 'stun', onWall: [] } as AbilityDef['effects'][number]] }
			]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'error', where: 'abilities.a.effects[0].direction' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.b.effects[0].through' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.c.effects[0].stops' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.d.effects[0].onWall' })
			])
		)
		const without = checkRules({ ...game, packs: [], abilities: abilities.filter((ability) => !['swap', 'youandme', 'fate'].includes(ability.id)) })
		expect(without).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'warning', where: 'abilities.rage.effects[0].collide' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.charge.effects[0].to' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.condemn.effects[0].onWall' })
			])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('the Data panel offers a dash, a knockback and a ride their fields in a game with the pack', () => {
		expect(effectFields(game, 'dash').map((field) => field.path)).toEqual(expect.arrayContaining(['to', 'through', 'collide', 'stops', 'onWall']))
		expect(effectFields(game, 'knockback').map((field) => field.path)).toEqual(expect.arrayContaining(['direction', 'collide', 'stops', 'onWall']))
		expect(effectFields(game, 'attach').map((field) => field.path)).toEqual(expect.arrayContaining(['rider', 'duration', 'onEnd']))
		expect(effectTypesOf(game)).toEqual(expect.arrayContaining(['swap', 'attach']))
		expect(effectTypesOf({ effects: [] })).not.toContain('attach')
	})
})

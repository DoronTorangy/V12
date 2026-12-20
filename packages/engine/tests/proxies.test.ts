/**
 * Proxies (E2E-PLAN AB17): an effect that goes off from units of the caster's (`EffectCommon.origin`, `ProxyOrigin`),
 * once from each it picks, the caster still who does it: Shade's shadows mirroring his Razor Star and Shadow Slash
 * and swapped with, Clockmaker's ball sent and pulsing, Orbweaver's spheres all firing, Emperor's soldiers sent and striking as
 * he attacks, and dashed to (`sendProxy`, `proxiesOf`)
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	checkRules,
	damaged,
	type EffectDef,
	effectFields,
	type Entity,
	groundObjectsPack,
	madeBy,
	movesPack,
	proxiesOf,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 1000, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities,
	...more
})


/** Something put down that stays, nobody's target; one that may be moved (a swap) walks, slowly */
const proxy = (id: string, lifetime?: number, moveSpeed?: number): UnitTypeDef => ({ id, name: id, kind: 'unit', radius: 0.3, stats: { health: 100, ...(moveSpeed && { moveSpeed }) }, sight: 4, invulnerable: true, lifetime })

const hit = (amount: number, more: Partial<EffectDef> = {}) => ({ type: 'damage' as const, amount, damageType: 'true' as const, ...more }) as EffectDef

const abilities: AbilityDef[] = [
	// Shade: a shadow put down where he aims; his shuriken and his slash go off from him and from each shadow; cast
	// again, he trades places with the newest
	{ id: 'livingShadow', name: 'Cast Shadow', target: 'point', range: 12, effects: [{ type: 'spawn', unit: 'shadow', duration: 5 }] },
	{ id: 'shadowSwap', name: 'Cast Shadow (swap)', target: 'none', effects: [{ type: 'swap', origin: { proxy: 'shadow', pick: 'newest', target: true } }] },
	{
		id: 'razorShuriken',
		name: 'Razor Star',
		target: 'point',
		range: 14,
		effects: [{ type: 'missile', speed: 20, distance: 14, radius: 0.4, pierce: true, origin: { proxy: 'shadow', pick: 'all', caster: true }, effects: [hit(60)] }]
	},
	{ id: 'shadowSlash', name: 'Shadow Slash', target: 'none', effects: [hit(40, { radius: 2, origin: { proxy: 'shadow', pick: 'all', caster: true, at: 'proxy' } })] },
	// Clockmaker: the ball flies where she aims, hurting on its way and staying there; Dissonance pulses around it, around
	// her where there is no ball
	{
		id: 'commandAttack',
		name: 'Command: Attack',
		target: 'point',
		range: 20,
		effects: [
			{ type: 'missile', speed: 12, toPoint: true, radius: 0.5, pierce: true, origin: { proxy: 'ball', caster: 'otherwise' }, effects: [hit(50)] },
			{ type: 'sendProxy', speed: 12, origin: { proxy: 'ball' }, effects: [hit(30, { radius: 1.5 })] }
		]
	},
	{ id: 'dissonance', name: 'Command: Dissonance', target: 'none', effects: [hit(70, { radius: 2, origin: { proxy: 'ball', caster: 'otherwise', at: 'proxy' } })] },
	// Orbweaver's Unleashed Spheres: a sphere of hers each within her reach flies at the target, and one from her
	{
		id: 'unleashed',
		name: 'Unleashed Spheres',
		target: 'unit',
		range: 12,
		targets: { enemies: true },
		effects: [{ type: 'missile', speed: 25, homing: true, origin: { proxy: 'sphere', pick: 'all', range: 10, caster: true }, effects: [hit(90)] }]
	},
	{ id: 'darkSphere', name: 'Dark Sphere', target: 'point', range: 25, effects: [{ type: 'spawn', unit: 'sphere', duration: 6 }] },
	// Emperor: a soldier raised; all of them sent where he aims at once; the soldiers near what he attacks strike it with
	// him; and a rush to the nearest
	{ id: 'arise', name: 'Arise!', target: 'point', range: 8, effects: [{ type: 'spawn', unit: 'soldier', duration: 10 }] },
	{
		id: 'conqueringSands',
		name: 'Conquering Sands',
		target: 'point',
		range: 14,
		effects: [{ type: 'sendProxy', origin: { proxy: 'soldier', pick: 'all', range: 12 }, effects: [hit(45, { radius: 1 })] }]
	},
	{
		id: 'soldierStrike',
		name: 'Sand Soldiers',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [hit(25, { shape: 'line', length: 4, width: 0.6, origin: { proxy: 'soldier', pick: 'all', near: 3.5 } })] }]
	},
	{ id: 'shiftingSands', name: 'Shifting Sands', target: 'point', range: 12, effects: [{ type: 'dash', to: 'target', speed: 30, origin: { proxy: 'soldier', target: true } }] }
]

const game: Rules = {
	id: 'proxies',
	name: 'Proxies',
	units: [
		unit('shade', ['livingShadow', 'shadowSwap', 'razorShuriken', 'shadowSlash']),
		unit('clockmaker', ['commandAttack', 'dissonance']),
		unit('orbweaver', ['unleashed', 'darkSphere']),
		unit('emperor', ['arise', 'conqueringSands', 'soldierStrike', 'shiftingSands']),
		unit('dummy', [], { stats: { health: 1000, moveSpeed: 0 } }),
		proxy('shadow', 5, 1),
		proxy('ball'),
		proxy('sphere', 6),
		proxy('soldier', 10)
	],
	abilities,
	// madeBy, so that each knows its own; a swap and a rush to a unit
	packs: [groundObjectsPack(), movesPack()]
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

const cast = (world: World, caster: Entity, ability: string, point?: Vec2, target?: Entity) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, ...(point && { point }), ...(target && { target: target.id }) })

const lost = (entity: Entity) => entity.maxHealth - entity.health
const all = (world: World, type: string) => [...world.entities.values()].filter((entity) => entity.def.id === type && entity.alive)
const near = (entity: Entity, x: number, z: number, by = 0.3) => Math.hypot(entity.pos.x - x, entity.pos.z - z) <= by

/** Who dealt each bit of damage to a unit */
function sources(world: World, target: Entity): (number | undefined)[] {
	const seen: (number | undefined)[] = []
	world.events.on(damaged, (event) => {
		if (event.target === target) seen.push(event.source?.id)
	})
	return seen
}

describe('Shade: shadows that mirror his casts', () => {
	it('Razor Star flies from him and from each shadow of his, all in his name; Shadow Slash cuts around each', async () => {
		const world = await made()
		const shade = world.spawn('shade', PLAYER, { x: 20, z: 30 })
		const foe = world.spawn('dummy', ENEMY, { x: 30, z: 30 })
		const byShadow = world.spawn('dummy', ENEMY, { x: 30, z: 36 })
		world.step()
		cast(world, shade, 'livingShadow', { x: 20, z: 36 })
		run(world, 0.5, () => all(world, 'shadow').length > 0)
		const shadow = all(world, 'shadow')[0]
		expect(shadow.get(madeBy)?.by).toBe(shade.id)
		// another Shade's shadow is not his
		const other = world.spawn('shade', PLAYER, { x: 10, z: 10 })
		expect(proxiesOf({ world, caster: other, point: { x: 20, z: 36 } }, { proxy: 'shadow', pick: 'all' })).toEqual([])
		const who = sources(world, foe)
		const whoByShadow = sources(world, byShadow)
		run(world, 0.5)
		cast(world, shade, 'razorShuriken', { x: 30, z: 30 })
		run(world, 1.5)
		// his own along z = 30, the shadow's from (20, 36) to where he aimed: both meet it there, in his name
		expect(lost(foe)).toBe(120)
		expect(who).toEqual([shade.id, shade.id])
		cast(world, shade, 'shadowSlash')
		run(world, 0.3)
		expect(lost(byShadow)).toBe(0)
		const slashed = world.spawn('dummy', ENEMY, { x: 21, z: 36.5 })
		const byHim = world.spawn('dummy', ENEMY, { x: 19, z: 30 })
		run(world, 6, () => !!shade.abilities.find((each) => each.id === 'shadowSlash' && each.cooldown <= 0))
		cast(world, shade, 'shadowSlash')
		run(world, 0.3)
		expect([lost(slashed), lost(byHim)]).toEqual([40, 40])
		expect(whoByShadow).toEqual([])
	})

	it('cast again, he trades places with his newest shadow', async () => {
		const world = await made()
		const shade = world.spawn('shade', PLAYER, { x: 20, z: 30 })
		world.step()
		cast(world, shade, 'livingShadow', { x: 26, z: 30 })
		run(world, 0.5, () => all(world, 'shadow').length > 0)
		cast(world, shade, 'shadowSwap')
		run(world, 0.2)
		expect(near(shade, 26, 30)).toBe(true)
		expect(near(all(world, 'shadow')[0], 20, 30)).toBe(true)
	})
})

describe("Clockmaker's ball", () => {
	it('Command: Attack: from her where there is no ball, then from the ball, which flies where she aims and stays; Dissonance around it', async () => {
		const world = await made()
		const clockmaker = world.spawn('clockmaker', PLAYER, { x: 10, z: 30 })
		const ball = world.spawn('ball', PLAYER, { x: 20, z: 30 })
		const onWay = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		const there = world.spawn('dummy', ENEMY, { x: 28.5, z: 30 })
		const byHer = world.spawn('dummy', ENEMY, { x: 11, z: 31.5 })
		world.step()
		// a ball nobody says put down is hers by its owner
		expect(proxiesOf({ world, caster: clockmaker, point: { x: 0, z: 0 } }, { proxy: 'ball' })).toEqual([ball])
		const who = sources(world, there)
		cast(world, clockmaker, 'commandAttack', { x: 28, z: 30 })
		run(world, 2, () => near(ball, 28, 30, 0.01))
		run(world, 0.2)
		expect(near(ball, 28, 30, 0.01)).toBe(true)
		expect(lost(onWay)).toBe(50)
		// hit on its way and where it stopped
		expect(lost(there)).toBe(80)
		expect(new Set(who)).toEqual(new Set([clockmaker.id]))
		cast(world, clockmaker, 'dissonance')
		run(world, 0.3)
		expect(lost(there)).toBe(150)
		expect(lost(byHer)).toBe(0)
		// no ball: around her
		world.kill(ball)
		run(world, 6, () => !!clockmaker.abilities.find((each) => each.id === 'dissonance' && each.cooldown <= 0))
		cast(world, clockmaker, 'dissonance')
		run(world, 0.3)
		expect(lost(byHer)).toBe(70)
	})
})

describe("Orbweaver's spheres", () => {
	it('Unleashed Spheres: one from her and one from each sphere within her reach, not the one far off', async () => {
		const world = await made()
		const orbweaver = world.spawn('orbweaver', PLAYER, { x: 20, z: 30 })
		const foe = world.spawn('dummy', ENEMY, { x: 28, z: 30 })
		world.step()
		for (const at of [
			{ x: 22, z: 33 },
			{ x: 22, z: 27 },
			{ x: 40, z: 30 }
		]) {
			cast(world, orbweaver, 'darkSphere', at)
			run(world, 6, () => all(world, 'sphere').some((sphere) => near(sphere, at.x, at.z)))
		}
		expect(all(world, 'sphere').length).toBe(3)
		cast(world, orbweaver, 'unleashed', undefined, foe)
		run(world, 1)
		expect(world.missiles.length).toBe(0)
		expect(lost(foe)).toBe(270)
	})
})

describe("Emperor's soldiers", () => {
	async function soldiers() {
		const world = await made()
		const emperor = world.spawn('emperor', PLAYER, { x: 20, z: 30 })
		world.step()
		for (const at of [
			{ x: 24, z: 32 },
			{ x: 24, z: 28 }
		]) {
			cast(world, emperor, 'arise', at)
			run(world, 6, () => all(world, 'soldier').some((soldier) => near(soldier, at.x, at.z)))
		}
		return { world, emperor }
	}

	it('Conquering Sands: every soldier within his reach sent where he aims at once, the blow there each time', async () => {
		const { world, emperor } = await soldiers()
		const foe = world.spawn('dummy', ENEMY, { x: 30, z: 30 })
		world.step()
		cast(world, emperor, 'conqueringSands', { x: 30, z: 30 })
		run(world, 0.5)
		expect(all(world, 'soldier').every((soldier) => near(soldier, 30, 30, 0.01))).toBe(true)
		expect(lost(foe)).toBe(90)
	})

	it('the soldiers near what he attacks strike it with him; those far off do not', async () => {
		const { world, emperor } = await soldiers()
		const foe = world.spawn('dummy', ENEMY, { x: 26, z: 30 })
		const far = world.spawn('dummy', ENEMY, { x: 21, z: 40 })
		world.step()
		const who = sources(world, foe)
		world.issue({ type: 'order', player: PLAYER, entities: [emperor.id], order: { type: 'attack', target: foe.id } })
		run(world, 6, () => who.length >= 3)
		// his blow (20) and a soldier's strike each (25), in his name
		expect(lost(foe)).toBe(70)
		expect(who).toEqual([emperor.id, emperor.id, emperor.id])
		world.issue({ type: 'order', player: PLAYER, entities: [emperor.id], order: { type: 'attack', target: far.id } })
		run(world, 8, () => lost(far) > 0)
		run(world, 0.2)
		expect(lost(far)).toBe(20)
	})

	it('Shifting Sands: he rushes to the soldier nearest where he aims', async () => {
		const { world, emperor } = await soldiers()
		cast(world, emperor, 'shiftingSands', { x: 24, z: 27 })
		run(world, 1)
		expect(Math.hypot(emperor.pos.x - 24, emperor.pos.z - 28)).toBeLessThan(1.1)
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('comes out the same twice and from a save with a ball on its way and shadows about', async () => {
		const make = async () => {
			const world = await made()
			const shade = world.spawn('shade', PLAYER, { x: 20, z: 30 })
			const clockmaker = world.spawn('clockmaker', PLAYER, { x: 10, z: 34 })
			world.spawn('ball', PLAYER, { x: 14, z: 34 })
			world.spawn('dummy', ENEMY, { x: 30, z: 31 })
			world.step()
			cast(world, shade, 'livingShadow', { x: 22, z: 36 })
			cast(world, clockmaker, 'commandAttack', { x: 30, z: 34 })
			world.step()
			world.step()
			cast(world, shade, 'razorShuriken', { x: 30, z: 31 })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 40, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 40, from: 6, rules: game })).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: a proxy that is no unit type, a pick and a place that are none, a send with no origin', () => {
		const problems = checkRules({
			...game,
			abilities: [
				...abilities,
				{
					id: 'x',
					name: 'X',
					target: 'point',
					effects: [
						hit(1, { origin: { proxy: 'shadw', pick: 'every' as 'all', at: 'there' as 'aim' } }),
						{ type: 'sendProxy' } as EffectDef
					]
				}
			]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'error', where: 'abilities.x.effects[0].origin.proxy' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.x.effects[0].origin.pick' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.x.effects[0].origin.at' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.x.effects[1].origin' })
			])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('the Data panel offers every effect its origin, and sendProxy its speed and effects', () => {
		const paths = effectFields(game, 'damage').map((field) => field.path)
		expect(paths).toEqual(expect.arrayContaining(['origin.proxy', 'origin.pick', 'origin.caster', 'origin.range', 'origin.near', 'origin.at', 'origin.target']))
		expect(effectFields(game, 'damage').find((field) => field.path === 'origin.proxy')).toMatchObject({ kind: 'id', of: 'units' })
		expect(effectFields(game, 'sendProxy').map((field) => field.path)).toEqual(expect.arrayContaining(['speed', 'effects']))
	})
})

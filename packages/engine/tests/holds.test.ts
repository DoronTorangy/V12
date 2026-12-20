/**
 * Holds and channels (E2E-PLAN AB15), the holds pack (`holdsPack`): Longbowman's Longdraw Arrow held to reach farther and hit
 * harder, Ascendant's Arcane Lance let go by itself where it was last aimed, Harpooner's Bone Spear (a stab let go at once, a hook
 * held), a hold let go of for nothing by a stun; Eyebeast's ray aimed as it goes, Siphon Mana's tether that breaks, and a
 * channel kept up as its caster walks
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	aimCommand,
	aiming,
	applyBuff,
	type BuffDef,
	checkRules,
	editableFields,
	type Entity,
	heldShare,
	holdsPack,
	releaseCommand,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	walkingChannel,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[] = [], moveSpeed = 4): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 2000, mana: 500, attackDamage: 0, attackSpeed: 1, attackRange: 0.6, moveSpeed },
	sight: 20,
	attacks: [{ damagePoint: 0.1, acquisitionRange: 0 }],
	abilities
})

const hit = (amount: number, more: object = {}) => ({ type: 'damage' as const, amount, damageType: 'true' as const, ...more })

const abilities: AbilityDef[] = [
	// Longbowman's Longdraw Arrow: 6 let go at once, 11 full after 1.25 seconds, half again as hard; slowed as he holds it
	{
		id: 'piercingArrow',
		name: 'Longdraw Arrow',
		target: 'direction',
		manaCost: 50,
		cooldown: 10,
		hold: { max: 1.25, upTo: 4, range: { from: 6, to: 11 }, scale: 1.5, buff: 'drawing' },
		effects: [{ type: 'missile', speed: 40, distance: 20, toPoint: true, radius: 0.6, pierce: true, effects: [hit(100)] }]
	},
	// Ascendant's Arcane Lance: goes off by itself once full, where it was last aimed
	{
		id: 'arcanopulse',
		name: 'Arcane Lance',
		target: 'point',
		hold: { max: 1.5, range: { from: 7, to: 14 } },
		effects: [hit(80, { radius: 1.2 })]
	},
	// Harpooner's Bone Spear: a stab around him let go at once, a hook held
	{
		id: 'boneSkewer',
		name: 'Bone Spear',
		target: 'direction',
		hold: { max: 1, range: { from: 4, to: 11 }, tap: { under: 0.4, effects: [hit(30, { radius: 2.5 })] } },
		effects: [{ type: 'missile', speed: 40, distance: 20, toPoint: true, radius: 0.6, pierce: false, effects: [hit(60), { type: 'pull', seconds: 0.4 }] }]
	},
	// Eyebeast's ray: every quarter of a second where he aims it now
	{
		id: 'lifeformRay',
		name: 'Life Form Disintegration Ray',
		target: 'point',
		range: 15,
		channel: { duration: 2.5, every: 0.25, aimed: true, effects: [hit(10, { radius: 1 })] },
		effects: []
	},
	// Siphon Mana: tied to its target, broken as it gets more than 6 away
	{
		id: 'siphonMana',
		name: 'Siphon Mana',
		target: 'unit',
		range: 5,
		targets: { enemies: true },
		channel: { duration: 6, every: 0.5, leash: 6, effects: [hit(5)] },
		effects: []
	},
	// a song sung as its caster walks: health back every second around it
	{
		id: 'marchingSong',
		name: 'Marching Song',
		target: 'none',
		channel: { duration: 3, every: 1, walks: true, effects: [{ type: 'heal', amount: 20, on: 'caster' }] },
		effects: []
	}
]

const buffs: BuffDef[] = [
	{ id: 'drawing', name: 'Drawing', percent: { moveSpeed: -0.2 } },
	{ id: 'stun', name: 'Stun', duration: 1, stun: true, harmful: true }
]

const casts = abilities.map((ability) => ability.id)

const game: Rules = {
	id: 'holds',
	name: 'Holds',
	units: [unit('hero', casts), unit('dummy', [], 0), unit('runner', [], 5)],
	abilities,
	buffs,
	packs: [holdsPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function scene() {
	const world = await testWorld(game, { size: 48 })
	worlds.push(world)
	const hero = world.spawn('hero', PLAYER, { x: 10, z: 20 })
	world.step()
	return { world, hero }
}

const press = (world: World, caster: Entity, ability: string, point?: Vec2, target?: Entity) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, ...(point && { point }), ...(target && { target: target.id }) })
const release = (world: World, caster: Entity, ability: string, point?: Vec2) =>
	world.issue({ ...releaseCommand.make({ ability, ...(point && { point }) }), player: caster.owner })
const aim = (world: World, caster: Entity, ability: string, point: Vec2) => world.issue({ ...aimCommand.make({ ability, point }), player: caster.owner })
const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('held to charge and let go', () => {
	it('Longdraw Arrow let go at once: 6 far, 100; held full: 11 far, 150. Paid and cooled down as it is let go', async () => {
		for (const held of [0, 1.5]) {
			const { world, hero } = await scene()
			const near = world.spawn('dummy', ENEMY, { x: 14, z: 20 })
			const far = world.spawn('dummy', ENEMY, { x: 19, z: 20 })
			world.step()
			press(world, hero, 'piercingArrow', { x: 30, z: 20 })
			// let go in the tick it was pressed in: held for no time at all
			if (held) {
				world.step()
				expect(hero.get(aiming)).toMatchObject({ ability: 'piercingArrow', held: expect.any(Number) })
				expect(hero.mana).toBe(500)
				run(world, held)
			}
			release(world, hero, 'piercingArrow', { x: 30, z: 20 })
			run(world, 1)
			expect(hero.get(aiming)).toBeUndefined()
			expect(hero.mana).toBe(450)
			expect(hero.abilities.find((each) => each.id === 'piercingArrow')!.cooldown).toBeGreaterThan(8)
			expect(lost(near)).toBe(held ? 150 : 100)
			expect(lost(far)).toBe(held ? 150 : 0)
		}
	})

	it('Longbowman walks on as he draws, slowed; how full it is grows to 1', async () => {
		const { world, hero } = await scene()
		order(world, [hero], { type: 'move', point: { x: 40, z: 20 } })
		run(world, 0.5)
		const before = hero.pos.x
		press(world, hero, 'piercingArrow', { x: 40, z: 20 })
		run(world, 0.5)
		expect(hero.pos.x).toBeGreaterThan(before + 1)
		expect(hero.orders[0]?.type).toBe('move')
		expect(hero.buffs.some((buff) => buff.id === 'drawing')).toBe(true)
		expect(heldShare(world, hero)).toBeCloseTo(0.5 / 1.25, 1)
		run(world, 1)
		expect(heldShare(world, hero)).toBe(1)
		release(world, hero, 'piercingArrow')
		world.step()
		expect(hero.buffs.some((buff) => buff.id === 'drawing')).toBe(false)
	})

	it('Arcane Lance goes off by itself once full, where it was last aimed', async () => {
		const { world, hero } = await scene()
		const there = world.spawn('dummy', ENEMY, { x: 10, z: 32 })
		world.step()
		press(world, hero, 'arcanopulse', { x: 20, z: 20 })
		world.step()
		aim(world, hero, 'arcanopulse', { x: 10, z: 32 })
		run(world, 1.4)
		expect(lost(there)).toBe(0)
		run(world, 0.3)
		expect(hero.get(aiming)).toBeUndefined()
		run(world, 0.2)
		expect(lost(there)).toBe(80)
	})

	it('Bone Spear let go at once stabs around him; held, it hooks', async () => {
		for (const held of [0, 1]) {
			const { world, hero } = await scene()
			const beside = world.spawn('dummy', ENEMY, { x: 12, z: 20 })
			const away = world.spawn('runner', ENEMY, { x: 18, z: 20 })
			world.step()
			press(world, hero, 'boneSkewer', { x: 30, z: 20 })
			if (held) run(world, held)
			release(world, hero, 'boneSkewer', { x: 30, z: 20 })
			run(world, 1.5)
			if (!held) {
				expect(lost(beside)).toBe(30)
				expect(lost(away)).toBe(0)
			} else {
				expect(lost(beside)).toBe(60)
				expect(lost(away)).toBe(0)
			}
		}
	})

	it('a stun lets go of the hold for nothing: no mana, no cooldown, nothing hit', async () => {
		const { world, hero } = await scene()
		const near = world.spawn('dummy', ENEMY, { x: 14, z: 20 })
		world.step()
		press(world, hero, 'piercingArrow', { x: 30, z: 20 })
		run(world, 0.5)
		applyBuff(world, hero, 'stun')
		world.step()
		expect(hero.get(aiming)).toBeUndefined()
		release(world, hero, 'piercingArrow', { x: 30, z: 20 })
		run(world, 1)
		expect(hero.mana).toBe(500)
		expect(hero.abilities.find((each) => each.id === 'piercingArrow')!.cooldown).toBe(0)
		expect(lost(near)).toBe(0)
	})
})

describe('channels', () => {
	it("Eyebeast's ray goes where he aims it as it goes", async () => {
		const { world, hero } = await scene()
		const first = world.spawn('dummy', ENEMY, { x: 18, z: 20 })
		const second = world.spawn('dummy', ENEMY, { x: 10, z: 28 })
		world.step()
		press(world, hero, 'lifeformRay', { x: 18, z: 20 })
		run(world, 0.6)
		expect(hero.get(aiming)).toMatchObject({ ability: 'lifeformRay' })
		expect(hero.get(aiming)?.held).toBeUndefined()
		const before = lost(first)
		expect(before).toBeGreaterThan(0)
		aim(world, hero, 'lifeformRay', { x: 10, z: 28 })
		run(world, 1)
		expect(lost(first)).toBe(before)
		expect(lost(second)).toBeGreaterThan(0)
		run(world, 1.5)
		expect(hero.get(aiming)).toBeUndefined()
	})

	it('Siphon Mana breaks as its target runs more than 6 away', async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('runner', ENEMY, { x: 13, z: 20 })
		world.step()
		press(world, hero, 'siphonMana', undefined, foe)
		run(world, 1.2)
		const drained = lost(foe)
		expect(drained).toBeGreaterThan(0)
		order(world, [foe], { type: 'move', point: { x: 40, z: 20 } })
		run(world, 3)
		expect(hero.orders[0]?.type).not.toBe('cast')
		const after = lost(foe)
		run(world, 1)
		expect(lost(foe)).toBe(after)
	})

	it('a channel kept up as its caster walks: he goes where he is told, healed every second, for its time', async () => {
		const { world, hero } = await scene()
		world.damage(hero, 200, hero)
		press(world, hero, 'marchingSong')
		world.step()
		expect(hero.get(walkingChannel)).toBeDefined()
		order(world, [hero], { type: 'move', point: { x: 30, z: 20 } })
		run(world, 3.2)
		expect(hero.pos.x).toBeGreaterThan(18)
		expect(lost(hero)).toBe(140)
		expect(hero.get(walkingChannel)).toBeUndefined()
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('comes out the same twice and from a save mid-hold and mid-channel', async () => {
		const make = async () => {
			const world = await testWorld(game, { size: 48 })
			worlds.push(world)
			const hero = world.spawn('hero', PLAYER, { x: 10, z: 20 })
			const other = world.spawn('hero', PLAYER, { x: 10, z: 26 })
			world.spawn('dummy', ENEMY, { x: 16, z: 20 })
			world.spawn('dummy', ENEMY, { x: 16, z: 26 })
			world.step()
			press(world, hero, 'piercingArrow', { x: 30, z: 20 })
			press(world, other, 'lifeformRay', { x: 16, z: 26 })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 60, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 60, from: 15, rules: game })).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: a hold of what is cast on a unit, a leash tied to nobody, a hold buff that is none, the fields without the pack', () => {
		const problems = checkRules({
			...game,
			abilities: [
				...abilities,
				{ id: 'x', name: 'X', target: 'unit', hold: { max: 1, buff: 'drawn' }, effects: [] },
				{ id: 'y', name: 'Y', target: 'point', channel: { duration: 1, leash: 3 }, effects: [] }
			]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'warning', where: 'abilities.x.hold' }),
				expect.objectContaining({ level: 'error', where: 'abilities.x.hold.buff' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.y.channel.leash' })
			])
		)
		expect(checkRules({ ...game, packs: [] })).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ where: 'abilities.piercingArrow.hold' }),
				expect.objectContaining({ where: 'abilities.lifeformRay.channel.aimed' }),
				expect.objectContaining({ where: 'abilities.marchingSong.channel.walks' })
			])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it("the Data panel offers a hold's numbers and its buff as a buff", () => {
		const fields = editableFields({ editable: 'all' }, 'abilities', abilities[0])
		expect(fields.map((field) => field.path)).toEqual(expect.arrayContaining(['hold.max', 'hold.upTo', 'hold.range.from', 'hold.range.to', 'hold.scale']))
		expect(fields.find((field) => field.path === 'hold.buff')).toMatchObject({ kind: 'id', of: 'buffs' })
		const ray = editableFields({ editable: 'all' }, 'abilities', abilities[3])
		expect(ray.find((field) => field.path === 'channel.aimed')).toMatchObject({ kind: 'boolean' })
	})
})

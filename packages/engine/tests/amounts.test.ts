/**
 * Escape hatch III (E2E-PLAN AB3): an effect's `amount`, `duration` and `radius` in code (`EffectValue`: asked for each
 * target as it lands, and by the tooltip), and the common formulas as data on `damage`, `heal` and a shield (`buff`):
 * `byMaxHealth`, `byCurrentHealth`, `byMissingHealth`, `byStacks`, `byDistance`, `targetScaling`
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	abilityValues,
	applyBuff,
	type BuffDef,
	casterFacts,
	effectFields,
	type Entity,
	missileHit,
	type Rules,
	shieldOf,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], health = 1000, armor = 0): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health, mana: 500, attackDamage: 40, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4, armor },
	sight: 14,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

const buffs: BuffDef[] = [
	{ id: 'spear', name: 'Rend', duration: 4, maxStacks: 10 },
	{ id: 'ward', name: 'Ward', duration: 5 },
	{ id: 'held', name: 'Held', harmful: true, stun: true }
]

/** Captain's R in code: more for what the target lacks, and the tooltip asks it for the caster with no target */
const justice = (context: { caster: { stats: { attackDamage: number } } }, target?: Entity) =>
	150 + context.caster.stats.attackDamage + (target ? 0.25 * (target.maxHealth - target.health) : 0)

const abilities: AbilityDef[] = [
	// Huntress's Javelin Toss: more the farther it flew, three times at the most
	{
		id: 'javelin',
		name: 'Javelin Toss',
		target: 'direction',
		range: 20,
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: 20,
				radius: 0.4,
				pierce: false,
				effects: [{ type: 'damage', amount: 70, damageType: 'true', byDistance: { per: 0.2, most: 3 } }]
			}
		]
	},
	// Death and Decay: a share of max health every round of the zone (four a second)
	{
		id: 'decay',
		name: 'Death and Decay',
		target: 'point',
		range: 20,
		effects: [{ type: 'zone', duration: 1, radius: 3, effects: [{ type: 'damage', byMaxHealth: 0.01, radius: 3, damageType: 'true' }] }]
	},
	// Spearwraith's Rend: so much for each spear in the target
	{
		id: 'rend',
		name: 'Rend',
		target: 'none',
		effects: [{ type: 'damage', amount: 20, radius: 10, damageType: 'true', byStacks: { buff: 'spear', amount: 10 } }]
	},
	// Captain's Final Judgment, in code
	{
		id: 'justice',
		name: 'Final Judgment',
		target: 'unit',
		range: 20,
		targets: { enemies: true },
		description: 'Deals {damage}',
		effects: [{ type: 'damage', amount: justice, damageType: 'true' }]
	},
	// a heal of a tenth of max health, and of a fifth of what it lacks
	{
		id: 'mend',
		name: 'Mend',
		target: 'unit',
		range: 20,
		targets: { allies: true, self: true },
		effects: [{ type: 'heal', byMaxHealth: 0.1, byMissingHealth: 0.2 }]
	},
	// a shield of 50 and a tenth of the target's max health
	{
		id: 'aegis',
		name: 'Aegis',
		target: 'unit',
		range: 20,
		targets: { allies: true, self: true },
		effects: [{ type: 'buff', buff: 'ward', amount: 50, byMaxHealth: 0.1 }]
	},
	// as much as the target's armor, twice, and a twentieth of its health now
	{
		id: 'sunder',
		name: 'Sunder',
		target: 'unit',
		range: 20,
		targets: { enemies: true },
		effects: [{ type: 'damage', targetScaling: { armor: 2 }, byCurrentHealth: 0.05, damageType: 'true' }]
	},
	// a stun a second longer for each spear in the target, around a point as big as the caster's attack damage says
	{
		id: 'pin',
		name: 'Pin',
		target: 'point',
		range: 20,
		effects: [
			{
				type: 'buff',
				buff: 'held',
				radius: (context) => context.caster.stats.attackDamage / 20,
				duration: (_context, target) => 1 + (target?.buffs.find((buff) => buff.id === 'spear')?.stacks ?? 0)
			}
		]
	}
]

const game: Rules = {
	id: 'amounts',
	name: 'Amounts',
	units: [
		unit(
			'champion',
			abilities.map((ability) => ability.id)
		),
		unit('dummy', [], 1000, 15)
	],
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

const cast = (world: World, caster: Entity, ability: string, aim: { point?: Vec2; target?: Entity } = {}) =>
	world.issue({
		type: 'cast',
		player: caster.owner,
		entities: [caster.id],
		ability,
		target: aim.target?.id,
		point: aim.point ?? (aim.target ? { x: aim.target.pos.x, z: aim.target.pos.z } : { x: caster.pos.x, z: caster.pos.z })
	})

const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('the formulas as data', () => {
	it('Javelin Toss: as far as it flew makes it more, three times at the most', async () => {
		for (const [gap, most] of [
			[4, false],
			[16, true]
		] as const) {
			const world = await made()
			const huntress = world.spawn('champion', PLAYER, { x: 10, z: 30 })
			const dummy = world.spawn('dummy', ENEMY, { x: 10 + gap, z: 30 })
			world.step()
			let flew = 0
			world.events.on(missileHit, ({ missile }) => void (flew = missile.travelled))
			cast(world, huntress, 'javelin', { point: { x: 30, z: 30 } })
			run(world, 2, () => dummy.health < dummy.maxHealth)
			expect(flew).toBeGreaterThan(gap - 2)
			expect(lost(dummy)).toBeCloseTo(most ? 210 : 70 * (1 + 0.2 * flew), 6)
		}
	})

	it('Death and Decay: a hundredth of max health each round of the zone, 4 of them in its second', async () => {
		const world = await made()
		const caster = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 16, z: 30 })
		world.step()
		cast(world, caster, 'decay', { point: { x: 16, z: 30 } })
		run(world, 2)
		expect(lost(dummy)).toBeCloseTo(40, 6)
	})

	it('Rend: 20 and 10 for each spear; none, 20', async () => {
		const world = await made()
		const spearwraith = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const speared = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		const clean = world.spawn('dummy', ENEMY, { x: 14, z: 33 })
		world.step()
		applyBuff(world, speared, 'spear', undefined, spearwraith)
		speared.buffs[0].stacks = 3
		cast(world, spearwraith, 'rend')
		run(world, 0.3, () => clean.health < clean.maxHealth)
		expect(lost(speared)).toBe(50)
		expect(lost(clean)).toBe(20)
	})

	it("a heal by max and missing health, a shield by max health, damage by the target's armor and health now", async () => {
		const world = await made()
		const caster = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const ally = world.spawn('champion', PLAYER, { x: 12, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		world.step()
		ally.health = 500
		cast(world, caster, 'mend', { target: ally })
		run(world, 0.3, () => ally.health > 500)
		// 100 of the max, 100 of the 500 it lacked
		expect(ally.health).toBe(700)
		caster.abilities.forEach((state) => (state.cooldown = 0))
		cast(world, caster, 'aegis', { target: ally })
		run(world, 0.3, () => shieldOf(ally) > 0)
		expect(shieldOf(ally)).toBe(150)
		cast(world, caster, 'sunder', { target: dummy })
		run(world, 0.3, () => dummy.health < dummy.maxHealth)
		// twice its 15 armor, and a twentieth of its 1000
		expect(lost(dummy)).toBe(80)
	})
})

describe('amounts in code', () => {
	it('Final Judgment: for what the target lacks as it lands; the tooltip asks it for the caster with none', async () => {
		const world = await made()
		const captain = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		world.step()
		dummy.health = 600
		cast(world, captain, 'justice', { target: dummy })
		run(world, 0.3, () => dummy.health < 600)
		// 150, its 40 attack damage, a quarter of the 400 it lacked
		expect(600 - dummy.health).toBe(290)
		expect(abilityValues(world.registry.ability('justice'), 1, casterFacts(world, captain)).get('damage')?.total).toBe(190)
	})

	it("a radius and a duration in code: as big as the caster's attack damage says, longer for each spear", async () => {
		const world = await made()
		const caster = world.spawn('champion', PLAYER, { x: 10, z: 30 })
		const near = world.spawn('dummy', ENEMY, { x: 16, z: 30 })
		const far = world.spawn('dummy', ENEMY, { x: 18.6, z: 30 })
		world.step()
		applyBuff(world, near, 'spear', undefined, caster)
		near.buffs[0].stacks = 2
		cast(world, caster, 'pin', { point: { x: 16, z: 30 } })
		run(world, 0.3, () => near.buffs.some((buff) => buff.id === 'held'))
		// a radius of 2 (40 / 20): the one 2.6 away is not in it, its edge 2.1 out
		expect(far.buffs.some((buff) => buff.id === 'held')).toBe(false)
		expect(near.buffs.find((buff) => buff.id === 'held')!.remaining).toBeGreaterThan(2.8)
	})

	it('comes out the same twice and from a save in the middle of the zone', async () => {
		const make = async () => {
			const world = await made()
			const caster = world.spawn('champion', PLAYER, { x: 10, z: 30 })
			world.spawn('dummy', ENEMY, { x: 16, z: 30 })
			world.step()
			cast(world, caster, 'decay', { point: { x: 16, z: 30 } })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the Data panel', () => {
	it('offers damage, heal and a shield their formulas field by field', () => {
		for (const type of ['damage', 'heal', 'buff']) {
			const paths = effectFields(game, type).map((field) => field.path)
			expect(paths).toEqual(
				expect.arrayContaining([
					'amount',
					'byMaxHealth',
					'byCurrentHealth',
					'byMissingHealth',
					'byStacks.buff',
					'byStacks.of',
					'byStacks.amount',
					'byDistance.per',
					'byDistance.most',
					'targetScaling.armor'
				])
			)
		}
	})
})

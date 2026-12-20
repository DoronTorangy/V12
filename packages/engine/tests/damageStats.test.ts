/**
 * The stats that make damage and healing more or less (items-and-spells plan, phase 2): `incomingDamage` (and of each
 * type: `incomingMagicDamage`), `outgoingDamage` and `incomingHealing`. Applied after armor and before shields, added
 * up on each side, never below none; a game's own formula through `RuleSettings.combat.damageScale` and `healingScale`
 */
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	type BuffDef,
	checkRules,
	damageScale,
	healingScale,
	noStats,
	type Rules,
	shieldOf,
	type Stats,
	statsOf
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const buffs: BuffDef[] = [
	{ id: 'stoneskin', name: 'Stoneskin', stats: { incomingDamage: -0.3 } },
	{ id: 'sundered', name: 'Sundered', harmful: true, stats: { incomingMagicDamage: 0.1 } },
	{ id: 'exposed', name: 'Exposed', harmful: true, stats: { incomingPhysicalDamage: 0.5 } },
	{ id: 'fragile', name: 'Fragile', harmful: true, stats: { incomingTrueDamage: 1 } },
	{ id: 'withered', name: 'Withered', harmful: true, stats: { outgoingDamage: -0.35 } },
	{ id: 'wrath', name: 'Wrath', stats: { outgoingDamage: 0.2 } },
	{ id: 'grievous', name: 'Grievous', harmful: true, stats: { incomingHealing: -0.4 } },
	{ id: 'ward', name: 'Ward', shield: 50 },
	{ id: 'immaterial', name: 'Immaterial', stats: { incomingDamage: -1.5, incomingHealing: -3 } }
]

function rules(): Rules {
	const game = fixtureGame()
	// no armor on anyone, so that what arrives is what the stats make of it
	for (const def of game.units) if (def.stats.armor) def.stats = { ...def.stats, armor: 0 }
	return { ...game, buffs: [...(game.buffs ?? []), ...buffs] }
}

async function pair() {
	const world = await testWorld(rules())
	const target = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const source = world.spawn('soldier', ENEMY, { x: 22, z: 20 })
	const hurt = () => target.maxHealth - target.health
	return { world, target, source, hurt }
}

describe('incoming and outgoing damage', () => {
	it('are core stats every unit has, at none', async () => {
		const { world, target } = await pair()
		const stats = statsOf(world, target)
		for (const key of ['incomingDamage', 'incomingPhysicalDamage', 'incomingMagicDamage', 'incomingTrueDamage', 'outgoingDamage', 'incomingHealing'])
			expect(stats[key]).toBe(0)
		expect(checkRules(rules()).filter((problem) => problem.level !== 'warning')).toEqual([])
		world.dispose()
	})

	it('make what a unit takes less or more, of every type or of one', async () => {
		const { world, target, source, hurt } = await pair()
		applyBuff(world, target, 'stoneskin')
		world.damage(target, 100, source, { damageType: 'physical' })
		expect(hurt()).toBeCloseTo(70, 6)
		applyBuff(world, target, 'sundered')
		target.health = target.maxHealth
		world.damage(target, 100, source, { damageType: 'magic' })
		// -30% and +10% of magic: added up
		expect(hurt()).toBeCloseTo(80, 6)
		target.health = target.maxHealth
		world.damage(target, 100, source, { damageType: 'physical' })
		// the magic part does nothing to physical
		expect(hurt()).toBeCloseTo(70, 6)
		applyBuff(world, target, 'fragile')
		target.health = target.maxHealth
		world.damage(target, 100, source, { damageType: 'true' })
		expect(hurt()).toBeCloseTo(170, 6)
		world.dispose()
	})

	it('of the source makes all it deals less or more, and multiplies with the target’s', async () => {
		const { world, target, source, hurt } = await pair()
		applyBuff(world, source, 'withered')
		world.damage(target, 100, source, { damageType: 'magic' })
		expect(hurt()).toBeCloseTo(65, 6)
		applyBuff(world, target, 'exposed')
		target.health = target.maxHealth
		world.damage(target, 100, source, { damageType: 'physical' })
		expect(hurt()).toBeCloseTo(100 * 0.65 * 1.5, 6)
		// damage with no source is only the target's
		target.health = target.maxHealth
		world.damage(target, 100, undefined, { damageType: 'physical' })
		expect(hurt()).toBeCloseTo(150, 6)
		world.dispose()
	})

	it('stacks: two of the same add up, and a buff by its stacks', async () => {
		const game = rules()
		game.buffs!.push({ id: 'cracks', name: 'Cracks', harmful: true, maxStacks: 5, perStack: true, stats: { incomingDamage: 0.1 } })
		const world = await testWorld(game)
		const target = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		applyBuff(world, target, 'stoneskin')
		applyBuff(world, target, 'cracks')
		target.buffs.find((instance) => instance.id === 'cracks')!.stacks = 3
		expect(statsOf(world, target).incomingDamage).toBeCloseTo(-0.3 + 0.3, 6)
		world.damage(target, 100)
		expect(target.maxHealth - target.health).toBeCloseTo(100, 6)
		world.dispose()
	})

	it('comes before shields: the shield takes what is left once it is made less', async () => {
		const { world, target, source, hurt } = await pair()
		applyBuff(world, target, 'stoneskin')
		applyBuff(world, target, 'ward')
		world.damage(target, 100, source)
		// 70 arrives, 50 of it on the shield
		expect(shieldOf(target)).toBe(0)
		expect(hurt()).toBeCloseTo(20, 6)
		world.dispose()
	})

	it('never turns damage into healing, nor healing into harm', async () => {
		const { world, target, source, hurt } = await pair()
		target.health = 100
		applyBuff(world, target, 'immaterial')
		world.damage(target, 100, source)
		expect(target.health).toBe(100)
		expect(world.heal(target, 50)).toBe(0)
		expect(target.health).toBe(100)
		expect(hurt()).toBe(target.maxHealth - 100)
		expect(damageScale('magic', { ...noStats(), incomingDamage: -2 } as Stats, { ...noStats(), outgoingDamage: -2 } as Stats)).toBe(0)
		expect(healingScale({ ...noStats(), incomingHealing: -5 } as Stats)).toBe(0)
		world.dispose()
	})

	it('reach attacks and abilities alike: an attack of a weakened source deals less', async () => {
		const { world, target, source, hurt } = await pair()
		applyBuff(world, source, 'wrath')
		world.damage(target, 50, source, { attack: true })
		expect(hurt()).toBeCloseTo(60, 6)
		world.dispose()
	})
})

describe('incoming healing', () => {
	it('makes a heal less: an anti-heal', async () => {
		const { world, target } = await pair()
		target.health = 50
		applyBuff(world, target, 'grievous')
		expect(world.heal(target, 100)).toBeCloseTo(60, 6)
		world.dispose()
	})

	it('is the game’s to work out in its own way', async () => {
		const game = rules()
		game.settings = { combat: { healingScale: () => 2, damageScale: (type) => (type === 'magic' ? 0 : 1) } }
		const world = await testWorld(game)
		const target = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		target.health = 50
		expect(world.heal(target, 10)).toBe(20)
		world.damage(target, 30, undefined, { damageType: 'magic' })
		expect(target.health).toBe(70)
		world.damage(target, 30, undefined, { damageType: 'physical' })
		expect(target.health).toBe(40)
		world.dispose()
	})
})

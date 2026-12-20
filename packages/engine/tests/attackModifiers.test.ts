/**
 * Attack modifiers with slots (items-and-spells plan, phase 2): what a unit's attacks set off (`onHit`), from its
 * abilities, items and buffs alike, each in a `slot`. Of one slot only the highest `priority` goes off; different slots,
 * and none, add up. A game turns the rule off or decides its own (`RuleSettings.combat.attackModifiers`); one that
 * cannot go now (cooling, its buff gone) leaves its slot to the next
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type AttackModifier,
	type BuffDef,
	checkRules,
	defaultSettings,
	effectFields,
	hasBuff,
	type Rules,
	type UnitTypeDef
} from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[] = []): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 0, armor: 0 },
	sight: 10,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 0 }],
	abilities
})

const hit = (amount: number) => [{ type: 'damage' as const, amount, damageType: 'true' as const }]

const buffs: BuffDef[] = [
	// orbs, as a classic RTS has them: one at a time
	{ id: 'frost-orb', name: 'Frost Orb', passive: [{ type: 'onHit', slot: 'orb', priority: 1, effects: [{ type: 'buff', buff: 'chilled' }] }] },
	{ id: 'fire-orb', name: 'Fire Orb', passive: [{ type: 'onHit', slot: 'orb', priority: 2, effects: hit(20) }] },
	{ id: 'lesser-fire-orb', name: 'Lesser Fire Orb', passive: [{ type: 'onHit', slot: 'orb', effects: hit(7) }] },
	{ id: 'chilled', name: 'Chilled', harmful: true, duration: 5, percent: { moveSpeed: -0.3 } },
	// another slot, and none: they add up
	{ id: 'venom', name: 'Venom', passive: [{ type: 'onHit', slot: 'poison', effects: hit(3) }] },
	{ id: 'thorn-edge', name: 'Thorn Edge', passive: [{ type: 'onHit', effects: hit(1) }] },
	// an orb that rests between hits
	{ id: 'slow-orb', name: 'Slow Orb', passive: [{ type: 'onHit', slot: 'orb', priority: 5, cooldown: 10, effects: hit(100) }] }
]

const abilities: AbilityDef[] = [
	// an orb learned, of the same priority as the lesser fire orb: the ability comes first
	{ id: 'searing-arrows', name: 'Searing Arrows', target: 'passive', effects: [{ type: 'onHit', slot: 'orb', effects: hit(5) }] }
]

function rules(settings?: Rules['settings']): Rules {
	return { id: 'orbs', name: 'Orbs', units: [unit('hero', ['searing-arrows']), unit('plain'), unit('dummy')], abilities, buffs, settings }
}

async function pair(game = rules(), attacker = 'plain') {
	const world = await testWorld(game)
	const source = world.spawn(attacker, PLAYER, { x: 20, z: 20 })
	const target = world.spawn('dummy', ENEMY, { x: 21, z: 20 })
	if (attacker === 'hero') source.abilities.find((state) => state.id === 'searing-arrows')!.level = 1
	// an attack's blow of 10, and what it sets off on top
	const strike = () => {
		const before = target.health
		world.damage(target, 10, source, { attack: true })
		return before - target.health - 10
	}
	return { world, source, target, strike }
}

describe('attack modifiers', () => {
	it('of one slot: only the highest priority goes off', async () => {
		const { world, source, target, strike } = await pair()
		applyBuff(world, source, 'frost-orb')
		applyBuff(world, source, 'fire-orb')
		expect(strike()).toBe(20)
		expect(hasBuff(target, 'chilled')).toBe(false)
		world.dispose()
	})

	it('of different slots, and of none, add up', async () => {
		const { world, source, strike } = await pair()
		applyBuff(world, source, 'fire-orb')
		applyBuff(world, source, 'venom')
		applyBuff(world, source, 'thorn-edge')
		expect(strike()).toBe(20 + 3 + 1)
		world.dispose()
	})

	it('of equal priority: the ability before what is carried and the buffs', async () => {
		const { world, source, strike } = await pair(rules(), 'hero')
		applyBuff(world, source, 'lesser-fire-orb')
		expect(strike()).toBe(5)
		world.dispose()
	})

	it('one that cannot go now leaves its slot to the next', async () => {
		const { world, source, strike } = await pair()
		applyBuff(world, source, 'fire-orb')
		applyBuff(world, source, 'slow-orb')
		expect(strike()).toBe(100)
		// resting: the fire orb has the slot meanwhile
		expect(strike()).toBe(20)
		world.dispose()
	})

	it('is the game’s to turn off: everything goes off', async () => {
		const { world, source, target, strike } = await pair(rules({ combat: { attackModifiers: (_world, _attacker, _target, modifiers) => modifiers } }))
		applyBuff(world, source, 'frost-orb')
		applyBuff(world, source, 'fire-orb')
		expect(strike()).toBe(20)
		expect(hasBuff(target, 'chilled')).toBe(true)
		world.dispose()
	})

	it('is the game’s to decide in code: it is told where each comes from, its slot and priority', async () => {
		const seen: Pick<AttackModifier, 'from' | 'slot' | 'priority'>[] = []
		const game = rules({
			combat: {
				// the lowest of each slot, the game's own way
				attackModifiers: (_world, _attacker, _target, modifiers) => {
					seen.push(...modifiers.map(({ from, slot, priority }) => ({ from, slot, priority })))
					return modifiers.filter(
						(modifier) => modifier.priority === Math.min(...modifiers.filter((other) => other.slot === modifier.slot).map((other) => other.priority))
					)
				}
			}
		})
		const { world, source, target, strike } = await pair(game)
		applyBuff(world, source, 'frost-orb')
		applyBuff(world, source, 'fire-orb')
		expect(strike()).toBe(0)
		expect(hasBuff(target, 'chilled')).toBe(true)
		expect(seen).toEqual([
			{ from: 'buff', slot: 'orb', priority: 1 },
			{ from: 'buff', slot: 'orb', priority: 2 }
		])
		world.dispose()
	})

	it('is the engine’s rule by default, and the Data panel offers slot and priority on an onHit', () => {
		expect(defaultSettings.combat.attackModifiers).toBeTypeOf('function')
		const fields = effectFields(rules(), 'onHit').map((field) => field.path)
		expect(fields).toContain('slot')
		expect(fields).toContain('priority')
		expect(checkRules(rules()).filter((problem) => problem.level === 'error')).toEqual([])
	})
})

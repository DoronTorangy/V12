/**
 * What an ability says it does, worked out for its caster: values from the stats as they are now, the same as the
 * simulation deals them, in words a player reads; and every value a game's text names is one there is
 */
import { describe, expect, it } from 'vitest'
import {
	type EffectOf,
	abilityText,
	type AbilityDef,
	abilityValues,
	casterFacts,
	createRegistry,
	describeAbility,
	noStats,
	scaled,
	scaledParts,
	type Stats,
	mobaStatsPack
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** What the text is worked out of: the engine's stats and ability power (the MOBA pack's), all 0 but what is said */
const facts = (stats: Partial<Stats> = {}, heroLevel = 1, ownAttackDamage = 0) => ({
	stats: { ...noStats(), abilityPower: 0, ...stats } as Stats,
	heroLevel,
	ownAttackDamage
})

const bolt: AbilityDef = {
	id: 'bolt',
	name: 'Bolt',
	description: 'Deals {damage} magic damage to an enemy within {range}, and slows it by {slow} for {duration}. Costs {mana}',
	target: 'unit',
	range: 6,
	manaCost: [50, 60],
	cooldown: 8,
	values: { slow: { amount: [0.2, 0.3], percent: true } },
	effects: [
		{ type: 'damage', amount: [20, 40], scaling: { abilityPower: 0.1 } },
		{ type: 'buff', buff: 'slowed', duration: 2 }
	]
}

describe('what an ability says it does', () => {
	it('works its values out from the caster as it is now, at its level', () => {
		const values = abilityValues(bolt, 2, facts({ abilityPower: 300 }))
		expect(values.get('damage')).toMatchObject({ total: 70, base: 40, parts: [{ stat: 'abilityPower', ratio: 0.1, amount: 30 }] })
		expect(values.get('slow')).toMatchObject({ total: 30, unit: '%' })
		expect(values.get('mana')!.total).toBe(60)
		expect(values.get('duration')).toMatchObject({ total: 2, unit: 's' })
	})

	it('says it in words: the total, and what it is made of', () => {
		const text = abilityText(describeAbility(bolt, 1, facts({ abilityPower: 200 })))
		expect(text).toBe('Deals 40 (20 + 10% ability power) magic damage to an enemy within 6, and slows it by 20% for 2s. Costs 50')
		// a value all of which is the stats'
		const frost: AbilityDef = { ...bolt, description: 'Deals {damage}', effects: [{ type: 'damage', scaling: { attackDamage: 0.15 } }], values: {} }
		expect(abilityText(describeAbility(frost, 1, facts({ attackDamage: 100 })))).toBe('Deals 15 (15% attack damage)')
		// a name it has no value for is left as written
		expect(abilityText(describeAbility({ ...bolt, description: 'Does {nothing}' }, 1, facts()))).toBe('Does {nothing}')
	})

	it('is the game’s to say: values worked out in code, or all of it', () => {
		const counted: AbilityDef = {
			...bolt,
			description: 'Hits {hits} times for {each}',
			values: {
				hits: (context) => 2 + context.level,
				each: (context) => ({ ...context.value('damage')!, total: context.value('damage')!.total / 2 })
			}
		}
		// the share of a stat shows even while the caster has none of it, as it would once it had
		expect(abilityText(describeAbility(counted, 1, facts()))).toBe('Hits 3 times for 10 (20 + 10% ability power)')
		const said: AbilityDef = { ...bolt, describe: (context) => `Level ${context.level}: {damage}` }
		expect(abilityText(describeAbility(said, 2, facts()))).toBe('Level 2: 40 (40 + 10% ability power)')
		const built: AbilityDef = { ...bolt, describe: () => ['Built ', { name: 'x', value: { total: 7, base: 7, parts: [] } }] }
		expect(abilityText(describeAbility(built, 1, facts()))).toBe('Built 7')
	})

	it('comes to what the simulation deals', async () => {
		const world = await testWorld({
			...fixtureGame(),
			packs: [...fixtureGame().packs!, mobaStatsPack()],
			abilities: [...fixtureGame().abilities!, bolt]
		})
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		const effect = bolt.effects[0] as EffectOf<'damage'>
		for (const level of [1, 2]) {
			const said = abilityValues(bolt, level, casterFacts(world, hero)).get('damage')!.total
			const dealt = scaled(world, hero, (effect.amount as number[])[level - 1], effect.scaling, level)
			expect(said).toBeCloseTo(dealt)
		}
		expect(scaledParts(10, { level: 5 }, 1, facts({}, 3)).total).toBe(20)
	})

	it('names only values there are, in every ability of the fixture game', () => {
		for (const game of [fixtureGame()]) {
			const registry = createRegistry(game)
			for (const ability of registry.abilities.all()) {
				if (!ability.description && !ability.describe) continue
				for (const level of [1, ability.maxLevel ?? 1]) {
					// with the buffs of the game, as the tooltip has them: how long they last is a value too
					const buff = (id: string) => (registry.buffs.has(id) ? registry.buff(id) : undefined)
					const text = abilityText(describeAbility(ability, level, facts({ abilityPower: 50, attackDamage: 60, armor: 20 }, 3, 50), buff))
					expect(text, `${game.id}: ${ability.id}`).not.toMatch(/\{[a-zA-Z][\w.]*\}/)
				}
			}
		}
	})
})

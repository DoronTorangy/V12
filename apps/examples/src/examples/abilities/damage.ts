/**
 * Damage and heal: the `damage`, `heal` and `mana` effects, how much they do (by level, by the target's health, by
 * chance), and the conditions that pick one or the other (`if`). A mage casts each on a row of sparring footmen and on a
 * wounded ally
 */
import type { AbilityDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import type { Family } from './family'
import { caster, lineUp, sparring } from './kit'

const abilities: AbilityDef[] = [
	{
		// the plainest: magic damage to the unit it is cast on
		id: 'abilitiesFireBolt',
		name: 'Fire Bolt',
		description: 'Burns an enemy for {damage}',
		hotkey: 'Q',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		manaCost: 40,
		cooldown: 1,
		effects: [{ type: 'damage', amount: 140, damageType: 'magic' }]
	},
	{
		// a radius makes it an area: every enemy within 2.5 cells of the spot
		id: 'abilitiesShockBlast',
		name: 'Shock Blast',
		description: 'Blasts the ground: {damage} to every enemy within {radius}',
		hotkey: 'W',
		target: 'point',
		range: 9,
		manaCost: 60,
		cooldown: 1.5,
		effects: [{ type: 'damage', amount: 90, radius: 2.5 }]
	},
	{
		// an `if` asks about the target: below half its health it takes true damage that ignores armor, more the more it lacks
		id: 'abilitiesExecute',
		name: 'Execute',
		description: 'Below half health, a blow of true damage that grows with the health it lacks; above, a plain cut',
		hotkey: 'E',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		manaCost: 50,
		cooldown: 1,
		effects: [
			{
				type: 'if',
				target: { healthBelow: 0.5 },
				effects: [{ type: 'damage', amount: 150, byMissingHealth: 0.5, damageType: 'true' }],
				otherwise: [{ type: 'damage', amount: 60, damageType: 'physical' }]
			}
		]
	},
	{
		// heal reaches allies: the wounded footman beside the mage
		id: 'abilitiesHolyLight',
		name: 'Holy Light',
		description: 'Heals an ally for {heal}',
		hotkey: 'R',
		target: 'unit',
		targets: { allies: true, self: true },
		range: 8,
		manaCost: 50,
		cooldown: 1,
		effects: [{ type: 'heal', amount: 200 }]
	},
	{
		// hurt one, heal the caster: two effects, one with `on: 'caster'`
		id: 'abilitiesDrain',
		name: 'Drain',
		description: 'Takes {damage} from an enemy and heals the caster as much',
		hotkey: 'T',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		manaCost: 40,
		cooldown: 1,
		effects: [
			{ type: 'damage', amount: 80 },
			{ type: 'heal', amount: 80, on: 'caster' }
		]
	},
	{
		// the three most hurt allies around the caster, picked by a condition, sorted and limited
		id: 'abilitiesMend',
		name: 'Mend',
		description: 'Heals the three most hurt allies near for {heal}, and gives them back mana',
		hotkey: 'D',
		target: 'none',
		manaCost: 60,
		cooldown: 2,
		effects: [
			{ type: 'heal', amount: 120, radius: 8, affects: 'allies', sort: 'lowestHealthShare', limit: 3 },
			{ type: 'mana', amount: 50, radius: 8 }
		]
	},
	{
		// a zone hurts those inside four times a second: a share of their most health, so it bites big and small alike
		id: 'abilitiesDecay',
		name: 'Decay',
		description: 'Rots the ground for 4 seconds: each second, 4% of the most health of every enemy on it',
		hotkey: 'F',
		target: 'point',
		range: 9,
		manaCost: 70,
		cooldown: 3,
		effects: [{ type: 'zone', radius: 2.5, duration: 4, effects: [{ type: 'damage', amount: 0, byMaxHealth: 0.01, damageType: 'true' }] }]
	},
	{
		// a chance on any effect: here a third of the time it strikes twice
		id: 'abilitiesLuckyStrike',
		name: 'Lucky Strike',
		description: 'Strikes for 70, and a third of the time for 140 more',
		hotkey: 'G',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.5,
		effects: [
			{ type: 'damage', amount: 70, damageType: 'physical' },
			{ type: 'damage', amount: 140, damageType: 'physical', chance: 0.33 }
		]
	}
]

export const damage: Family = {
	abilities,
	units: [
		caster(
			'abilitiesHealer',
			'Battle mage',
			abilities.map((each) => each.id)
		),
		sparring('abilitiesTarget', 'Sparring footman'),
		// an ally to heal: it comes in wounded, and does not heal by itself
		sparring('abilitiesWounded', 'Wounded footman', { stats: { health: 900, moveSpeed: 3.2, armor: 5 } })
	],
	example: {
		id: 'abilities-damage',
		category: 'abilities',
		title: 'Damage and heal',
		summary:
			'Damage, heal and mana: plain amounts, areas, a blow that grows with the health the target lacks, a condition, a chance. Press a button to cast it; the wounded footman on the left is the one healed.',
		tags: ['damage', 'heal', 'mana', 'execute', 'if', 'chance', 'zone', 'true damage'],
		source: ['examples/abilities/damage.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Damage and heal', players: 2 }),
		start: (world) => {
			lineUp(world, 'abilitiesHealer', 'abilitiesTarget', 3, 'abilitiesWounded')
			const wounded = world.named('ally')
			if (wounded) wounded.health = wounded.maxHealth * 0.3
		}
	}
}

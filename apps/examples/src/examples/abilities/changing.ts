/**
 * Changing abilities while the game runs (the ability changes pack, `abilityChangesPack`): one granted for a while,
 * one swapped for a stronger one for a cast, an enemy's ultimate stolen, an enemy taken over, one upgraded for good;
 * and forms (`morph`): a demon form for a while, a cougar form turned on and off, each with abilities of its own
 */
import { type AbilityDef, type BuffDef, defineCommand, upgradeAbility } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER } from '../common/units'
import type { Family } from './family'
import { caster, put, sparring } from './kit'

const buffs: BuffDef[] = [{ id: 'abilitiesSiphoned', name: 'Siphoned', harmful: true, duration: 3, percent: { moveSpeed: -0.5 } }]

const abilities: AbilityDef[] = [
	{
		// added after the caster's others, for 20 seconds
		id: 'abilitiesGift',
		name: 'Gift',
		description: 'Holy Nova, added to the card for 20 seconds',
		hotkey: 'Q',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'grantAbility', ability: 'abilitiesHolyNova', atLevel: 1, duration: 20, on: 'caster' }]
	},
	{
		// Wildfire gives way to its awakened form for one cast, then comes back
		id: 'abilitiesAwaken',
		name: 'Awaken',
		description: 'Wildfire becomes Wildfire Awakened for one cast',
		hotkey: 'W',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'swapAbility', from: 'abilitiesWildfire', ability: 'abilitiesWildfireAwakened', uses: 1, on: 'caster' }]
	},
	{
		id: 'abilitiesWildfire',
		name: 'Wildfire',
		description: 'Burns round the nearest enemy for 60',
		hotkey: 'E',
		target: 'point',
		range: 9,
		cooldown: 0.5,
		effects: [{ type: 'damage', amount: 60, radius: 1.5 }]
	},
	{
		// the target's ultimate in the place of Hijack, for one cast
		id: 'abilitiesHijack',
		name: 'Hijack',
		description: 'Takes the warlock’s ultimate, Cataclysm, for one cast in its place',
		hotkey: 'R',
		target: 'unit',
		targets: { enemies: true },
		range: 12,
		cooldown: 1,
		effects: [{ type: 'stealAbility', pick: 'ultimate' }]
	},
	{
		id: 'abilitiesTakeOver',
		name: 'Take over',
		description: 'An enemy footman is yours for 15 seconds',
		hotkey: 'T',
		target: 'unit',
		targets: { enemies: true },
		range: 12,
		cooldown: 1,
		effects: [{ type: 'convert', duration: 15 }]
	},
	{
		// what it may be made into for good (`upgrades`): the Upgrade button picks it
		id: 'abilitiesSiphon',
		name: 'Siphon Power',
		description: 'A blow of 60; upgraded, it slows and heals the caster too',
		hotkey: 'D',
		target: 'unit',
		targets: { enemies: true },
		range: 9,
		cooldown: 0.5,
		upgrades: ['abilitiesSiphonAugmented'],
		effects: [{ type: 'damage', amount: 60 }]
	},
	{
		// another unit type where it stands, for 15 seconds: its stats and its abilities
		id: 'abilitiesMetamorphosis',
		name: 'Metamorphosis',
		description: 'A demon for 15 seconds, with a demon’s strength and spells',
		hotkey: 'F',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'morph', into: 'abilitiesDemonForm', duration: 15 }]
	},
	{
		// cast again (the cougar has it too) to turn back
		id: 'abilitiesAspect',
		name: 'Cougar Form',
		description: 'A cougar until cast again, with a pounce of its own',
		hotkey: 'G',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'morph', into: 'abilitiesCougar', toggle: true }]
	}
]

const more: AbilityDef[] = [
	{
		id: 'abilitiesHolyNova',
		name: 'Holy Nova',
		description: 'Heals allies and burns enemies within 4',
		hotkey: 'Z',
		target: 'none',
		cooldown: 0.5,
		effects: [
			{ type: 'heal', amount: 100, radius: 4 },
			{ type: 'damage', amount: 60, radius: 4 }
		]
	},
	{
		id: 'abilitiesWildfireAwakened',
		name: 'Wildfire Awakened',
		description: 'Burns round the nearest enemy for 250',
		hotkey: 'E',
		target: 'point',
		range: 9,
		cooldown: 0.5,
		effects: [{ type: 'damage', amount: 250, radius: 3 }]
	},
	{
		id: 'abilitiesSiphonAugmented',
		name: 'Siphon Power+',
		description: 'A blow of 60 that slows, and heals the caster as much',
		hotkey: 'D',
		target: 'unit',
		targets: { enemies: true },
		range: 9,
		cooldown: 0.5,
		effects: [
			{ type: 'damage', amount: 60 },
			{ type: 'buff', buff: 'abilitiesSiphoned' },
			{ type: 'heal', amount: 60, on: 'caster' }
		]
	},
	{
		id: 'abilitiesCataclysm',
		name: 'Cataclysm',
		description: 'The warlock’s ultimate: fire falls round the spot',
		target: 'point',
		range: 12,
		ultimate: true,
		cooldown: 30,
		effects: [{ type: 'after', delay: 0.8, effects: [{ type: 'damage', amount: 200, radius: 3.5 }] }]
	},
	{
		id: 'abilitiesChaosBolt',
		name: 'Chaos Bolt',
		description: 'A demon’s bolt for 160',
		hotkey: 'Q',
		target: 'unit',
		targets: { enemies: true },
		range: 9,
		cooldown: 0.5,
		effects: [{ type: 'missile', homing: true, speed: 16, effects: [{ type: 'damage', amount: 160 }] }]
	},
	{
		id: 'abilitiesPounce',
		name: 'Pounce',
		description: 'Leaps at the spot, clawing round where it lands',
		hotkey: 'W',
		target: 'point',
		range: 5,
		cooldown: 0.5,
		effects: [{ type: 'dash', distance: 5, speed: 16, leap: 1, effects: [{ type: 'damage', amount: 80, radius: 1.5 }] }]
	}
]

/** Makes Siphon Power into Siphon Power+ for good: what a player's pick of an upgrade does (`upgradeAbility`) */
export const upgrade = defineCommand('abilities.upgrade', {}, (world, player) => {
	const unit = world.named('caster')
	if (unit && unit.owner === player) upgradeAbility(world, unit, 'abilitiesSiphon', 'abilitiesSiphonAugmented')
})

export const changing: Family = {
	abilities,
	more,
	buffs,
	commands: [upgrade],
	units: [
		caster(
			'abilitiesShifter',
			'Shifter',
			abilities.map((each) => each.id)
		),
		// the forms: unit types of their own, with what they cast
		caster('abilitiesDemonForm', 'Demon form', ['abilitiesChaosBolt'], {
			radius: 0.6,
			stats: {
				health: 2000,
				healthRegen: 10,
				mana: 1000,
				manaRegen: 60,
				attackDamage: 60,
				attackSpeed: 1,
				attackRange: 0.7,
				moveSpeed: 4.6,
				armor: 15
			}
		}),
		caster('abilitiesCougar', 'Cougar', ['abilitiesPounce', 'abilitiesAspect'], {
			radius: 0.45,
			stats: { health: 1200, healthRegen: 4, mana: 1000, manaRegen: 60, attackDamage: 45, attackSpeed: 1.4, attackRange: 0.5, moveSpeed: 5.5 }
		}),
		// an enemy with an ultimate to steal
		sparring('abilitiesWarlock', 'Warlock', { abilities: ['abilitiesCataclysm'] })
	],
	example: {
		id: 'abilities-changing',
		category: 'abilities',
		title: 'Changing abilities and forms',
		summary:
			'An ability granted for a while, one swapped for a stronger cast, the warlock’s ultimate stolen, a footman taken over, an upgrade for good, a demon form and a cougar form. Watch the card below change.',
		tags: ['grant', 'swap', 'steal', 'convert', 'upgrade', 'morph', 'form', 'transform', 'shapeshift'],
		source: ['examples/abilities/changing.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Changing', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesShifter', PLAYER, { x: 24, z: 18 }, 'caster')
			put(world, 'abilitiesWarlock', ENEMY, { x: 28, z: 25 }, 'warlock', Math.PI)
			for (const [i, x] of [20, 23].entries()) put(world, 'abilitiesTarget', ENEMY, { x, z: 25 }, `enemy${i + 1}`, Math.PI)
		}
	}
}

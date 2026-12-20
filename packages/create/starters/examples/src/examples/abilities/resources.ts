/**
 * Resources: what abilities cost beyond mana. With the resources pack (`resourcesPack`), pools of a unit's own: energy
 * that comes back, fury built by blows, heat that overheats, ammo that reloads. And health as a cost, a cost that grows
 * with each cast, a toggle that pays with health, and mana burned off an enemy (`manaBurnPack`)
 */
import { type AbilityDef, type BuffDef, poolOf } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import type { Family } from './family'
import { caster, put } from './kit'

const buffs: BuffDef[] = [
	// heat's thresholds: hot at 50 (stronger), and at 100 overheated: silenced, the pool held, then emptied
	{ id: 'abilitiesDangerZone', name: 'Danger Zone', description: 'Hot: 30% more damage', stats: { outgoingDamage: 0.3 } },
	{ id: 'abilitiesOverheat', name: 'Overheated', description: 'Can not cast until it cools', harmful: true, duration: 3, silence: true },
	{
		id: 'abilitiesRiftwalkStacks',
		name: 'Riftwalk',
		description: 'Each makes the next Riftwalk cost as much again',
		duration: 8,
		maxStacks: 4,
		stacking: 'refresh'
	},
	// its carrier's abilities cost health, not mana
	{ id: 'abilitiesBloodTithe', name: 'Blood Tithe', description: 'Spells cost health, not mana', paysWithHealth: true }
]

const abilities: AbilityDef[] = [
	{
		id: 'abilitiesFivePoint',
		name: 'Five Point Strike',
		description: 'Costs 60 energy (energy comes back 10 a second)',
		hotkey: 'Q',
		target: 'direction',
		range: 5,
		cost: { energy: 60 },
		effects: [{ type: 'damage', amount: 80, shape: 'cone', length: 5, angle: 1 }]
	},
	{
		// as much as the fury it has, then all of it spent
		id: 'abilitiesBloodlust',
		name: 'Bloodlust',
		description: 'Heals 30, and 3 for each point of fury; spends all the fury (gathered by its blows)',
		hotkey: 'W',
		target: 'none',
		cooldown: 0.5,
		effects: [
			{ type: 'heal', on: 'caster', amount: (context) => 30 + 3 * (context.effect ? poolOf(context.effect.caster, 'fury') : 0) },
			{ type: 'gain', pool: 'fury', on: 'caster', amount: -100 }
		]
	},
	{
		// fills heat as it goes off: at 50 it is hot, at 100 it overheats
		id: 'abilitiesFlameBurst',
		name: 'Flame Burst',
		description: 'Burns the nearest enemies and gives 25 heat; hot at 50, overheated (silenced) at 100',
		hotkey: 'E',
		target: 'point',
		range: 8,
		cooldown: 0.3,
		gain: { heat: 25 },
		effects: [{ type: 'damage', amount: 50, radius: 2 }]
	},
	{
		id: 'abilitiesBloodRite',
		name: 'Blood Rite',
		description: 'Costs a tenth of the caster’s health: 150 to an enemy',
		hotkey: 'R',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.5,
		healthCost: 0.1,
		effects: [{ type: 'damage', amount: 150 }]
	},
	{
		// each cast leaves a stack that makes the next cost more
		id: 'abilitiesRiftwalk',
		name: 'Riftwalk',
		description: 'A blink for 50 mana, and 50 more for each Riftwalk of the last 8 seconds',
		hotkey: 'T',
		target: 'point',
		range: 5,
		manaCost: 50,
		costGrowth: { buff: 'abilitiesRiftwalkStacks', per: 1 },
		effects: [
			{ type: 'blink', distance: 3 },
			{ type: 'buff', buff: 'abilitiesRiftwalkStacks', stack: true, on: 'caster' }
		]
	},
	{
		id: 'abilitiesManaBurn',
		name: 'Mana Burn',
		description: 'Burns 80 of an enemy’s mana, and deals as much',
		hotkey: 'D',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.5,
		manaCost: 20,
		effects: [{ type: 'manaBurn', amount: 80 }]
	},
	{
		id: 'abilitiesCastTithe',
		name: 'Blood Tithe',
		description: 'Turned on and off: while on, every spell costs health instead of mana',
		hotkey: 'F',
		target: 'none',
		effects: [{ type: 'toggle', buff: 'abilitiesBloodTithe' }]
	}
]

/** What gathers fury: each blow that lands */
const battleFury: AbilityDef = {
	id: 'abilitiesBattleFury',
	name: 'Battle Fury',
	description: 'Each blow that lands: 10 fury',
	target: 'passive',
	effects: [{ type: 'onHit', effects: [{ type: 'gain', pool: 'fury', amount: 10, on: 'caster' }] }]
}

export const resources: Family = {
	abilities,
	more: [battleFury],
	buffs,
	units: [
		caster('abilitiesStriker', 'Striker', [...abilities.map((each) => each.id), battleFury.id], {
			// it strikes the dummy beside it: every attack spends a shot of ammo, and gives fury
			stats: { health: 1500, healthRegen: 15, mana: 400, manaRegen: 8, attackDamage: 25, attackSpeed: 1.6, attackRange: 5, moveSpeed: 4.2 },
			attacks: [{ damagePoint: 0.3, acquisitionRange: 6, projectileSpeed: 30 }],
			attackCost: { ammo: 1 },
			pools: {
				energy: { name: 'Energy', color: '#ffe14d', max: 200, regen: 10 },
				fury: { name: 'Fury', color: '#e0402a', max: 100, start: 0, decay: 8, idle: 3 },
				heat: {
					name: 'Heat',
					color: '#ff7a1a',
					max: 100,
					start: 0,
					decay: 12,
					idle: 2,
					thresholds: [
						{ at: 50, buff: 'abilitiesDangerZone', kept: true },
						{ at: 100, buff: 'abilitiesOverheat', empties: true }
					]
				},
				ammo: { name: 'Ammo', color: '#c8c8c8', max: 6, reload: 2.5 }
			}
		})
	],
	example: {
		id: 'abilities-resources',
		category: 'abilities',
		title: 'Energy, fury, heat, ammo',
		summary:
			'A striker with four pools besides mana: energy that comes back, fury its blows build, heat that overheats, and six shots that reload. It shoots the dummy by itself. Press the buttons to spend them, and watch the bars below.',
		tags: ['resource', 'energy', 'fury', 'rage', 'heat', 'ammo', 'reload', 'health cost', 'mana burn', 'cost'],
		source: ['examples/abilities/resources.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Resources', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesStriker', PLAYER, { x: 24, z: 18 }, 'caster')
			put(world, UNIT.dummy, ENEMY, { x: 24, z: 22.5 }, 'dummy', Math.PI)
			for (const [i, x] of [21.5, 26.5].entries()) put(world, 'abilitiesTarget', ENEMY, { x, z: 24 }, `enemy${i + 1}`, Math.PI)
		}
	}
}

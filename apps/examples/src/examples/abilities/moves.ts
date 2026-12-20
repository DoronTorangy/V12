/**
 * Moves: abilities that move units. The caster leaping, blinking, rushing to an enemy and through it, teleporting;
 * enemies thrown back (into a wall, to be stunned), thrown into each other, thrown over, dragged in; two units trading
 * places; the caster riding an ally. Most need the moves pack (`movesPack`, added in `./kit.ts`)
 */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER } from '../common/units'
import type { Family } from './family'
import { caster, put } from './kit'

const buffs: BuffDef[] = [{ id: 'abilitiesWallStun', name: 'Slammed', harmful: true, duration: 1.5, stun: true }]

const abilities: AbilityDef[] = [
	{
		// a dash with a leap flies over what is between, and hurts round where it lands
		id: 'abilitiesLeap',
		name: 'Leap',
		description: 'Jumps toward the spot and strikes where it lands',
		hotkey: 'Q',
		target: 'point',
		range: 7,
		cooldown: 0.5,
		effects: [{ type: 'dash', distance: 7, speed: 16, leap: 2, effects: [{ type: 'damage', amount: 80, radius: 2 }] }]
	},
	{
		// at once, up to its distance
		id: 'abilitiesBlink',
		name: 'Blink',
		description: 'At once to the spot, up to 8 cells',
		hotkey: 'W',
		target: 'point',
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'blink', distance: 8 }]
	},
	{
		// home: where the side's home is (here its start)
		id: 'abilitiesRecall',
		name: 'Teleport home',
		description: 'Back to where it started, however far',
		hotkey: 'E',
		target: 'none',
		cooldown: 0.5,
		castTime: 0.6,
		effects: [{ type: 'teleport', to: 'home' }]
	},
	{
		// rushes to the unit, to its edge, following it
		id: 'abilitiesCharge',
		name: 'Heroic Charge',
		description: 'Rushes to an enemy and strikes it',
		hotkey: 'R',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		cooldown: 0.5,
		effects: [{ type: 'dash', to: 'target', speed: 22, effects: [{ type: 'damage', amount: 60 }] }]
	},
	{
		// through the unit, 3 cells past its middle
		id: 'abilitiesSweep',
		name: 'Sweeping Blade',
		description: 'Dashes through an enemy, cutting it',
		hotkey: 'T',
		target: 'unit',
		targets: { enemies: true },
		range: 8,
		cooldown: 0.5,
		effects: [{ type: 'dash', to: 'target', through: 3, speed: 20, effects: [{ type: 'damage', amount: 50 }] }]
	},
	{
		// thrown back from the caster; a wall on the way stuns it
		id: 'abilitiesCondemn',
		name: 'Condemn',
		description: 'Throws an enemy back: into the pillar behind it, it is stunned',
		hotkey: 'D',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		cooldown: 0.5,
		effects: [{ type: 'knockback', distance: 5, speed: 20, onWall: [{ type: 'buff', buff: 'abilitiesWallStun' }] }]
	},
	{
		// what it is thrown into is hit and thrown aside too
		id: 'abilitiesDragonsRage',
		name: 'Dragon’s Rage',
		description: 'Kicks an enemy into the others: each it meets is hurt and knocked up',
		hotkey: 'F',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		cooldown: 0.5,
		effects: [
			{
				type: 'knockback',
				distance: 8,
				speed: 16,
				collide: [
					{ type: 'damage', amount: 70 },
					{ type: 'knockback', distance: 1.5, leap: 2, speed: 4 }
				]
			}
		]
	},
	{
		// every enemy round the caster, back 4 cells
		id: 'abilitiesShove',
		name: 'Shove',
		description: 'Throws every enemy within 4 back, through the air',
		hotkey: 'G',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'knockback', distance: 4, speed: 12, radius: 4, leap: 1 }]
	},
	{
		// over the caster, to land on its far side
		id: 'abilitiesFlay',
		name: 'Flay',
		description: 'Throws the enemies near over the caster, to land behind it',
		hotkey: 'Z',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'knockback', direction: 'over', distance: 2.5, leap: 2, speed: 10, radius: 4 }]
	},
	{
		// dragged in to where it landed: a vacuum
		id: 'abilitiesVacuum',
		name: 'Vacuum',
		description: 'Drags every enemy within 4 of the spot into its middle',
		hotkey: 'X',
		target: 'point',
		range: 10,
		cooldown: 0.5,
		effects: [{ type: 'pull', seconds: 0.5, radius: 4, toPoint: true, effects: [{ type: 'damage', amount: 40 }] }]
	},
	{
		// the caster and the target trade places
		id: 'abilitiesSwap',
		name: 'Nether Swap',
		description: 'The caster and an enemy trade places',
		hotkey: 'C',
		target: 'unit',
		targets: { allies: true, enemies: true },
		range: 12,
		cooldown: 0.5,
		effects: [{ type: 'swap' }]
	},
	{
		// out of the world, riding the ally until it ends; healing round as it lets go
		id: 'abilitiesAttach',
		name: 'Ride an ally',
		description: 'Rides the ally for 6 seconds, then heals round it as it lets go',
		hotkey: 'V',
		target: 'unit',
		targets: { allies: true },
		range: 10,
		cooldown: 0.5,
		effects: [{ type: 'attach', duration: 6, onEnd: [{ type: 'heal', amount: 100, radius: 3 }] }]
	}
]

export const moves: Family = {
	abilities,
	buffs,
	units: [
		caster(
			'abilitiesMover',
			'Duelist',
			abilities.map((each) => each.id)
		),
		// a wall to throw things into: a pillar that blocks the ground
		{
			id: 'abilitiesPillar',
			name: 'Pillar',
			kind: 'building',
			radius: 1,
			footprint: { w: 2, d: 2 },
			stats: { health: 5000, armor: 50 },
			invulnerable: true,
			sight: 2
		}
	],
	example: {
		id: 'abilities-moves',
		category: 'abilities',
		title: 'Dash, blink, knockback, pull',
		summary:
			'Leap, blink, teleport home, rush to an enemy and through it; throw enemies back into a pillar, into each other, over you; drag them in; trade places; ride an ally. Press a button to see each.',
		tags: ['dash', 'blink', 'leap', 'teleport', 'knockback', 'pull', 'swap', 'attach', 'collide', 'wall stun', 'movement'],
		source: ['examples/abilities/moves.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Moves', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesMover', PLAYER, { x: 24, z: 16 }, 'caster')
			put(world, 'abilitiesWounded', PLAYER, { x: 20, z: 16 }, 'ally')
			put(world, 'abilitiesTarget', ENEMY, { x: 24, z: 22 }, 'enemy1', Math.PI)
			put(world, 'abilitiesTarget', ENEMY, { x: 22.5, z: 25 }, 'enemy2', Math.PI)
			put(world, 'abilitiesTarget', ENEMY, { x: 25.5, z: 25.5 }, 'enemy3', Math.PI)
			put(world, 'abilitiesTarget', ENEMY, { x: 24, z: 28 }, 'enemy4', Math.PI)
			// pillars behind them, to be thrown into
			put(world, 'abilitiesPillar', world.neutral, { x: 24, z: 31 })
			put(world, 'abilitiesPillar', world.neutral, { x: 20, z: 30 })
			put(world, 'abilitiesPillar', world.neutral, { x: 28, z: 30 })
		}
	}
}

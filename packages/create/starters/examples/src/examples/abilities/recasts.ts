/**
 * Recasts, charges, holds and channels: abilities used several times in a row, cast again for a second part, charged
 * by stacks, made ready again, held down to charge (the holds pack), and kept up while aimed, while walking, or while
 * the target stays near
 */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import type { Family } from './family'
import { caster, lineUp } from './kit'

const buffs: BuffDef[] = [
	{ id: 'abilitiesTrackingMark', name: 'Tracking Wave', description: 'Marked: the wave’s recast rushes here', harmful: true, duration: 3 },
	// four stacks charge Point Blank
	{ id: 'abilitiesFocus', name: 'Focus', description: 'At four, Point Blank is charged', maxStacks: 4 },
	{ id: 'abilitiesDrawing', name: 'Drawing', description: 'Slowed while the bow is drawn', percent: { moveSpeed: -0.2 } }
]

const abilities: AbilityDef[] = [
	{
		// three dashes: the cast and two recasts within 10 seconds; the cooldown after the last
		id: 'abilitiesSpiritRush',
		name: 'Threefold Dash',
		description: 'A dash, and two more within {window}: press it three times',
		hotkey: 'Q',
		target: 'point',
		range: 6,
		cooldown: 6,
		recast: { window: 10, count: 2 },
		effects: [{ type: 'dash', distance: 3, speed: 30 }]
	},
	{
		// a recast that does something else: rushes to whoever the first cast marked
		id: 'abilitiesSonicWave',
		name: 'Tracking Wave',
		description: 'A wave that marks the first enemy it hits; cast again within 3 seconds to rush to it',
		hotkey: 'W',
		target: 'direction',
		range: 12,
		cooldown: 5,
		recast: {
			window: 3,
			mark: 'abilitiesTrackingMark',
			target: 'none',
			effects: [{ type: 'dash', to: 'target', speed: 30, effects: [{ type: 'damage', amount: 100 }] }]
		},
		effects: [
			{
				type: 'missile',
				speed: 30,
				distance: 12,
				pierce: false,
				effects: [
					{ type: 'damage', amount: 50 },
					{ type: 'buff', buff: 'abilitiesTrackingMark' }
				]
			}
		]
	},
	{
		// three uses held, one back every 6 seconds; the button shows how many are left
		id: 'abilitiesRoll',
		name: 'Roll',
		description: 'A short roll: three held, one back every 6 seconds',
		hotkey: 'E',
		target: 'point',
		range: 3,
		cooldown: 0.4,
		charges: { count: 3, refill: 6 },
		effects: [{ type: 'dash', distance: 2.5, speed: 25 }]
	},
	{
		// charged by stacks of Focus, one a spell (its passive part); charged, it hits much harder and spends them
		id: 'abilitiesPointBlank',
		name: 'Point Blank',
		description: 'A cone of shot: 300 when charged by four casts of anything, 100 otherwise',
		hotkey: 'R',
		target: 'direction',
		range: 6,
		cooldown: 0.5,
		charge: 'abilitiesFocus',
		effects: [
			{
				type: 'charged',
				effects: [{ type: 'damage', amount: 300, shape: 'cone', length: 7, angle: 1 }],
				otherwise: [{ type: 'damage', amount: 100, shape: 'cone', length: 7, angle: 1 }]
			}
		],
		passive: [{ type: 'onCast', effects: [{ type: 'buff', buff: 'abilitiesFocus', stack: true, on: 'caster' }] }]
	},
	{
		// makes abilities ready again, charges and all
		id: 'abilitiesReady',
		name: 'Ready again',
		description: 'Threefold Dash, Tracking Wave and Roll ready at once',
		hotkey: 'T',
		target: 'none',
		effects: [
			{ type: 'refresh', ability: 'abilitiesSpiritRush', on: 'caster' },
			{ type: 'refresh', ability: 'abilitiesSonicWave', on: 'caster' },
			{ type: 'refresh', ability: 'abilitiesRoll', on: 'caster' }
		]
	},
	{
		// held: the cast starts the draw, letting go fires it, farther and harder the longer it was held
		id: 'abilitiesPiercingArrow',
		name: 'Longdraw Arrow',
		description: 'Hold to draw (then Release): farther and half again as hard at full, fired by itself after 4 seconds',
		hotkey: 'D',
		target: 'direction',
		cooldown: 1,
		hold: { max: 1.5, upTo: 4, range: { from: 5, to: 13 }, scale: 1.5, buff: 'abilitiesDrawing' },
		effects: [{ type: 'missile', speed: 40, distance: 20, toPoint: true, radius: 0.7, effects: [{ type: 'damage', amount: 100 }] }]
	},
	{
		// a channel that follows the player's aim (holds pack)
		id: 'abilitiesDisintegrate',
		name: 'Disintegrate',
		description: 'A beam kept up for 3 seconds, following the aim',
		hotkey: 'F',
		target: 'direction',
		range: 10,
		cooldown: 1,
		effects: [],
		channel: { duration: 3, every: 0.25, aimed: true, effects: [{ type: 'damage', amount: 20, shape: 'line', length: 10, width: 0.5 }] }
	},
	{
		// a channel kept up on the march (holds pack)
		id: 'abilitiesWarSong',
		name: 'War Song',
		description: 'Heals allies round the caster every second for 6 seconds, while it walks',
		hotkey: 'G',
		target: 'none',
		cooldown: 1,
		effects: [],
		channel: { duration: 6, every: 1, walks: true, effects: [{ type: 'heal', amount: 40, radius: 5 }] }
	},
	{
		// a channel on a unit, broken as it gets 9 cells away
		id: 'abilitiesLifeDrain',
		name: 'Life Drain',
		description: 'Drains an enemy for 4 seconds, while it stays within 9',
		hotkey: 'Z',
		target: 'unit',
		targets: { enemies: true },
		range: 7,
		cooldown: 1,
		effects: [],
		channel: {
			duration: 4,
			every: 0.5,
			leash: 9,
			effects: [
				{ type: 'damage', amount: 30 },
				{ type: 'heal', amount: 30, on: 'caster' }
			]
		}
	}
]

export const recasts: Family = {
	abilities,
	buffs,
	units: [
		caster(
			'abilitiesRanger',
			'Ranger',
			abilities.map((each) => each.id)
		)
	],
	example: {
		id: 'abilities-recasts',
		category: 'abilities',
		title: 'Recasts, charges, holds, channels',
		summary:
			'Press Threefold Dash three times, Tracking Wave twice (the second rushes to who it marked), Roll till its charges run out; four casts charge Point Blank. Longdraw Arrow draws while held: Release fires it. Three channels: aimed, walking, leashed.',
		tags: ['recast', 'charges', 'cooldown', 'refresh', 'hold', 'charge up', 'channel', 'stacks', 'charged'],
		source: ['examples/abilities/recasts.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Recasts', players: 2 }),
		start: (world) => lineUp(world, 'abilitiesRanger', 'abilitiesTarget', 3, 'abilitiesWounded')
	}
}

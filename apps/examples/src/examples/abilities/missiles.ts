/**
 * Missiles: the `missile` effect in every shape it takes. A bolt that chases, a wave through a line, one that stops at
 * the first, a rocket to a spot, a grenade over everything, lightning that bounces, a fan, an orb that comes back,
 * wisps that seek, a bolt that splits and a hook that drags its catch in
 */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import type { Family } from './family'
import { caster, put, sparring } from './kit'
import { ENEMY, PLAYER } from '../common/units'

const buffs: BuffDef[] = [
	{ id: 'abilitiesBoltStun', name: 'Stunned', harmful: true, duration: 1.5, stun: true },
	{ id: 'abilitiesBound', name: 'Bound', harmful: true, duration: 2, root: true },
	{ id: 'abilitiesHooked', name: 'Hooked', harmful: true, duration: 0.6, stun: true }
]

const abilities: AbilityDef[] = [
	{
		// follows the unit it was cast on, wherever it goes: a hurled hammer
		id: 'abilitiesStormBolt',
		name: 'Hurled Hammer',
		description: 'A hammer that chases an enemy: {damage} and a stun',
		hotkey: 'Q',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		cooldown: 1,
		effects: [
			{
				type: 'missile',
				homing: true,
				speed: 14,
				effects: [
					{ type: 'damage', amount: 100 },
					{ type: 'buff', buff: 'abilitiesBoltStun' }
				]
			}
		]
	},
	{
		// toward a spot, through everything on its way (`pierce` is true unless said)
		id: 'abilitiesShockwave',
		name: 'Shockwave',
		description: 'A wave along a line, through every enemy on it',
		hotkey: 'W',
		target: 'direction',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'missile', speed: 16, distance: 12, radius: 1, effects: [{ type: 'damage', amount: 80 }] }]
	},
	{
		// stops at the first enemy it meets: a skillshot
		id: 'abilitiesLightBinding',
		name: 'Light Binding',
		description: 'A bolt that stops at the first enemy it meets and roots it',
		hotkey: 'E',
		target: 'direction',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'missile', speed: 14, distance: 12, radius: 0.6, pierce: false, effects: [{ type: 'buff', buff: 'abilitiesBound' }] }]
	},
	{
		// to the spot clicked, blowing up there
		id: 'abilitiesRocket',
		name: 'Rocket',
		description: 'Flies to the spot and blows up there',
		hotkey: 'R',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'missile', speed: 20, distance: 12, toPoint: true, onEnd: [{ type: 'damage', amount: 120, radius: 2.5 }] }]
	},
	{
		// thrown in an arc, over whatever is between: hits around where it lands
		id: 'abilitiesGrenade',
		name: 'Grenade',
		description: 'Thrown high over everything, it hits around where it lands',
		hotkey: 'T',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'missile', toPoint: true, distance: 12, radius: 2, arc: { height: 4, time: 1 }, effects: [{ type: 'damage', amount: 110 }] }]
	},
	{
		// springs on to the nearest it has not hit, a third weaker each time
		id: 'abilitiesChainLightning',
		name: 'Chain Lightning',
		description: 'Lightning that springs from enemy to enemy, weaker each time',
		hotkey: 'D',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		cooldown: 1,
		effects: [{ type: 'missile', homing: true, speed: 30, bounce: { count: 4, range: 6, falloff: 0.25 }, effects: [{ type: 'damage', amount: 120 }] }]
	},
	{
		// several in a fan: none hits what another already hit
		id: 'abilitiesVolley',
		name: 'Volley',
		description: 'Seven arrows in a fan, each stopping at the first it meets',
		hotkey: 'F',
		target: 'direction',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'missile', count: 7, spread: Math.PI / 2.5, speed: 18, distance: 10, pierce: false, effects: [{ type: 'damage', amount: 45 }] }]
	},
	{
		// out and back, hitting on the way back too
		id: 'abilitiesOrb',
		name: 'Glimmer Orb',
		description: 'An orb out and back again, hurting on both ways',
		hotkey: 'G',
		target: 'direction',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'missile', speed: 15, distance: 10, radius: 0.9, returns: true, hitsOnReturn: true, effects: [{ type: 'damage', amount: 50 }] }]
	},
	{
		// each finds its own: they fly round and after the nearest enemy within 7
		id: 'abilitiesFoxFire',
		name: 'Seeking Wisps',
		description: 'Three wisps that find the nearest enemies by themselves',
		hotkey: 'Z',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'missile', count: 3, spread: 2 * Math.PI, speed: 14, distance: 9, seek: 7, effects: [{ type: 'damage', amount: 50 }] }]
	},
	{
		// where it ends it splits in two, each going on aside
		id: 'abilitiesFission',
		name: 'Plasma Fission',
		description: 'A bolt that splits in two where it stops, each half flying on aside',
		hotkey: 'X',
		target: 'direction',
		range: 8,
		cooldown: 1,
		effects: [
			{
				type: 'missile',
				speed: 14,
				distance: 7,
				pierce: false,
				effects: [{ type: 'damage', amount: 60 }],
				split: [
					{ type: 'missile', count: 2, spread: Math.PI / 1.2, speed: 14, distance: 7, look: 'halves', effects: [{ type: 'damage', amount: 60 }] }
				]
			}
		]
	},
	{
		// a chain written flat: the missile, then a pull on what it hits, then damage as it arrives
		id: 'abilitiesHook',
		name: 'Chainfist',
		description: 'A hook to the first enemy it meets, dragged back and hurt as it arrives',
		hotkey: 'C',
		target: 'direction',
		range: 12,
		cooldown: 1,
		effects: [
			{ type: 'missile', speed: 28, distance: 12, radius: 0.7, pierce: false, returns: true },
			{ type: 'pull', seconds: 0.6, when: 'hit' },
			{ type: 'damage', amount: 90, when: 'arrived' },
			{ type: 'buff', buff: 'abilitiesHooked', when: 'hit' }
		]
	}
]

export const missiles: Family = {
	abilities,
	buffs,
	units: [
		caster(
			'abilitiesArcher',
			'Missile mage',
			abilities.map((each) => each.id)
		),
		sparring('abilitiesStrafer', 'Sparring footman')
	],
	example: {
		id: 'abilities-missiles',
		category: 'abilities',
		title: 'Missiles',
		summary:
			'Every kind of missile: homing, through a line, stopped by the first, to a spot, thrown, bouncing, in a fan, out and back, seeking, splitting and a hook. Press a button to fire it at the footmen across the field.',
		tags: ['missile', 'projectile', 'skillshot', 'homing', 'bounce', 'chain', 'hook', 'arc', 'boomerang', 'split', 'seek'],
		source: ['examples/abilities/missiles.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Missiles', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesArcher', PLAYER, { x: 24, z: 15 }, 'caster')
			// a loose crowd across the field: one in front, others behind and aside, for lines, fans and bounces to find
			const spots = [
				[24, 23],
				[22, 25.5],
				[26.5, 25],
				[24, 27.5],
				[20, 28],
				[28.5, 28.5]
			]
			spots.forEach(([x, z], i) => put(world, 'abilitiesStrafer', ENEMY, { x, z }, `enemy${i + 1}`, Math.PI))
		}
	}
}

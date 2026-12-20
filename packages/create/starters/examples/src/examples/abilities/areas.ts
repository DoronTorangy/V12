/**
 * Areas and shapes: where an effect lands and what it covers. A cone, a ring, a cross and a crescent; ground that burns
 * a while, a wall of fire, an edge that stuns who crosses it; a blast that falls a moment later; a channel; a ray aimed
 * along two points; a zone the caster carries
 */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import type { Family } from './family'
import { caster, lineUp } from './kit'

const buffs: BuffDef[] = [{ id: 'abilitiesHorizonStun', name: 'Stunned', harmful: true, duration: 1.2, stun: true }]

const abilities: AbilityDef[] = [
	{
		// a quarter-circle from the caster toward the spot: drawn on the ground while aiming, flashed as it goes off
		id: 'abilitiesBreath',
		name: 'Breath of Fire',
		description: 'A cone of fire, 7 cells long',
		hotkey: 'Q',
		target: 'point',
		range: 7,
		cooldown: 1,
		castTime: 0.3,
		effects: [{ type: 'damage', amount: 90, shape: 'cone', length: 7, angle: Math.PI / 2 }]
	},
	{
		// the outer ring hurts, the middle does not
		id: 'abilitiesDecimate',
		name: 'Decimate',
		description: 'A ring around the caster: the outer 1.5 cells of a 5-cell circle',
		hotkey: 'W',
		target: 'none',
		cooldown: 1,
		castTime: 0.4,
		effects: [{ type: 'damage', amount: 100, shape: 'ring', radius: 5, width: 1.5 }]
	},
	{
		// an X at the spot, 45° off the aim
		id: 'abilitiesCross',
		name: 'Drowning Cross',
		description: 'An X of blades at the spot',
		hotkey: 'E',
		target: 'point',
		range: 9,
		cooldown: 1,
		castTime: 0.4,
		effects: [{ type: 'damage', amount: 110, shape: 'cross', length: 7, width: 0.7 }]
	},
	{
		// a crescent round the caster, centred on the aim
		id: 'abilitiesCrescent',
		name: 'Crescent Sweep',
		description: 'A crescent swept round in front of the caster',
		hotkey: 'R',
		target: 'direction',
		range: 6,
		cooldown: 1,
		castTime: 0.25,
		effects: [{ type: 'damage', amount: 80, shape: 'arc', radius: 7, angle: Math.PI / 1.5, width: 2 }]
	},
	{
		// a zone: its effects run on those inside four times a second, for its duration
		id: 'abilitiesFlameStrike',
		name: 'Flame Strike',
		description: 'Burns the ground for 5 seconds',
		hotkey: 'T',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'zone', radius: 2.5, duration: 5, effects: [{ type: 'damage', amount: 8 }] }]
	},
	{
		// a shaped zone keeps the way it was cast
		id: 'abilitiesFireWall',
		name: 'Wall of Fire',
		description: 'A wall of fire across the way, for 6 seconds',
		hotkey: 'D',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'zone', duration: 6, shape: 'rect', length: 7, width: 0.5, effects: [{ type: 'damage', amount: 10 }] }]
	},
	{
		// whoever crosses its edge, in or out, is stunned
		id: 'abilitiesEventHorizon',
		name: 'Event Horizon',
		description: 'A ring that stuns whoever crosses its edge, for 4 seconds',
		hotkey: 'F',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'zone', duration: 4, radius: 3, edge: [{ type: 'buff', buff: 'abilitiesHorizonStun' }] }]
	},
	{
		// lands a moment later where it was aimed: the screen marks the spot until then
		id: 'abilitiesMeteor',
		name: 'Meteor',
		description: 'A star falls on the spot 1.2 seconds later',
		hotkey: 'G',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'after', delay: 1.2, effects: [{ type: 'damage', amount: 220, radius: 3 }] }]
	},
	{
		// a channel: the caster stands and keeps it up, its effects every second; another order breaks it
		id: 'abilitiesHailstorm',
		name: 'Hailstorm',
		description: 'Ice falls on the spot every second for 5 seconds, while the caster keeps it up',
		hotkey: 'Z',
		target: 'point',
		range: 10,
		cooldown: 1,
		aim: { shape: 'circle', radius: 2.5 },
		effects: [],
		channel: { duration: 5, every: 1, effects: [{ type: 'damage', amount: 40, radius: 2.5 }] }
	},
	{
		// two points: where it starts, then which way
		id: 'abilitiesDeathRay',
		name: 'Death Ray',
		description: 'Aimed by two points, where it starts and which way: a ray across the line of enemies',
		hotkey: 'X',
		target: 'vector',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'missile', speed: 20, distance: 8, radius: 0.8, effects: [{ type: 'damage', amount: 90 }] }]
	},
	{
		// carried: it moves and turns with the caster
		id: 'abilitiesFlamespitter',
		name: 'Flamespitter',
		description: 'A cone of fire in front of the caster for 3 seconds, wherever it walks',
		hotkey: 'C',
		target: 'none',
		cooldown: 1,
		effects: [
			{ type: 'zone', duration: 3, follow: 'caster', effects: [{ type: 'damage', amount: 6, shape: 'cone', length: 5, angle: Math.PI / 2.5 }] }
		]
	}
]

export const areas: Family = {
	abilities,
	buffs,
	units: [
		caster(
			'abilitiesShaper',
			'Area mage',
			abilities.map((each) => each.id)
		)
	],
	example: {
		id: 'abilities-areas',
		category: 'abilities',
		title: 'Areas and shapes',
		summary:
			'Cones, rings, crosses and crescents, burning ground, a wall of fire, a stunning edge, a falling star, a channel, a ray aimed by two points and a zone the caster carries. Each shows its shape on the ground as it goes off.',
		tags: ['area', 'cone', 'line', 'ring', 'cross', 'arc', 'zone', 'channel', 'vector', 'delayed', 'telegraph'],
		source: ['examples/abilities/areas.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Areas', players: 2 }),
		// the sparring footmen are the damage example's (`./damage.ts`)
		start: (world) => lineUp(world, 'abilitiesShaper', 'abilitiesTarget', 5)
	}
}

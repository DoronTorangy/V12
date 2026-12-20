/**
 * Vision and stealth, played in the fog of war: see a far spot, find what hides, go unseen; and with the vision pack
 * (`visionPack`), mark an enemy so it is seen wherever it runs, be seen only up close, and see the hidden with true
 * sight. A sentry far to the north is in the fog, an assassin near is invisible, a ranger camouflaged
 */
import { type AbilityDef, applyBuff, type BuffDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER } from '../common/units'
import type { Family } from './family'
import { caster, put, sparring } from './kit'

const buffs: BuffDef[] = [
	// unseen by enemies unless found, until it attacks or casts
	{
		id: 'abilitiesWindWalk',
		name: 'Wind Walk',
		description: 'Unseen, 30% faster, until it attacks or casts',
		duration: 10,
		invisible: true,
		breaksOn: ['attack', 'cast'],
		percent: { moveSpeed: 0.3 }
	},
	// seen by the team of who put it on, wherever it stands: through fog and invisibility
	{ id: 'abilitiesHunted', name: 'Hunted', description: 'Seen wherever it runs', harmful: true, duration: 12, revealed: true },
	// seen only by an enemy within 4 cells
	{ id: 'abilitiesCamouflage', name: 'Camouflage', description: 'Seen only from within 4 cells', camouflage: 4 },
	{ id: 'abilitiesGhostwater', name: 'Ghostwater', description: 'Seen only from within 3 cells', duration: 8, camouflage: 3 },
	// finds the invisible and camouflaged within 10, for as long as they stay near
	{ id: 'abilitiesOracle', name: 'Oracle Lens', description: 'Finds what hides within 10', duration: 10, trueSight: 10 }
]

const abilities: AbilityDef[] = [
	{
		id: 'abilitiesFarSight',
		name: 'Far Sight',
		description: 'Lights an 8-cell circle in the north for 8 seconds: the sentry there',
		hotkey: 'Q',
		target: 'point',
		range: 99,
		cooldown: 1,
		effects: [{ type: 'reveal', radius: 8, duration: 8 }]
	},
	{
		// finds the invisible around it for a while: the assassin
		id: 'abilitiesDust',
		name: 'Dust of Appearance',
		description: 'Finds invisible enemies within 9 of the caster for 8 seconds',
		hotkey: 'W',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'detect', radius: 9, duration: 8 }]
	},
	{
		id: 'abilitiesCastWindWalk',
		name: 'Wind Walk',
		description: 'The caster is unseen by enemies for 10 seconds, until it attacks or casts',
		hotkey: 'E',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'abilitiesWindWalk', on: 'caster' }]
	},
	{
		// every enemy within 30 seen for 6 seconds, wherever it goes
		id: 'abilitiesThrill',
		name: 'Thrill of the Hunt',
		description: 'Every enemy within 30 is seen for 6 seconds, wherever it goes, hidden or not',
		hotkey: 'R',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'revealUnit', radius: 30, duration: 6 }]
	},
	{
		id: 'abilitiesMark',
		name: 'Hunter’s Mark',
		description: 'Marks the sentry (once seen): seen wherever it runs for 12 seconds',
		hotkey: 'T',
		target: 'unit',
		targets: { enemies: true },
		range: 99,
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'abilitiesHunted' }]
	},
	{
		id: 'abilitiesGhostwaterDive',
		name: 'Ghostwater Dive',
		description: 'The caster is seen only from within 3 cells, for 8 seconds',
		hotkey: 'D',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'abilitiesGhostwater', on: 'caster' }]
	},
	{
		id: 'abilitiesOracleLens',
		name: 'Oracle Lens',
		description: 'True sight within 10 for 10 seconds: the assassin and the ranger',
		hotkey: 'F',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'abilitiesOracle', on: 'caster' }]
	}
]

export const vision: Family = {
	abilities,
	buffs,
	units: [
		caster(
			'abilitiesSeer',
			'Seer',
			abilities.map((each) => each.id),
			{ sight: 9 }
		),
		// invisible as it is: found only by detection or true sight
		sparring('abilitiesAssassin', 'Assassin', { invisible: { after: 0 } }),
		sparring('abilitiesSentry', 'Sentry', { sight: 6 })
	],
	example: {
		id: 'abilities-vision',
		category: 'abilities',
		title: 'Vision and stealth',
		summary:
			'In the fog of war: an invisible assassin stands near you, a camouflaged ranger to the right, a sentry far north. Light the north, find the hidden, mark the sentry so it is seen as it walks, go unseen yourself.',
		tags: ['vision', 'fog', 'reveal', 'invisible', 'stealth', 'detect', 'true sight', 'camouflage', 'far sight', 'mark'],
		source: ['examples/abilities/vision.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Vision', players: 2 }),
		// the fog of war, for once
		reveal: false,
		start: (world) => {
			put(world, 'abilitiesSeer', PLAYER, { x: 24, z: 14 }, 'caster')
			put(world, 'abilitiesAssassin', ENEMY, { x: 22, z: 18.5 }, 'assassin', Math.PI)
			const ranger = put(world, 'abilitiesTarget', ENEMY, { x: 28.5, z: 18 }, 'ranger', Math.PI)
			applyBuff(world, ranger, 'abilitiesCamouflage')
			// the sentry, in the north out of sight: set walking as the page starts (`walkAgain`)
			put(world, 'abilitiesSentry', ENEMY, { x: 22, z: 36 }, 'sentry', Math.PI)
		}
	}
}

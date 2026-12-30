/** How Brinehold's buildings look: dead shell, tarred wreck timber and wet stone, water that never stops running, a pale drowned light in what is lit */
import type { UnitLook } from '@v12-engine/client'
import type { EffectName } from '../effects'
import { drips, motes, spray, steam } from './effects'
import { builders, type Gives } from './look'

const brinehold = builders({
	dust: '#8f968e',
	chips: '#6d6050',
	rising: [0.45, 0.8, 0.68],
	lamp: [0.62, 0.95, 0.8],
	worn: true,
	glow: { day: 0.16, night: 0.6 },
	rubble: 'saltrubble'
})

/** What drowned gives this light, wherever it is */
const DROWNED = '#a9d3bd'
/** The spring in every hall's court, and the light over it */
const SPRING: Gives[] = [
	{ fx: spray(0.2, 16, 0.3), at: 'water1' },
	{ fx: motes(DROWNED, 0.7, 5), at: 'water1' }
]
const LAMP: Gives = { fx: motes(DROWNED, 0.5, 6, 1.3), at: 'lightTop' }

export const BRINEHOLD: Record<string, UnitLook> = {
	tidehold: brinehold('tidehold', { height: 5.2, cells: 4, lamps: ['light1', 'light2'], gives: SPRING, burns: ['fire1', 'fire2'], works: true }),
	brinekeep: brinehold('brinekeep', {
		height: 5.9,
		cells: 4,
		lamps: ['light1', 'light2', 'lightTop'],
		gives: [...SPRING, LAMP],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	drownedthrone: brinehold('drownedthrone', {
		height: 8.4,
		cells: 4,
		lamps: ['light1', 'light2', 'lightTop'],
		gives: [...SPRING, LAMP],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	saltinghouse: brinehold('saltinghouse', { height: 3, cells: 2, lamps: ['light1'], gives: [{ fx: motes(DROWNED, 0.6, 3), at: 'light1' }] }),
	pressyard: brinehold('pressyard', { height: 3.6, cells: 3, lamps: ['light1', 'light2'], burns: ['fire1', 'fire2'], works: true }),
	kingsgrave: brinehold('kingsgrave', {
		height: 3.1,
		cells: 3,
		lamps: ['light1'],
		gives: [
			{ fx: motes(DROWNED, 0.8, 7, 1.2), at: 'light1' },
			{ fx: drips(), at: ['water1', 'water2'] }
		],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	rustworks: brinehold('rustworks', {
		height: 3.7,
		cells: 3,
		lamps: ['light1', { at: 'light2', color: [0.55, 0.95, 0.75], intensity: 1.4, range: 6 }],
		gives: [
			{ fx: steam('#8b938d', 0.9, 5), at: 'steam1' },
			{ fx: steam('#a3b3a8', 0.7, 4), at: 'steam2' },
			{ fx: spray(0.15, 16, 0.2), at: 'water1' },
			{ fx: motes('#c26a3a', 0.15, 16, 0.8), at: 'sparks', while: 'working' }
		],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	drowningwell: brinehold('drowningwell', {
		height: 4.4,
		cells: 3,
		lamps: ['light1', { at: 'light2', color: [0.62, 0.95, 0.8], intensity: 1.2, range: 7 }],
		gives: [{ fx: motes(DROWNED, 1, 7, 1.2), at: 'motes1' }],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	wreckpen: brinehold('wreckpen', {
		height: 5.6,
		cells: 3,
		lamps: ['light1', 'light2'],
		gives: [{ fx: spray(0.12, 10, 0.4), at: 'water1' }],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	breakerdock: brinehold('breakerdock', {
		height: 4.3,
		cells: 4,
		lamps: ['light1', 'light2'],
		gives: [{ fx: spray(0.1, 10, 0.6), at: 'water1' }],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	gibbetlight: brinehold('gibbetlight', {
		height: 5.7,
		cells: 2,
		lamps: ['light1'],
		gives: [{ fx: drips(DROWNED, 0.3, 4), at: 'spout1' }],
		attack: {
			clip: 'Attack',
			from: 'launch',
			shot: { size: 0.5, arc: 0.12, from: 'launch', fx: 'orb-water' satisfies EffectName, impact: 'blast-water' satisfies EffectName },
			launch: 'muzzle-conch' satisfies EffectName
		},
		aims: { joint: 'horn', pitch: 0.5 }
	}),
	bloodpool: brinehold('bloodpool', {
		height: 2.7,
		cells: 2,
		lamps: ['light1'],
		gives: [
			{ fx: spray(0.12, 14, 0.4), at: 'water1' },
			{ fx: motes(DROWNED, 0.6, 5), at: 'water1' }
		]
	})
}

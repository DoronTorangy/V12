/** How the moves example looks, and its card: a button for each move (`./moves.ts`) */
import { character, hold, person } from '../common/looks'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'
import { moves } from './moves'

/** Where each is aimed, where the nearest enemy is not it */
const aims: Record<string, { at?: string; point?: { x: number; z: number } }> = {
	abilitiesLeap: { point: { x: 21, z: 22 } },
	abilitiesBlink: { point: { x: 28, z: 20 } },
	abilitiesSweep: { at: 'enemy2' },
	abilitiesCondemn: { at: 'enemy4' },
	abilitiesVacuum: { point: { x: 24, z: 25 } },
	abilitiesSwap: { at: 'enemy4' },
	abilitiesAttach: { at: 'ally' }
}

export const movesLooks: FamilyLooks = {
	units: {
		abilitiesMover: { height: 1.8, model: character('rogue', 0.72, { hold: [hold('dagger'), hold('dagger', 'l')] }), shapes: person(1.8) },
		// the dungeon kit's pillar; its parts show while it loads
		abilitiesPillar: {
			height: 3.6,
			model: { src: 'dungeon-kit/pillar.glb', scale: 0.9 },
			shapes: [
				{ shape: 'cylinder', size: [1.6, 3, 1.6], offset: [0, 1.5, 0], color: [0.55, 0.52, 0.48] },
				{ shape: 'box', size: [2, 0.4, 2], offset: [0, 3.1, 0], color: [0.45, 0.42, 0.4] }
			]
		}
	},
	abilities: {
		abilitiesLeap: look([1, 0.7, 0.3], 'slam'),
		abilitiesBlink: look([0.6, 0.4, 1], 'burst'),
		abilitiesRecall: look([0.5, 0.8, 1], 'tornado'),
		abilitiesCharge: look([1, 0.6, 0.2], 'slam'),
		abilitiesSweep: look([0.8, 0.9, 1], 'burst'),
		abilitiesCondemn: look([0.85, 0.75, 1], 'burst'),
		abilitiesDragonsRage: look([1, 0.5, 0.1], 'smash'),
		abilitiesShove: look([0.9, 0.85, 0.6], 'slam'),
		abilitiesFlay: look([0.4, 1, 0.6], 'slam'),
		abilitiesVacuum: look([0.6, 0.4, 1], 'tornado'),
		abilitiesSwap: look([0.7, 0.3, 1], 'tether'),
		abilitiesAttach: look([0.5, 1, 0.8], 'tether'),
		abilitiesWallStun: look([1, 1, 0.6], undefined, { aura: 'glow', options: { shape: 'ring', at: 'head' } })
	},
	examples: {
		'abilities-moves': {
			ready: (client) => readyOn(client, 'abilitiesMover', { minX: 16, minZ: 13, maxX: 32, maxZ: 32 }),
			controls: [...moves.abilities.map((ability) => castButton(ability, aims[ability.id])), resetButton('abilities-moves')]
		}
	}
}

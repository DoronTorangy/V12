/** How the summons example looks, and its card: a button for each summon and thing put down (`./summons.ts`) */
import { button } from '../../shell/look'
import { character, hold, ONE_HANDED, person, sharedLooks } from '../common/looks'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn } from './lookKit'
import { reset } from './kit'
import { layFallen, summons, useLantern } from './summons'

type Color = [number, number, number]

/** Where each is aimed, where the nearest enemy is not it */
const aims: Record<string, { point?: { x: number; z: number } }> = {
	abilitiesSummonElemental: { point: { x: 26, z: 18.5 } },
	abilitiesPlaceWard: { point: { x: 27.5, z: 21.5 } },
	abilitiesRaiseDead: { point: { x: 16, z: 22.5 } },
	abilitiesCrystallize: { point: { x: 24, z: 22 } },
	abilitiesCastWindWall: { point: { x: 24, z: 20 } },
	abilitiesPlaceLantern: { point: { x: 22.5, z: 19.5 } },
	abilitiesPlaceKegs: { point: { x: 24, z: 23 } },
	abilitiesFuse: { point: { x: 22.5, z: 22 } },
	abilitiesPlaceShadow: { point: { x: 29, z: 19 } }
}

/** A thing on the ground, as parts: a post with something on it. What shows while its model loads */
const thing = (color: Color, height: number, top: 'sphere' | 'box' = 'sphere') => ({
	height,
	shapes: [
		{
			shape: 'cylinder' as const,
			size: [0.12, height, 0.12] as [number, number, number],
			offset: [0, height / 2, 0] as [number, number, number],
			color: [0.35, 0.25, 0.15] as Color
		},
		{ shape: top, size: [0.35, 0.35, 0.35] as [number, number, number], offset: [0, height, 0] as [number, number, number], color }
	]
})

export const summonsLooks: FamilyLooks = {
	units: {
		abilitiesSummoner: sharedLooks.mage,
		// the shared art's mannequin in the water's blue, a skeleton minion small and in the void's violet: both with the clips
		abilitiesElemental: {
			height: 1.7,
			model: character('mannequin_medium', 0.8, { tint: [0.35, 0.65, 1] }),
			shapes: [{ shape: 'sphere', size: [1, 1.6, 1], offset: [0, 0.8, 0], color: [0.3, 0.6, 1] }]
		},
		abilitiesGloomling: {
			height: 0.8,
			model: character('skeleton_minion', 0.38, { tint: [0.6, 0.3, 0.85] }),
			shapes: [{ shape: 'sphere', size: [0.6, 0.6, 0.6], offset: [0, 0.35, 0], color: [0.5, 0.15, 0.7] }]
		},
		abilitiesSkeleton: {
			height: 1.7,
			model: character('skeleton_minion', 0.7, { hold: [hold('sword_1handed')] }),
			attacks: [ONE_HANDED],
			shapes: person(1.7)
		},
		// a standing torch: what sees round it
		abilitiesWard: { ...thing([1, 0.85, 0.3], 1), model: { src: 'dungeon-kit/torch.glb', scale: 0.8, raise: 0.55 } },
		abilitiesShroom: {
			height: 0.5,
			model: { src: 'wilds/mushrooms_1.glb', scale: 1.2, fileColours: true },
			shapes: [{ shape: 'sphere', size: [0.5, 0.3, 0.5], offset: [0, 0.25, 0], color: [0.7, 0.2, 0.6] }]
		},
		// ice and wind have no model in the shared art: a block of ice and a pale sheet, as parts
		abilitiesIceWall: { height: 1.8, shapes: [{ shape: 'box', size: [1, 1.8, 0.6], offset: [0, 0.9, 0], color: [0.7, 0.9, 1] }] },
		abilitiesGaleScreen: { height: 2.2, shapes: [{ shape: 'box', size: [1.1, 2.2, 0.2], offset: [0, 1.1, 0], color: [0.85, 0.95, 1] }] },
		abilitiesLantern: { ...thing([0.4, 1, 0.6], 1.2, 'box'), model: { src: 'props/candle_stick_stand.glb', scale: 1 } },
		abilitiesKeg: {
			height: 0.8,
			model: { src: 'props/barrel.glb', scale: 0.9 },
			shapes: [{ shape: 'cylinder', size: [0.7, 0.8, 0.7], offset: [0, 0.4, 0], color: [0.5, 0.3, 0.15] }]
		},
		abilitiesShadow: {
			height: 1.8,
			model: character('rogue_hooded', 0.72, { hold: [hold('dagger'), hold('dagger', 'l')] }),
			shapes: person(1.8, [0.1, 0.05, 0.15])
		},
		// a ball that floats and is sent about: the shared art has no orb to fit, so it is a sphere
		abilitiesBall: { height: 0.8, shapes: [{ shape: 'sphere', size: [0.5, 0.5, 0.5], offset: [0, 0.8, 0], color: [0.75, 0.7, 0.5] }] }
	},
	abilities: {
		abilitiesSummonElemental: look([0.3, 0.6, 1], 'burst'),
		abilitiesVoidSwarm: look([0.5, 0.15, 0.7], 'burst'),
		abilitiesRaiseDead: look([0.5, 1, 0.5], 'sonar'),
		abilitiesResurrection: look([1, 0.95, 0.6], 'sonar'),
		abilitiesMirrorImage: look([0.6, 0.6, 1], 'burst'),
		abilitiesShroomBurst: look([0.7, 0.2, 0.6], 'burst'),
		abilitiesProbe: look([1, 0.6, 0.3], 'missile', { options: { shape: 'ball' } }),
		abilitiesLanternLight: look([0.4, 1, 0.6], 'burst'),
		abilitiesKegBlast: look([1, 0.55, 0.15], 'smash'),
		abilitiesShuriken: look([0.85, 0.85, 0.9], 'missile', { options: { shape: 'arrow' } }),
		abilitiesCommandAttack: look([0.75, 0.7, 0.5], 'missile', { options: { shape: 'ball' } })
	},
	examples: {
		'abilities-summons': {
			ready: (client) => {
				readyOn(client, 'abilitiesSummoner', { minX: 14, minZ: 14, maxX: 34, maxZ: 28 })
				client.session.send(layFallen.make({}))
			},
			controls: [
				...summons.abilities.map((ability) => castButton(ability, aims[ability.id])),
				button('Use the lantern', (client) => client.session.send(useLantern.make({})), 'Your wounded footman walks to the lantern and uses it'),
				button(
					'Start again',
					(client) => {
						client.session.send(reset.make({ example: 'abilities-summons' }))
						client.session.send(layFallen.make({}))
					},
					'Takes everything away and lays the example out again, the fallen on both sides too'
				)
			]
		}
	}
}

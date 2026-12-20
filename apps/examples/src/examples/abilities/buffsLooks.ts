/** How the buffs example looks, and its card: a button for each buff (`./buffs.ts`) */
import { sharedLooks } from '../common/looks'
import { buffsFamily } from './buffs'
import type { FamilyLooks } from './looks'
import { castButton, look, readyOn, resetButton } from './lookKit'

/** A buff's look on its carrier: sparks of `shape` in its colour (`glow`) */
const glow = (color: [number, number, number], shape: string, more: Record<string, unknown> = {}) =>
	look(color, undefined, { aura: 'glow', options: { shape, ...more } })

export const buffsLooks: FamilyLooks = {
	units: {
		abilitiesPaladin: { ...sharedLooks.knight, model: { ...sharedLooks.knight.model!, scale: 0.8 } },
		abilitiesSoldier: sharedLooks.footman,
		abilitiesDemon: { ...sharedLooks.knight, model: { ...sharedLooks.knight.model!, scale: 1.25 } }
	},
	abilities: {
		abilitiesCastInnerFire: look([1, 0.55, 0.2], 'burst'),
		abilitiesCastBarrier: look([0.5, 0.8, 1], 'burst'),
		abilitiesImmolation: look([1, 0.45, 0.1], 'burst'),
		abilitiesCastDoom: look([0.6, 0.05, 0.1], 'burst'),
		abilitiesDefuse: look([1, 1, 1], 'sonar'),
		abilitiesInnerFire: glow([1, 0.55, 0.2], 'rise'),
		abilitiesBarrier: glow([0.5, 0.8, 1], 'shell'),
		abilitiesBulwark: glow([1, 0.85, 0.4], 'ring'),
		// a pip a stack over the carrier
		abilitiesRend: look([0.9, 0.1, 0.1], undefined, { counter: { max: 5 }, aura: 'glow', options: { shape: 'fall', solid: true } }),
		abilitiesRendStun: glow([1, 0.3, 0.3], 'ring', { at: 'head' }),
		abilitiesImmolating: glow([1, 0.45, 0.1], 'column', { streaks: true }),
		abilitiesTimeBomb: glow([1, 0.2, 0.1], 'ring', { at: 'head' }),
		abilitiesDivineShield: glow([1, 0.95, 0.6], 'shell'),
		abilitiesStasis: glow([0.95, 0.85, 0.3], 'shell'),
		abilitiesUndying: glow([0.9, 0.2, 0.15], 'rise'),
		abilitiesGhost: glow([0.7, 0.8, 1], 'dust'),
		abilitiesCleaving: glow([0.9, 0.9, 0.9], 'about', { streaks: true }),
		abilitiesMercy: glow([0.6, 1, 0.7], 'rise'),
		abilitiesEcho: glow([0.6, 1, 0.7], 'shell'),
		abilitiesDoom: glow([0.7, 0.05, 0.1], 'rise')
	},
	examples: {
		'abilities-buffs': {
			ready: (client) => readyOn(client, 'abilitiesPaladin', { minX: 18, minZ: 14, maxX: 30, maxZ: 28 }),
			controls: [...buffsFamily.abilities.map((ability) => castButton(ability)), resetButton('abilities-buffs')]
		}
	}
}

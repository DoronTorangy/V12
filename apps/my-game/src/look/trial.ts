import type { AbilityLook, UnitLook } from '@v12-engine/client'
import type { WardenUnit } from '../ids'
import { HEARTH_GOLD, IRON, type Rgb, SLATE } from './palette'
import { hero, part, withParts } from './parts'

const VOID: Rgb = [0.42, 0.2, 0.62]
const VOID_EYE: Rgb = [0.85, 0.6, 1]
const TAWNY: Rgb = [0.72, 0.55, 0.32]
const SOUL: Rgb = [0.55, 0.85, 0.75]

/*
 * How the trial hero looks (`game/units/trial.ts`): parts until a model comes, and its abilities in the client's styles
 */

/** Rivets, a boiler and a fist, on a hero's frame */
export const trialLooks: Partial<Record<WardenUnit, UnitLook>> = {
	trialSteam: withParts(
		hero(IRON, SLATE, { hat: false }),
		{ shape: 'cylinder', size: [0.5, 0.6, 0.5], offset: [0, 1.15, -0.32], color: SLATE },
		{ shape: 'sphere', size: [0.34, 0.34, 0.34], offset: [0.42, 0.9, 0.18], color: IRON }
	),
	// low and long, tawny, a tail behind and golden eyes: the golem's form
	trialLynx: {
		height: 1.1,
		shapes: [
			part('box', [0.5, 0.45, 1.3], [0, 0.65, 0], TAWNY),
			part('box', [0.36, 0.32, 0.4], [0, 0.85, 0.75], TAWNY),
			...[-0.1, 0.1].map((x) => part('sphere', [0.08, 0.08, 0.08], [x, 0.92, 0.95], HEARTH_GOLD)),
			part('cylinder', [0.08, 0.9, 0.08], [0, 0.75, -0.95], TAWNY, { tilt: -1.1 }),
			...[-0.18, 0.18].flatMap((x) => [-0.45, 0.45].map((z) => part('cylinder', [0.12, 0.45, 0.12], [x, 0.22, z], TAWNY)))
		]
	},
	// a soul wears the fallen hero's look (`looksLike`); this pale green shade of a hero is for one that has no likeness
	trialSoul: hero(SOUL, SOUL, { hat: false }),
	// a small violet thing with a bright eye
	trialGloomling: {
		height: 0.7,
		shapes: [
			{ shape: 'sphere', size: [0.5, 0.45, 0.6], offset: [0, 0.3, 0], color: VOID },
			{ shape: 'sphere', size: [0.14, 0.14, 0.14], offset: [0, 0.4, 0.26], color: VOID_EYE }
		]
	}
}

/**
 * Chainfist's fist: an iron ball with a trail of steam, flying out and back (it faces the way it went out as it comes
 * back: the client's `missile` style reads `returning`); held, the grabbed glows
 */
export const trialFx: Record<string, AbilityLook> = {
	chainfist: { color: [0.85, 0.8, 0.7], style: 'missile', options: { shape: 'ball', size: 0.7, height: 1, trail: 40, burst: 20 } },
	gloomSwarm: { color: [0.55, 0.3, 0.8], style: 'burst', options: { count: 16 } },
	grabbed: { color: [0.9, 0.75, 0.4], aura: 'glow' },
	aspectOfTheLynx: { color: [0.85, 0.7, 0.4], style: 'burst', options: { count: 24 } },
	rend: { color: [0.9, 0.3, 0.2], style: 'burst', options: { count: 10 } },
	pounce: { color: [0.72, 0.55, 0.32], style: 'slam' },
	swipe: { color: [0.95, 0.85, 0.7], style: 'missile', options: { shape: 'ball', size: 0.25, height: 0.8, trail: 12 } },
	crownfall: { color: [0.4, 0.9, 0.7], style: 'slam' },
	possess: { color: [0.55, 0.85, 0.75], style: 'burst', options: { count: 30 } }
}

/** The small plants of the ground: grass of each country, blade by blade in the wind, with flowers, ferns and what glows among it */
import { foliage, type FoliageStyleLook, presetFoliage } from '@v12-engine/client'
import { STYLE } from '../game/plants'

const { dryGrass, snowGrass } = presetFoliage

type Colours = [number, number, number][]

/** Flowers among the grass: a card with a few stems on it, its picture pale and multiplied by a colour (`art/flowers.py`) */
const flowers = (kind: 'daisy' | 'poppy' | 'spire', density: number, height: number, colors: Colours) => ({
	density,
	height,
	colors,
	sizes: [0.75, 1.25] as [number, number],
	shape: { kind: 'cross' as const, cards: 2 as const, texture: `textures/plants/${kind}.png`, alphaCutoff: 0.4 }
})
const WHITES: Colours = [
	[1, 0.99, 0.95],
	[1, 0.95, 0.78]
]
const YELLOWS: Colours = [
	[1, 0.86, 0.32],
	[1, 0.74, 0.25]
]
const REDS: Colours = [
	[0.95, 0.35, 0.24],
	[0.98, 0.5, 0.42]
]
const BLUES: Colours = [
	[0.5, 0.55, 0.98],
	[0.74, 0.55, 0.96],
	[0.94, 0.62, 0.85]
]

/** A meadow: many fine blades, light at their tips */
const lush = {
	height: 0.55,
	density: 13,
	shape: {
		kind: 'blade' as const,
		blades: 8,
		width: 0.034,
		taper: 1,
		curve: 0.42,
		droop: 0.22,
		spread: 0.12,
		segments: [3, 2, 1] as [number, number, number]
	},
	sizes: { each: [0.55, 1.35] as [number, number], noise: { amount: 0.45 } },
	rotation: { lean: 8 },
	colors: {
		foot: [0.15, 0.3, 0.1] as [number, number, number],
		tip: [0.66, 0.8, 0.34] as [number, number, number],
		stops: [{ at: 0.55, color: [0.36, 0.56, 0.18] as [number, number, number] }],
		vary: 0.14,
		hue: 0.02,
		patches: { amount: 0.35, to: [0.7, 0.72, 0.32] as [number, number, number] }
	},
	placing: { clump: { amount: 0.3, scale: 4 } },
	wind: { sway: 0.9, stiffness: 0.4, waves: 1, flutter: 0.4, sheen: 0.4 }
}

/** Grass to a unit's waist, the wind running over it in waves */
const waistHigh: FoliageStyleLook = {
	height: 1.15,
	density: 11,
	shape: { kind: 'blade', blades: 8, width: 0.034, taper: 1, curve: 0.3, droop: 0.25, segments: [4, 2, 1] },
	sizes: { each: [0.65, 1.25], noise: { amount: 0.35 } },
	rotation: { lean: 6, leanTo: 'wind' },
	placing: { clump: { amount: 0.35, scale: 6 }, edge: { cells: 2, to: 0.5 } },
	wind: { sway: 1.4, stiffness: 0.3, waves: 1.8, flutter: 0.3, lean: 1.2, sheen: 0.7 }
}

/** The first grass of the year: pale at its tips, last year's straw still in it, long enough for the wind to be seen on it */
const lastGrass: FoliageStyleLook = {
	height: 0.62,
	density: 11,
	shape: { kind: 'blade', blades: 9, width: 0.032, taper: 1, curve: 0.4, droop: 0.25, segments: [3, 2, 1] },
	sizes: { each: [0.35, 1.5], noise: { amount: 0.7 } },
	rotation: { lean: 7, leanTo: 'wind' },
	colors: {
		foot: [0.27, 0.27, 0.19],
		tip: [0.7, 0.68, 0.5],
		vary: 0.12,
		stops: [{ at: 0.6, color: [0.55, 0.55, 0.39] }],
		patches: { amount: 0.55, to: [0.8, 0.71, 0.53] }
	},
	placing: { clump: { amount: 0.8, scale: 3 }, edge: { cells: 2, to: 0.5 } },
	wind: { sway: 1.2, stiffness: 0.35, waves: 1.6, flutter: 0.3, lean: 1, sheen: 0.6 }
}

export const grass = foliage({
	styles: {
		[STYLE.meadow]: { ...lush, scatter: [flowers('daisy', 0.12, 0.5, WHITES)] },
		[STYLE.flowers]: {
			...lush,
			height: 0.5,
			scatter: [flowers('daisy', 0.7, 0.55, [...WHITES, ...YELLOWS]), flowers('poppy', 0.3, 0.6, REDS), flowers('spire', 0.45, 0.75, BLUES)]
		},
		[STYLE.dryGrass]: { ...dryGrass, density: 5, height: 0.65 },
		[STYLE.saltGrass]: {
			height: 0.6,
			density: 7,
			shape: { kind: 'blade', blades: 8, width: 0.034, taper: 1, curve: 0.5, droop: 0.2, segments: [3, 2, 1] },
			sizes: { each: [0.55, 1.3], noise: { amount: 0.4 } },
			rotation: { lean: 10, leanTo: 'wind' },
			colors: { foot: [0.36, 0.4, 0.24], tip: [0.78, 0.8, 0.56], vary: 0.15, patches: { amount: 0.4, to: [0.82, 0.74, 0.5] } },
			placing: { clump: { amount: 0.75, scale: 3 } },
			wind: { sway: 1.2, stiffness: 0.4, waves: 1.2, flutter: 0.4, lean: 1.3 }
		},
		[STYLE.stormGrass]: {
			height: 0.62,
			density: 7,
			shape: { kind: 'blade', blades: 8, width: 0.034, taper: 1, curve: 0.55, droop: 0.25, segments: [3, 2, 1] },
			sizes: { each: [0.5, 1.3], noise: { amount: 0.4 } },
			rotation: { lean: 12, leanTo: 'wind' },
			colors: { foot: [0.17, 0.17, 0.15], tip: [0.5, 0.49, 0.43], vary: 0.12, patches: { amount: 0.4, to: [0.42, 0.39, 0.33] } },
			placing: { clump: { amount: 0.75, scale: 3 } },
			wind: { sway: 1.6, stiffness: 0.35, waves: 1.6, flutter: 0.5, lean: 1.6 }
		},
		[STYLE.highGrass]: {
			...waistHigh,
			colors: {
				foot: [0.42, 0.36, 0.14],
				tip: [0.98, 0.82, 0.4],
				vary: 0.12,
				stops: [{ at: 0.65, color: [0.84, 0.64, 0.24] }],
				patches: { amount: 0.4, to: [0.76, 0.7, 0.34] }
			},
			scatter: [flowers('poppy', 0.07, 1.05, REDS), flowers('daisy', 0.06, 1, WHITES)]
		},
		[STYLE.paleGrass]: {
			...waistHigh,
			// cool and a good deal darker than the gold: whose ground it is, is told by light and dark as well as by colour
			colors: {
				foot: [0.13, 0.24, 0.14],
				tip: [0.5, 0.64, 0.44],
				vary: 0.12,
				stops: [{ at: 0.65, color: [0.32, 0.48, 0.28] }],
				patches: { amount: 0.45, to: [0.42, 0.54, 0.42] }
			}
		},
		[STYLE.lastGrass]: lastGrass,
		[STYLE.lastShort]: {
			...lastGrass,
			height: 0.4,
			colors: {
				foot: [0.24, 0.26, 0.17],
				tip: [0.68, 0.7, 0.5],
				vary: 0.12,
				stops: [{ at: 0.6, color: [0.47, 0.5, 0.33] }],
				patches: { amount: 0.4, to: [0.62, 0.64, 0.42] }
			}
		},
		[STYLE.lastFlowers]: { ...lastGrass, scatter: [flowers('daisy', 0.3, 0.7, [...WHITES, [0.98, 0.93, 0.62]])] },
		[STYLE.snowGrass]: { ...snowGrass, density: 3.5, height: 0.5 },
		[STYLE.ferns]: {
			height: 0.35,
			density: 4,
			shape: { kind: 'blade', blades: 5, width: 0.07, taper: 1, curve: 0.4, segments: [3, 2, 1] },
			sizes: { each: [0.6, 1.3] },
			colors: { foot: [0.1, 0.22, 0.1], tip: [0.32, 0.52, 0.2], vary: 0.18, hue: 0.03 },
			placing: { clump: { amount: 0.6, scale: 4 } },
			wind: { sway: 0.5, stiffness: 0.5, waves: 0.4, flutter: 0.4 }
		},
		[STYLE.glowPlants]: {
			height: 0.4,
			density: 4,
			shape: { kind: 'blade', blades: 5, width: 0.06, taper: 1, curve: 0.55, droop: 0.4, segments: [3, 2, 1] },
			sizes: { each: [0.6, 1.4] },
			colors: { foot: [0.12, 0.16, 0.3], tip: [0.36, 0.62, 0.72], vary: 0.2, hue: 0.06, patches: { amount: 0.4, to: [0.52, 0.34, 0.72] } },
			placing: { clump: { amount: 0.6, scale: 4 } },
			wind: { sway: 0.6, stiffness: 0.4, waves: 0.5, flutter: 0.5 },
			scatter: [
				flowers('spire', 0.35, 0.6, [
					[0.45, 1, 0.85],
					[0.6, 0.7, 1]
				]),
				flowers('daisy', 0.25, 0.45, [[0.95, 0.6, 0.95]])
			]
		},
		[STYLE.duskPlants]: {
			height: 0.42,
			density: 6,
			shape: { kind: 'blade', blades: 6, width: 0.045, taper: 1, curve: 0.5, droop: 0.4, segments: [3, 2, 1] },
			sizes: { each: [0.6, 1.4] },
			colors: { foot: [0.03, 0.06, 0.065], tip: [0.13, 0.25, 0.24], vary: 0.2, hue: 0.02, patches: { amount: 0.35, to: [0.2, 0.13, 0.18] } },
			placing: { clump: { amount: 0.6, scale: 4 } },
			wind: { sway: 0.6, stiffness: 0.4, waves: 0.5, flutter: 0.5 },
			scatter: [flowers('spire', 0.16, 0.55, [[0.72, 0.56, 0.26]]), flowers('daisy', 0.12, 0.4, [[0.74, 0.68, 0.54]])]
		}
	}
})

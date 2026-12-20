/**
 * Ready-made looks of grass a game takes or leaves, beside its own: each a look as data (`MapBushStyle`), by its
 * groups, so the same look is `foliage(presetFoliage.meadow)` in code, a style's look (`styles: { 2:
 * presetFoliage.tallGrass }`), and a preset of the editor's (its Grass and bushes fold). What each is to the rules (hides,
 * burns, slows) is the engine's `presetFoliageStyles`, by the same names. All of them grass made in code: none needs a
 * model or a picture of the game's
 */
import type { MapBushStyle } from './maps/mapBushes'

/**
 * The names of the ready-made looks of grass (`presetFoliage`), as the engine's `presetFoliageStyles` names their rules
 *
 * @beta
 */
export type PresetFoliageName = 'meadow' | 'tallGrass' | 'dryGrass' | 'reeds' | 'wheat' | 'snowGrass' | 'thicket' | 'hedge'

/**
 * Ready-made looks of grass, by name: a short meadow with a few flowers in it, tall grass, dry grass, reeds, wheat,
 * grass in snow, a thicket and a hedge. Each a look as data: `foliage(presetFoliage.meadow)`, `foliage({
 * ...presetFoliage.meadow, styles: { 2: presetFoliage.tallGrass } })`, or written to a map or `cellLayers.json`. Their
 * rules, by the same names, are the engine's `presetFoliageStyles`
 *
 * @beta
 */
export const presetFoliage: Readonly<Record<PresetFoliageName, MapBushStyle>> = {
	meadow: {
		height: 0.5,
		density: 5,
		shape: { kind: 'blade', blades: 6, width: 0.07, taper: 1, curve: 0.25, segments: [3, 2, 1] },
		sizes: { each: [0.7, 1.2], noise: { amount: 0.3 } },
		colors: { foot: [0.18, 0.4, 0.1], tip: [0.5, 0.76, 0.26], vary: 0.15, hue: 0.03, patches: { amount: 0.25, to: [0.62, 0.72, 0.3] } },
		placing: { clump: { amount: 0.35 }, jitter: 0.9 },
		wind: { sway: 1, stiffness: 0.3, waves: 1.2, flutter: 0.3 },
		scatter: [
			{
				density: 0.12,
				height: 0.4,
				colors: [
					[0.95, 0.88, 0.35],
					[0.92, 0.92, 0.95],
					[0.85, 0.4, 0.62]
				]
			}
		]
	},
	tallGrass: {
		height: 1.4,
		density: 4,
		shape: { kind: 'blade', blades: 5, width: 0.06, taper: 1, curve: 0.45, droop: 0.2, segments: [4, 2, 1] },
		sizes: { each: [0.75, 1.3], noise: { amount: 0.25 } },
		rotation: { lean: 8 },
		colors: { foot: [0.16, 0.34, 0.1], tip: [0.6, 0.7, 0.3], vary: 0.14 },
		placing: { clump: { amount: 0.4 } },
		wind: { sway: 1.3, stiffness: 0.25, waves: 1.3, flutter: 0.4, lean: 1.2 }
	},
	dryGrass: {
		height: 0.6,
		density: 3,
		shape: { kind: 'blade', blades: 5, width: 0.06, taper: 1, curve: 0.2, segments: [3, 2, 1] },
		sizes: { each: [0.6, 1.2] },
		colors: { foot: [0.42, 0.36, 0.18], tip: [0.82, 0.72, 0.42], vary: 0.18, patches: { amount: 0.35, to: [0.55, 0.45, 0.25] } },
		placing: { clump: { amount: 0.3 }, edge: { cells: 2, to: 0.5 } },
		wind: { sway: 0.8, stiffness: 0.6, waves: 0.8, flutter: 0.2 }
	},
	reeds: {
		height: 1.8,
		density: 4,
		shape: { kind: 'blade', blades: 3, width: 0.05, taper: 0.8, curve: 0.08, segments: [3, 2, 1] },
		sizes: { each: [0.8, 1.25], width: [0.8, 1.2] },
		rotation: { lean: 4 },
		colors: { foot: [0.24, 0.32, 0.14], tip: [0.62, 0.6, 0.36], vary: 0.12, stops: [{ at: 0.7, color: [0.44, 0.52, 0.24] }] },
		placing: { clump: { amount: 0.5, scale: 4 }, keepOff: { water: false } },
		wind: { sway: 0.7, stiffness: 0.75, waves: 0.6, flutter: 0.5 },
		scatter: [{ density: 0.3, height: 2, shape: { kind: 'blade', blades: 1, width: 0.12, taper: 0.2, curve: 0.05 }, colors: [[0.36, 0.24, 0.14]] }]
	},
	wheat: {
		height: 1.1,
		density: 7,
		shape: { kind: 'blade', blades: 4, width: 0.04, taper: 1, curve: 0.12, segments: [3, 2, 1] },
		sizes: { each: [0.9, 1.1] },
		rotation: { lean: 3, leanTo: 'wind' },
		colors: { foot: [0.5, 0.46, 0.2], tip: [0.92, 0.8, 0.42], vary: 0.08, stops: [{ at: 0.8, color: [0.86, 0.72, 0.36] }] },
		placing: { jitter: 0.5 },
		wind: { sway: 1, stiffness: 0.45, waves: 1.6, flutter: 0.2, sheen: 0.6 }
	},
	snowGrass: {
		height: 0.4,
		density: 2,
		shape: { kind: 'blade', blades: 4, width: 0.06, taper: 1, curve: 0.2, segments: [2, 1, 1] },
		sizes: { each: [0.5, 1.1] },
		colors: { foot: [0.36, 0.38, 0.3], tip: [0.66, 0.68, 0.56], vary: 0.1, patches: { amount: 0.4, to: [0.86, 0.88, 0.9] }, ground: 0.3 },
		placing: { clump: { amount: 0.6, scale: 5 } },
		wind: { sway: 0.6, stiffness: 0.6, waves: 0.5, flutter: 0.4 }
	},
	thicket: {
		height: 1.4,
		density: 6,
		shape: { kind: 'tuft', blades: 8, width: 0.2, curve: 0.5, spread: 0.15 },
		sizes: { each: [0.7, 1.3], width: [1, 1.6], noise: { amount: 0.35 } },
		rotation: { lean: 10 },
		colors: { foot: [0.12, 0.24, 0.08], tip: [0.3, 0.46, 0.18], vary: 0.18, hue: 0.04 },
		placing: { clump: { amount: 0.5, scale: 5 }, edge: { cells: 1, to: 0.6 } },
		light: { translucency: 0.3 },
		wind: { sway: 0.5, stiffness: 0.7, waves: 0.4, flutter: 0.5 },
		scatter: [{ density: 0.15, height: 0.7, colors: [[0.62, 0.12, 0.18]] }]
	},
	hedge: {
		height: 1.5,
		density: 9,
		shape: { kind: 'blade', blades: 10, width: 0.16, taper: 0.6, curve: 0.3, droop: 0.3, spread: 0.2, segments: [2, 2, 1] },
		sizes: { each: [0.9, 1.1], width: [1.3, 1.6] },
		rotation: { lean: 3 },
		colors: { foot: [0.1, 0.22, 0.08], tip: [0.24, 0.42, 0.16], vary: 0.1 },
		placing: { jitter: 0.4, edge: { cells: 1, to: 0.8 } },
		wind: { sway: 0.3, stiffness: 0.9, waves: 0.2, flutter: 0.4 }
	}
}

/**
 * The names the editor gives the ready-made looks (`presetFoliage`) in its list of presets
 *
 * @beta
 */
export const PRESET_FOLIAGE_NAMES: Readonly<Record<PresetFoliageName, string>> = {
	meadow: 'Meadow',
	tallGrass: 'Tall grass',
	dryGrass: 'Dry grass',
	reeds: 'Reeds',
	wheat: 'Wheat',
	snowGrass: 'Snow grass',
	thicket: 'Thicket',
	hedge: 'Hedge'
}

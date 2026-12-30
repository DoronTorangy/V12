/**
 * How the Mothveil's buildings look: silk, thorn and lamps, hung in trees bent for it. Moths fly round the lamps, the night stands about the
 * Blind Lantern, the Watching Tree is a tree until it opens. The Pale Palace's great lamp is lit by its clip `Lit`, played over and over
 */
import type { FxDef, FxPart, UnitLook } from '@v12-engine/client'
import type { EffectName } from '../effects'
import { own } from '../effects/parts'
import { drips, motes, steam } from './effects'
import { builders, type Gives } from './look'

type Rgb = [number, number, number]

const mothveil = builders({ dust: '#b9a6cf', chips: '#e9dcf2', rising: [0.72, 1, 0.66], lamp: [0.62, 1, 0.74], glow: { day: 0.18, night: 0.6 } })

const MOON = '#a8f7be'
const HONEY = '#ffca6a'
const ROSE = '#ff9cb8'
const DUSK = '#a98af5'
const MOON_LIGHT: Rgb = [0.62, 1, 0.74]
const HONEY_LIGHT: Rgb = [1, 0.76, 0.4]
const ROSE_LIGHT: Rgb = [1, 0.52, 0.66]
const DUSK_LIGHT: Rgb = [0.56, 0.42, 1]
const lamp = (at: string, color: Rgb, intensity = 1.1, range = 6) => ({ at, color, intensity, range })

/** Nothing anybody plays by: not seen from far off */
const QUIET = { priority: -1, range: 40, detail: { full: 18, far: 40, least: 0.4 } } as const

/** Moths that cannot leave a lamp be, `far` out from it: each goes round on a way of its own, beating its wings */
const moths = (many: number, far: number, color = '#efe6d2', size = 0.17): FxDef => ({
	...QUIET,
	parts: Array.from({ length: many }, (_, i): FxPart => ({
		orbit: {
			radius: far * (0.75 + 0.2 * (i % 3)),
			turns: (0.24 + 0.07 * (i % 3)) * (i % 2 ? -1 : 1),
			phase: i / many,
			bob: far * 0.45,
			bobs: 3,
			wobble: 0.35,
			depth: 0.8
		},
		particles: {
			...own('moth'),
			flipbook: { columns: 2, rows: 2, upright: true, fps: 14, loop: true },
			rate: 12,
			lifetime: 0.1,
			speed: 0,
			size: size * (0.8 + 0.2 * (i % 3)),
			color,
			alpha: 1,
			blend: 'alpha',
			local: true
		}
	}))
})

/** The night, breathed out by a lamp that gives dark: low violet mist that goes round it, a few stars in it */
const nightfall = (wide: number): FxDef => ({
	...QUIET,
	parts: [
		{
			particles: {
				texture: 'fx/smoke.png',
				fallback: 'puff',
				flipbook: { columns: 4, rows: 2, fps: 0, random: true },
				shape: { type: 'cylinder', radius: wide, height: 0.5 },
				rate: 11,
				lifetime: [2.6, 4.2],
				speed: [0.05, 0.25],
				size: [
					[0, wide * 0.5, wide * 0.7],
					[1, wide * 1.1, wide * 1.5]
				],
				color: '#45308f',
				alpha: [
					[0, 0],
					[0.3, 0.6],
					[0.7, 0.48],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-0.3, 0.3],
				blend: 'alpha',
				noise: 0.2,
				prewarm: 3
			}
		},
		{
			particles: {
				texture: 'soft',
				shape: { type: 'cylinder', radius: wide * 1.1, height: 1.6 },
				rate: 6,
				lifetime: [1.4, 2.6],
				speed: [0.02, 0.12],
				size: [
					[0, 0],
					[0.5, 0.06, 0.12],
					[1, 0]
				],
				color: '#e6d6ff',
				alpha: 1,
				prewarm: 2
			}
		}
	]
})

/** What falls and turns as it falls: petals off the briars, silk off a frame */
const falling = (color: string, wide: number, rate: number): FxDef => ({
	...QUIET,
	parts: [
		{
			particles: {
				texture: 'leaf',
				fallback: 'soft',
				shape: { type: 'cylinder', radius: wide, height: 0.4 },
				direction: [0, -1, 0],
				rate,
				lifetime: [2.4, 3.6],
				speed: [0.3, 0.7],
				size: [[0, 0.07, 0.13]],
				color,
				alpha: [
					[0, 0],
					[0.1, 1],
					[0.85, 1],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-2.4, 2.4],
				noise: { strength: 0.8, scale: 0.7 },
				wind: 0.6,
				blend: 'alpha',
				lit: true,
				prewarm: 2
			}
		}
	]
})

/** What every tier of the hall has: moths at the first lamp, and at the lamps over the door */
const AT_THE_DOOR: Gives[] = [
	{ fx: moths(3, 0.5), at: 'light1' },
	{ fx: motes(MOON, 1.6, 3, 0.9), at: 'door' }
]
const HALL_LAMPS = [lamp('light1', MOON_LIGHT, 1.2, 7), lamp('light2', HONEY_LIGHT, 1.2, 7)]

export const MOTHVEIL: Record<string, UnitLook> = {
	silkhollow: mothveil('silkhollow', {
		height: 5.3,
		cells: 4,
		lamps: HALL_LAMPS,
		gives: AT_THE_DOOR,
		burns: ['fire1', 'fire2', 'fire3'],
		works: true
	}),
	duskcourt: mothveil('duskcourt', {
		height: 7.3,
		cells: 4,
		lamps: [...HALL_LAMPS, lamp('light3', ROSE_LIGHT)],
		gives: AT_THE_DOOR,
		smokes: ['smoke1', 'smoke2'],
		burns: ['fire1', 'fire2', 'fire3', 'fire4'],
		works: true
	}),
	palepalace: mothveil('palepalace', {
		height: 9.9,
		cells: 4,
		lamps: [...HALL_LAMPS, lamp('light3', ROSE_LIGHT)],
		gives: [...AT_THE_DOOR, { fx: moths(5, 1.35, '#fff2d6', 0.22), at: 'lamp' }],
		smokes: ['smoke1', 'smoke2'],
		burns: ['fire1', 'fire2', 'fire3', 'fire4'],
		works: true
	}),
	larderweb: mothveil('larderweb', {
		height: 3.5,
		cells: 2,
		lamps: [lamp('light1', HONEY_LIGHT)],
		gives: [{ fx: moths(2, 0.32), at: 'light1' }]
	}),
	needlehouse: mothveil('needlehouse', {
		height: 5.6,
		cells: 3,
		lamps: [lamp('light1', HONEY_LIGHT, 1.3, 7)],
		gives: [
			{ fx: moths(2, 0.36), at: 'light1' },
			{ fx: motes(ROSE, 0.25, 9, 0.8), at: 'stitch', while: 'working' }
		],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	palecradle: mothveil('palecradle', {
		height: 5.6,
		cells: 3,
		lamps: [lamp('light1', ROSE_LIGHT, 0.9, 5), lamp('light2', MOON_LIGHT, 1.5, 8)],
		gives: [
			{ fx: motes(MOON, 0.9, 7, 1.2), at: 'born' },
			{ fx: moths(3, 1.1, '#dff5dc'), at: 'born' }
		],
		works: true
	}),
	poisonloom: mothveil('poisonloom', {
		height: 4.6,
		cells: 3,
		lamps: [lamp('light1', MOON_LIGHT)],
		gives: [
			{ fx: steam('#f0b0c8', 0.55, 3), at: 'pot1_top' },
			{ fx: steam('#b4e8c4', 0.55, 3), at: 'pot2_top' },
			{ fx: steam('#c8b0f4', 0.55, 3), at: 'pot3_top' },
			{ fx: steam('#ffd9a0', 0.8, 4), at: 'steam1' },
			{ fx: drips('#ff7aa4', 0.2, 2), at: 'pot1_top', while: 'working' }
		],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	whispershrine: mothveil('whispershrine', {
		height: 5.3,
		cells: 3,
		lamps: [lamp('heart', HONEY_LIGHT, 1.8, 10), lamp('light1', MOON_LIGHT, 1, 5)],
		gives: [
			{ fx: moths(5, 1.7, '#fff0cc', 0.2), at: 'smoke1' },
			{ fx: motes(HONEY, 1, 6), at: 'light1' }
		],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	cocoonnursery: mothveil('cocoonnursery', {
		height: 5,
		cells: 3,
		lamps: [lamp('light1', MOON_LIGHT)],
		gives: [
			{ fx: motes(ROSE, 0.6, 6), at: 'spores' },
			{ fx: moths(3, 0.4), at: 'light1' }
		],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	thorncage: mothveil('thorncage', {
		height: 4.5,
		cells: 3,
		lamps: [lamp('light1', ROSE_LIGHT, 1.4, 7)],
		gives: [{ fx: falling('#c4284e', 1.4, 2.5), at: 'petals' }],
		burns: ['fire1', 'fire2'],
		works: true
	}),
	watchingtree: mothveil('watchingtree', {
		height: 5.2,
		cells: 2,
		gives: [{ fx: falling('#9ec968', 1, 0.8), at: 'fire1' }],
		attack: {
			clip: 'Attack',
			from: 'launch',
			shot: {
				model: 'folk/needle_shot.glb',
				size: 1.15,
				arc: 0.02,
				from: 'launch',
				fx: 'streak-moon' satisfies EffectName,
				impact: 'hit-arrow' satisfies EffectName
			},
			launch: 'twang-moon' satisfies EffectName
		}
	}),
	blindlantern: mothveil('blindlantern', {
		height: 3.7,
		cells: 2,
		lamps: [lamp('light1', DUSK_LIGHT, 1.3, 7)],
		gives: [
			{ fx: nightfall(1.3), at: 'dark1' },
			{ fx: motes(DUSK, 0.7, 4), at: 'dark1' },
			{ fx: moths(3, 1.1, '#3c2468', 0.22), at: 'dark1' }
		]
	})
}

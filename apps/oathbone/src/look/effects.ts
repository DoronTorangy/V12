/**
 * The effects a map places (`effect(map, 'campfire', at)`, `alive(map, field, 'moths')`) and a mission plays by name: every
 * ready-made one of the client's, and the land's own life beside them. The races' own come from `packages/folk`, over these
 * where two have a name.
 *
 * The land's own are for dozens on a map: a few particles each over some cells (`radius`), alive before they are seen
 */
import { type GameView, presetFx } from '@v12-engine/client'

type Effects = NonNullable<NonNullable<GameView['fx']>['defs']>
type Effect = Effects[string]
type Particles = Extract<NonNullable<Effect['parts']>[number], { particles: unknown }>['particles']

const RADIUS = { label: 'Radius', about: 'How far round it reaches, in cells', min: 1, max: 20, step: 0.5 }
const COLOR = { label: 'Colour', about: 'Its main colour' }
const TINT = { label: 'Tint', about: 'What the colour of some goes to' }
const RATE = { label: 'A second', about: 'How many come a second', min: 0, max: 30, step: 0.5 }

/** Comes and goes softly, as opaque between as said */
const softly = (most: number): [number, number][] => [
	[0, 0],
	[0.2, most],
	[0.75, most],
	[1, 0]
]

/** Four frames of beating wings, of `art/wings.py` */
const wings = (name: 'moth' | 'dragonfly' | 'petal', fps: number) => ({
	texture: `air/${name}.png`,
	fallback: 'leaf' as const,
	flipbook: { columns: 4, rows: 1, fps, random: true, loop: true }
})

/** What comes down from the crowns: turning over, swung aside, resting nowhere */
const falling = (about: string, params: { color: string; tint: string; rate: number }, picture: Particles, size: number): Effect => ({
	about,
	tags: ['nature', 'leaves'],
	params: { radius: 5, height: 6, ...params },
	knobs: {
		radius: RADIUS,
		height: { label: 'Height', about: 'How high up they let go', min: 1, max: 14, step: 0.5 },
		rate: RATE,
		color: COLOR,
		tint: TINT
	},
	parts: [
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				...picture,
				shape: (p) => ({ type: 'box', size: [p.radius * 2, p.height * 0.5, p.radius * 2] }),
				direction: [
					[-0.4, -1, -0.4],
					[0.4, -1, 0.4]
				],
				rate: (p) => p.rate,
				lifetime: (p) => [p.height * 1.1, p.height * 1.5],
				speed: [0.5, 0.8],
				noise: { strength: 0.5, scale: 2 },
				size: [[0, size * 0.7, size]],
				color: (p) => [[0, p.color, p.tint]],
				alpha: softly(1),
				angle: [0, 6.28],
				rotation: [-1.6, 1.6],
				blend: 'alpha',
				lit: true,
				wind: 0.6,
				prewarm: 6
			}
		}
	]
})

const own: Effects = {
	fireflies: {
		about: 'Points of light that wander over the grass and go out',
		tags: ['nature', 'night'],
		params: { radius: 5, rate: 3, color: '#d8ff7a' },
		knobs: { radius: RADIUS, rate: RATE, color: COLOR },
		parts: [
			{
				offset: [0, 0.9, 0],
				particles: {
					texture: 'soft',
					shape: (p) => ({ type: 'box', size: [p.radius * 2, 1.4, p.radius * 2] }),
					direction: [
						[-1, -0.2, -1],
						[1, 0.3, 1]
					],
					rate: (p) => p.rate,
					lifetime: [3.5, 6],
					speed: [0.1, 0.35],
					noise: { strength: 0.7, scale: 1.5 },
					size: [[0, 0.13, 0.22]],
					color: (p) => p.color,
					// it lights up two or three times on its way
					alpha: [
						[0, 0],
						[0.12, 1],
						[0.28, 0.15],
						[0.45, 1],
						[0.62, 0.1],
						[0.8, 0.9],
						[1, 0]
					],
					blend: 'add',
					prewarm: 4
				}
			}
		]
	},
	'falling-leaves': falling('Gold leaves let go by an autumn wood', { color: '#f0a32c', tint: '#cf5a1e', rate: 3 }, { texture: 'leaf' }, 0.3),
	'falling-leaves-green': falling(
		'A green wood lets go a leaf now and then',
		{ color: '#7fae3a', tint: '#c9c04a', rate: 1.5 },
		{ texture: 'leaf' },
		0.26
	),
	petals: falling('Petals of the moth wood, slowly down', { color: '#f3b6dc', tint: '#b59af2', rate: 3.5 }, wings('petal', 5), 0.24),
	moths: {
		about: 'Pale moths about a lamp or a glade, a faint light on their wings',
		tags: ['nature', 'night'],
		params: { radius: 3, height: 1.8, rate: 1.4, color: '#e9ddff', tint: '#9fe8e0' },
		knobs: {
			radius: RADIUS,
			height: { label: 'Height', about: 'How high over the ground', min: 0, max: 8, step: 0.1 },
			rate: RATE,
			color: COLOR,
			tint: TINT
		},
		parts: [
			{
				offset: (p) => [0, p.height, 0],
				particles: {
					...wings('moth', 11),
					shape: (p) => ({ type: 'sphere', radius: p.radius }),
					rate: (p) => p.rate,
					lifetime: [5, 8],
					speed: [0.2, 0.6],
					noise: { strength: 1.6, scale: 1.2 },
					size: [[0, 0.22, 0.4]],
					color: (p) => [[0, p.color, p.tint]],
					alpha: softly(1),
					angle: [-0.6, 0.6],
					rotation: [-0.8, 0.8],
					blend: 'alpha',
					prewarm: 6
				}
			}
		]
	},
	dragonflies: {
		about: 'Dragonflies over a pond: they stand in the air and dart on',
		tags: ['nature', 'water'],
		params: { radius: 4, rate: 0.7, color: '#6fd8ff', tint: '#8cf0a8' },
		knobs: { radius: RADIUS, rate: RATE, color: COLOR, tint: TINT },
		parts: [
			{
				offset: [0, 0.8, 0],
				particles: {
					...wings('dragonfly', 24),
					shape: (p) => ({ type: 'box', size: [p.radius * 2, 0.6, p.radius * 2] }),
					direction: [
						[-1, -0.05, -1],
						[1, 0.05, 1]
					],
					rate: (p) => p.rate,
					lifetime: [6, 9],
					speed: [0.7, 1.3],
					velocity: [
						[0, 1],
						[0.2, 0.05],
						[0.35, 1.8],
						[0.45, 0.05],
						[0.65, 0.1],
						[0.75, 1.6],
						[1, 0.3]
					],
					size: [[0, 0.32, 0.45]],
					color: (p) => [[0, p.color, p.tint]],
					alpha: softly(1),
					angle: [-1, 1],
					blend: 'alpha',
					lit: true,
					prewarm: 6
				}
			}
		]
	},
	'snow-drift': {
		about: 'Snow lifted off the ground by the wind and carried low over it',
		tags: ['snow', 'wind'],
		params: { radius: 6, rate: 4, color: '#f2f6ff' },
		knobs: { radius: RADIUS, rate: RATE, color: COLOR },
		parts: [
			{
				particles: {
					texture: 'fx/smoke.png',
					fallback: 'puff',
					flipbook: { columns: 4, rows: 2, fps: 0, random: true },
					shape: (p) => ({ type: 'ground', radius: p.radius }),
					rate: (p) => p.rate,
					lifetime: [2, 3.5],
					speed: [0.1, 0.3],
					size: [
						[0, 0.8, 1.4],
						[1, 2.6, 4]
					],
					stretch: [1.6, 2.6],
					color: (p) => p.color,
					alpha: softly(0.2),
					blend: 'alpha',
					lit: true,
					wind: 2.4,
					soft: 0.5,
					prewarm: 3
				}
			},
			{
				offset: [0, 0.3, 0],
				particles: {
					texture: 'dot',
					shape: (p) => ({ type: 'box', size: [p.radius * 2, 0.5, p.radius * 2] }),
					rate: (p) => p.rate * 5,
					lifetime: [1.2, 2.4],
					speed: [0.1, 0.5],
					noise: { strength: 1, scale: 1.5 },
					size: [[0, 0.03, 0.07]],
					color: (p) => p.color,
					alpha: softly(0.9),
					blend: 'alpha',
					lit: true,
					wind: 2.6,
					prewarm: 2
				}
			}
		]
	},
	'ash-fall': {
		about: 'Grey flakes that sink over burnt land, one in some still glowing',
		tags: ['fire', 'ash'],
		params: { radius: 7, height: 6, rate: 9, color: '#8d8488', tint: '#ff7a2c' },
		knobs: {
			radius: RADIUS,
			height: { label: 'Height', about: 'How high up they come from', min: 1, max: 14, step: 0.5 },
			rate: RATE,
			color: COLOR,
			tint: { ...TINT, about: 'The glowing ones’ colour' }
		},
		parts: [
			{
				offset: (p) => [0, p.height * 0.6, 0],
				particles: {
					texture: 'fx/dirt.png',
					fallback: 'splat',
					shape: (p) => ({ type: 'box', size: [p.radius * 2, p.height, p.radius * 2] }),
					direction: [0, -1, 0],
					rate: (p) => p.rate,
					lifetime: [4, 7],
					speed: [0.3, 0.6],
					noise: { strength: 0.6, scale: 2 },
					size: [[0, 0.06, 0.14]],
					color: (p) => p.color,
					alpha: softly(0.85),
					angle: [0, 6.28],
					rotation: [-2, 2],
					blend: 'alpha',
					lit: true,
					wind: 0.7,
					prewarm: 5
				}
			},
			{
				offset: (p) => [0, p.height * 0.5, 0],
				particles: {
					texture: 'fx/ember.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'box', size: [p.radius * 2, p.height, p.radius * 2] }),
					direction: [
						[-0.5, -0.4, -0.5],
						[0.5, 0.5, 0.5]
					],
					rate: (p) => p.rate * 0.18,
					lifetime: [2.5, 4.5],
					speed: [0.2, 0.5],
					noise: { strength: 0.9, scale: 1.6 },
					size: [[0, 0.07, 0.13]],
					color: (p) => p.tint,
					alpha: softly(1),
					blend: 'add',
					wind: 0.7,
					prewarm: 4
				}
			}
		]
	},
	'sea-spray': {
		about: 'A wave breaks on a rock: water thrown up every few seconds, and the mist it leaves',
		tags: ['water', 'sea'],
		params: { size: 1, color: '#f4fbff' },
		knobs: { size: { label: 'Size', about: 'How big, 1 as made', min: 0.3, max: 4, step: 0.1 }, color: COLOR },
		parts: [
			{
				particles: {
					texture: 'fx/smoke.png',
					fallback: 'puff',
					flipbook: { columns: 4, rows: 2, fps: 0, random: true },
					shape: (p) => ({ type: 'cone', radius: 0.7 * p.size, angle: 0.5 }),
					rate: (p) => 5 * p.size,
					lifetime: [0.9, 1.6],
					speed: (p) => [1.6 * p.size, 3.4 * p.size],
					gravity: 3.6,
					size: (p) => [
						[0, 0.3 * p.size, 0.6 * p.size],
						[1, 1.1 * p.size, 1.9 * p.size]
					],
					color: (p) => p.color,
					alpha: [
						[0, 0.7],
						[0.4, 0.45],
						[1, 0]
					],
					angle: [0, 6.28],
					erode: true,
					blend: 'alpha',
					lit: true,
					wind: 0.5,
					prewarm: 1
				}
			},
			{
				particles: {
					texture: 'drop',
					shape: (p) => ({ type: 'cone', radius: 0.6 * p.size, angle: 0.6 }),
					rate: (p) => 14 * p.size,
					lifetime: [0.6, 1.1],
					speed: (p) => [2.4 * p.size, 4.6 * p.size],
					gravity: 8,
					size: [[0, 0.05, 0.11]],
					color: (p) => p.color,
					alpha: softly(0.9),
					blend: 'alpha',
					lit: true,
					prewarm: 1
				}
			}
		]
	},
	'ground-mist': {
		about: 'Mist lying in a hollow, hardly moving',
		tags: ['fog'],
		params: { radius: 7, rate: 1.6, color: '#e6ebf6', opacity: 0.16 },
		knobs: { radius: RADIUS, rate: RATE, color: COLOR, opacity: { label: 'Opacity', min: 0, max: 1, step: 0.02 } },
		parts: [
			{
				offset: [0, 0.35, 0],
				particles: {
					texture: 'fx/smoke.png',
					fallback: 'puff',
					flipbook: { columns: 4, rows: 2, fps: 0, random: true },
					shape: (p) => ({ type: 'ground', radius: p.radius }),
					rate: (p) => p.rate,
					lifetime: [9, 14],
					speed: [0.02, 0.08],
					size: [
						[0, 3.5, 5],
						[1, 5.5, 8]
					],
					stretch: [1.8, 2.6],
					color: (p) => p.color,
					alpha: (p) => softly(p.opacity),
					rotation: [-0.03, 0.03],
					blend: 'alpha',
					lit: true,
					wind: 0.25,
					soft: 1.2,
					prewarm: 10
				}
			}
		]
	}
}

export const landEffects = { ...presetFx(), ...own }

/** The land's own effects, for a map's script */
export type LandLife =
	| 'fireflies'
	| 'falling-leaves'
	| 'falling-leaves-green'
	| 'petals'
	| 'moths'
	| 'dragonflies'
	| 'snow-drift'
	| 'ash-fall'
	| 'sea-spray'
	| 'ground-mist'

/**
 * What there is to see on the field of the five stones once its land is dead: splits in the ground with something burning far down in them,
 * smoke that stands over what the armies have left, mist in banks with clear ground between. First only round the hub; `all` when the
 * land has died as far as the outer stones
 */
import type { FxDef, MapFx } from '@v12-engine/client'
import type { MapEnvironment } from '@v12-engine/engine'

type Area = NonNullable<NonNullable<MapEnvironment['mist']>['areas']>[number]

/** Where the ground has split: place, how wide, which way */
const SPLITS: readonly [x: number, z: number, size: number, turn: number][] = [
	[158, 121, 5, 0.4],
	[141, 137, 6, 2.1],
	[144, 116, 3.6, 4],
	[160, 140, 4, 5.2],
	[133, 121, 5, 1.2],
	[170, 134, 6, 3],
	[152, 103, 4.4, 0.9],
	[126, 141, 4, 2.6],
	[119, 116, 6.5, 0.2],
	[146, 161, 5, 1.7],
	[164, 171, 6, 4.4],
	[182, 118, 5, 2.2],
	[108, 138, 5, 5.6],
	[187, 140, 6.5, 0.7],
	[136, 176, 5, 3.6],
	[153, 187, 4, 1]
]
const NEAR = 5
const smoke = (x: number, z: number, size: number): Omit<MapFx, 'id'> => ({ fx: 'field-smoke', x, z, params: { size } })
const SMOKES = [smoke(109, 104, 1), smoke(104, 160, 1.3), smoke(183, 177, 1.2), smoke(184, 90, 0.8)]
/** Far out, over where the armies came from: seen in the films, and from the camera as it goes low */
const FAR = [smoke(48, 170, 3), smoke(236, 176, 2.6), smoke(150, 252, 3), smoke(40, 96, 2.4)]

const numbered = (from: number, all: readonly Omit<MapFx, 'id'>[]): MapFx[] => all.map((one, i) => ({ ...one, id: from + i }))
const splits = SPLITS.map(([x, z, size, turn]): Omit<MapFx, 'id'> => ({ fx: 'deep-split', x, z, turn, params: { size } }))

export const deadFx = {
	near: numbered(9400, [...splits.slice(0, NEAR), ...FAR]),
	all: numbered(9400, [...splits.slice(0, NEAR), ...FAR, ...splits.slice(NEAR), ...SMOKES])
}

const bank = (id: number, x: number, z: number, width: number, depth: number, density = 0.15): Area => ({
	id,
	shape: { kind: 'rect', x, z, width, depth },
	base: 4,
	top: 6.4,
	density,
	color: [0.3, 0.31, 0.345],
	softness: 9,
	drift: { x: 0.12, z: 0.05 }
})
export const deadMist: Area[] = [
	bank(9301, 127, 108, 26, 10),
	bank(9302, 172, 150, 30, 9),
	bank(9303, 118, 152, 16, 20),
	bank(9304, 182, 104, 24, 8),
	bank(9305, 150, 207, 90, 14, 0.09)
]

const softly = (alpha: number): [number, number][] => [
	[0, 0],
	[0.2, alpha],
	[0.6, alpha * 0.7],
	[1, 0]
]
const wide = (p: { size?: unknown }) => Number(p.size)

export const deadEffects: Record<string, FxDef> = {
	'deep-split': {
		about: 'The ground split open, black at its edges, and far down in it something that burns',
		tags: ['fire', 'curse'],
		params: { size: 5 },
		range: 90,
		parts: [
			{ decal: { texture: 'folk/cracks.png', fallback: 'soft', size: (p) => wide(p) * 2.3, color: '#000000e6', time: 100000, fade: 1, turn: 0.4 } },
			{
				band: {
					shape: 'along',
					texture: 'folk/molten.png',
					fallback: 'soft',
					ground: true,
					from: (p) => -wide(p) * 0.8,
					to: (p) => wide(p) * 0.8,
					width: (p) => wide(p) * 1.6,
					turn: 0.4,
					color: '#c04a14',
					alpha: 0.7,
					erode: 0.62,
					rim: '#5a1606',
					soft: 0.4,
					blend: 'add'
				}
			},
			{ offset: [0, 0.7, 0], light: { color: [1, 0.44, 0.16], intensity: 1.5, range: (p) => wide(p) * 1.7, flicker: 0.25 } },
			{
				offset: [0, 0.1, 0],
				particles: {
					texture: 'fx/ember.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'ground', radius: wide(p) * 0.6 }),
					direction: [
						[-0.3, 1, -0.3],
						[0.3, 1, 0.3]
					],
					rate: 3,
					lifetime: [1.6, 3.6],
					speed: [0.3, 1.1],
					noise: { strength: 0.8, scale: 1.4 },
					size: [[0, 0.04, 0.1]],
					color: [
						[0, '#ffb060'],
						[1, '#7a1606']
					],
					alpha: softly(1),
					wind: 0.4
				}
			}
		]
	},
	'far-furnace': {
		about: 'One small light in mountains very far off: a furnace’s mouth, seen from the last film',
		tags: ['fire'],
		// (past what may play at once the farthest goes first, and nothing is farther than this)
		priority: 5,
		detail: { full: 400 },
		range: 400,
		// (a small hot heart and a haze round it)
		parts: [[0.3, 0.38, '#ffcf8a', 0.95] as const, [1.05, 1.25, '#f08a2a', 0.3] as const].map(([least, most, color, alpha]) => ({
			particles: {
				texture: 'soft',
				rate: 9,
				lifetime: [0.7, 1.1] as [number, number],
				speed: 0,
				size: [[0, least, most]] as [number, number, number][],
				color,
				alpha: softly(alpha),
				prewarm: 1
			}
		}))
	},
	'field-smoke': {
		about: 'Smoke that stands over something burnt out, straight up in air that does not move',
		tags: ['smoke'],
		params: { size: 1 },
		range: 260,
		parts: [
			{
				offset: [0, 0.6, 0],
				particles: {
					texture: 'fx/smoke.png',
					fallback: 'puff',
					flipbook: { columns: 4, rows: 2, fps: 0, random: true },
					shape: (p) => ({ type: 'ground', radius: wide(p) * 0.8 }),
					direction: [
						[-0.08, 1, -0.05],
						[0.16, 1, 0.08]
					],
					rate: 2.4,
					lifetime: [9, 14],
					speed: (p) => [wide(p) * 1.1, wide(p) * 1.6],
					size: (p) => [
						[0, wide(p) * 1.1, wide(p) * 1.7],
						[1, wide(p) * 4.5, wide(p) * 6.5]
					],
					color: [
						[0, '#26231f'],
						[1, '#4a4a50']
					],
					alpha: softly(0.5),
					angle: [0, 6.28],
					rotation: [-0.06, 0.06],
					blend: 'alpha',
					lit: true,
					soft: 1,
					wind: 0.3,
					prewarm: 14
				}
			}
		]
	}
}

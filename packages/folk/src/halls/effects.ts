/**
 * What comes off buildings: smoke and fire as they are hurt, what they give off as they stand (steam, motes, a fountain's drops), the dust they
 * go up and come down in. Each is made for a colour and a size, and given to a look as it is (`look.ts`), so no view has to know their names
 */
import { type FxDef, type FxPart, type ParticleDef, PRESET_FX } from '@v12-engine/client'

/** Behind what a fight shows, and not seen from far off: there may be forty buildings */
const QUIET = { priority: -1, range: 45, detail: { full: 18, far: 45, least: 0.3 } } as const
const SMOKE = {
	texture: 'fx/smoke.png',
	fallback: 'puff',
	flipbook: { columns: 4, rows: 2, fps: 0, random: true },
	blend: 'alpha',
	angle: [0, 6.28],
	lit: true
} as const satisfies ParticleDef

/** Smoke from where it is hurt */
export const hurtSmoke = (size = 1): FxDef => ({
	...PRESET_FX.smoke,
	...QUIET,
	params: { ...PRESET_FX.smoke.params, size: 0.7 * size, darkness: 0.7, rate: 7 }
})
/** A colour of a flame at its birth, on its way and at its end: laid over the picture's own, so above 1 it burns brighter than painted */
export type Burning = readonly [born: FlameColour, middle: FlameColour, end: FlameColour]
type FlameColour = [number, number, number, number]
const PLAIN: Burning = [
	[1.2, 1.24, 0.52, 1],
	[1.14, 0.98, 0.42, 1],
	[0.6, 0.3, 0.2, 1]
]

/**
 * Tongues of a fire `size` metres high that stand where they are: a few pictures of one fire over each other, as a burning house has in the
 * campaign (its `house-burns`). `picture`: `housefire` in its own yellow and red, or `palefire`, the same without a colour, to be given one
 */
export const flames = (size: number, colours: Burning = PLAIN, picture: 'housefire' | 'palefire' = 'housefire', rate = 4): FxPart => ({
	offset: [0, 0.36 * size, 0],
	particles: {
		texture: `folk/${picture}.webp`,
		fallback: 'flame',
		flipbook: { columns: 8, rows: 4, upright: true, fps: 21, random: true, loop: true },
		billboard: 'up',
		stretch: 0.66,
		shape: { type: 'box', size: [0.12 * size, 0.04 * size, 0.12 * size] },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.9, 1.6],
		speed: [0.04 * size, 0.14 * size],
		size: [
			[0, 0.6 * size, 0.8 * size],
			[0.35, 0.8 * size, 1.12 * size],
			[1, 0.75 * size, 1.1 * size]
		],
		color: [
			[0, colours[0]],
			[0.6, colours[1]],
			[1, colours[2]]
		],
		alpha: [
			[0, 0],
			[0.2, 0.92],
			[0.65, 0.8],
			[1, 0]
		],
		blend: 'alpha',
		angle: [-0.1, 0.1],
		wind: 0.25,
		prewarm: 1
	}
})

/** Fire where it is hurt badly: it burns out of the place, with sparks over it */
export const hurtFire = (size = 1): FxDef => ({ ...QUIET, parts: [flames(1.9 * size), ...motes('#ffae3a', 0.3 * size, 8, 0.8).parts!] })

/** Steam or thin smoke from a pot, a chimney, a mouth */
export const steam = (color = '#dfe9ea', size = 1, rate = 5): FxDef => ({
	...QUIET,
	parts: [
		{
			particles: {
				...SMOKE,
				shape: { type: 'cylinder', radius: 0.16 * size, height: 0.1 },
				rate,
				lifetime: [1.8, 3.2],
				speed: [0.5 * size, 0.95 * size],
				size: [
					[0, 0.35 * size, 0.5 * size],
					[1, 1.4 * size, 2 * size]
				],
				color,
				alpha: [
					[0, 0],
					[0.15, 0.5],
					[1, 0]
				],
				rotation: [
					[0, -0.4, 0.4],
					[1, -0.1, 0.1]
				],
				wind: 0.8,
				noise: 0.2,
				prewarm: 2
			}
		}
	]
})

/** Bits of light that rise slowly and go out: embers, pollen, what floats over water that is more than water */
export const motes = (color: string, wide = 0.6, rate = 5, size = 1): FxDef => ({
	...QUIET,
	parts: [
		{
			particles: {
				texture: 'soft',
				shape: { type: 'cylinder', radius: wide, height: 0.2 },
				rate,
				lifetime: [1.6, 3],
				speed: [0.25, 0.7],
				size: [
					[0, 0.05 * size, 0.09 * size],
					[0.4, 0.09 * size, 0.16 * size],
					[1, 0]
				],
				color,
				alpha: [
					[0, 0],
					[0.2, 1],
					[1, 0]
				],
				noise: { strength: 0.5, scale: 0.6 },
				wind: 0.3,
				prewarm: 2
			}
		}
	]
})

/** Drops thrown up that fall back: a spout, a fountain, a wheel in water. `high`: about how high they go */
export const spray = (high = 1, rate = 26, wide = 0.12): FxDef => ({
	...QUIET,
	parts: [
		{
			particles: {
				texture: 'drop',
				fallback: 'soft',
				shape: { type: 'cone', radius: wide, angle: 0.6 },
				rate,
				lifetime: [0.35 + high * 0.3, 0.55 + high * 0.4],
				speed: [2.2 * Math.sqrt(high), 3.4 * Math.sqrt(high)],
				size: [
					[0, 0.06, 0.12],
					[1, 0.03, 0.05]
				],
				color: '#d9fbff',
				alpha: [
					[0, 0.9],
					[0.8, 0.7],
					[1, 0]
				],
				gravity: 7,
				billboard: 'stretched',
				blend: 'alpha',
				prewarm: 1
			}
		},
		{
			particles: {
				...SMOKE,
				shape: { type: 'sphere', radius: wide },
				rate: rate * 0.18,
				lifetime: [0.6, 1.1],
				speed: [0.3, 0.7],
				size: [
					[0, 0.25],
					[1, 0.8 + high * 0.3]
				],
				color: '#e8fcff',
				alpha: [
					[0, 0],
					[0.2, 0.35],
					[1, 0]
				],
				prewarm: 1
			}
		}
	]
})

/** Drips from an edge */
export const drips = (color = '#bdf3f5', wide = 0.4, rate = 3): FxDef => ({
	...QUIET,
	parts: [
		{
			particles: {
				texture: 'drop',
				fallback: 'soft',
				shape: { type: 'cylinder', radius: wide, height: 0.05 },
				direction: [0, -1, 0],
				rate,
				lifetime: [0.5, 0.7],
				speed: [0.05, 0.2],
				size: [[0, 0.05, 0.09]],
				color,
				alpha: [
					[0, 0.9],
					[0.9, 0.8],
					[1, 0]
				],
				gravity: 8,
				billboard: 'stretched',
				blend: 'alpha',
				prewarm: 1
			}
		}
	]
})

/** What flies from under a builder's tool: chips and a little dust, of the race's own stuff */
export const chips = (color: string, dust: string): FxDef => ({
	parts: [
		{
			particles: {
				texture: 'square',
				shape: { type: 'hemisphere', radius: 0.12 },
				bursts: [{ at: 0, count: 7 }],
				lifetime: [0.4, 0.7],
				speed: [1.4, 3],
				size: [
					[0, 0.05, 0.1],
					[1, 0.03]
				],
				color,
				alpha: [
					[0, 1],
					[0.8, 1],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-9, 9],
				gravity: 8,
				blend: 'alpha',
				lit: true
			}
		},
		{
			particles: {
				...SMOKE,
				shape: { type: 'sphere', radius: 0.1 },
				bursts: [{ at: 0, count: 2 }],
				lifetime: [0.5, 0.8],
				speed: [0.2, 0.5],
				size: [
					[0, 0.2],
					[1, 0.7]
				],
				color: dust,
				alpha: [
					[0, 0.5],
					[1, 0]
				]
			}
		}
	]
})

/** A wall of dust out from its foot, as it comes down or stands up: `size` in cells across, `much` how thick */
export const cloud = (size: number, color: string, much = 1): FxDef => ({
	parts: [
		{
			particles: {
				...SMOKE,
				shape: { type: 'cylinder', radius: size * 0.42, height: size * 0.12 * much },
				spread: 0.35,
				bursts: [
					{ at: 0, count: Math.round(7 * size * much) },
					{ at: 0.35, count: Math.round(3 * size * much) }
				],
				lifetime: [1.2, 2.6],
				speed: [size * 0.25, size * 0.6],
				drag: 0.8,
				size: [
					[0, size * 0.22, size * 0.34],
					[1, size * 0.55, size * 0.9]
				],
				color,
				alpha: [
					[0, 0],
					[0.08, 0.75],
					[0.5, 0.45],
					[1, 0]
				],
				rotation: [
					[0, -0.5, 0.5],
					[1, -0.1, 0.1]
				],
				wind: 0.4
			}
		}
	]
})

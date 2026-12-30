/**
 * What comes off the Dreadmarrow for as long as they are there (`looks.ts` puts it on them, `BODIES`): the smoke the common ones end in, left lying on
 * the ground behind them, the cold fire at the heads of the great ones, the harbour that still runs out of Aldrec. A hundred of them may stand on
 * one screen, so each is a few puffs of a picture, and what is not smoke is small
 */
import type { FxCurve, FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import { amber, cold, water } from './elements'
import { ANY_WAY, clouding, fade, flames, hot, type Palette, shared } from './parts'

const SMOKE: [string, string] = ['#4b4356', '#1c1822']
const comes: FxCurve = [
	[0, 0],
	[0.2, 0.6],
	[0.6, 0.4],
	[1, 0]
]

/** Smoke let go of low down, that stays where it was left and thins: whoever moves draws a tail of it */
const dragged = (rate: number, size: number, more: Partial<ParticleDef> = {}): FxPart => ({
	...clouding(SMOKE, rate, size, 0.25, 1.6, {
		shape: { type: 'cylinder', radius: size * 0.35, height: 0.15 },
		alpha: comes,
		gravity: -0.12,
		wind: 0.35,
		...more
	}),
	offset: [0, 0.22, 0]
})
/** Sparks that go up out of it, one now and then */
const embers = (of: Palette, rate: number, radius: number, high: number): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...shared('flare', 'flare'),
		shape: { type: 'cylinder', radius, height: 0.6 },
		direction: [0, 1, 0],
		rate,
		lifetime: [0.7, 1.5],
		speed: [0.25, 0.8],
		noise: 0.7,
		size: [
			[0, 0],
			[0.15, 0.06, 0.13],
			[1, 0]
		],
		color: [
			[0, hot(of.light)],
			[0.5, of.body],
			[1, fade(of.deep, 0)]
		],
		blend: 'alpha'
	}
})
/** Fire without heat, that streams up and away as smoke does */
const crowned = (rate: number, radius: number, size: number): FxPart =>
	flames(cold, radius, 0, size, 1, {
		bursts: undefined,
		rate,
		speed: [0.5, 1.3],
		noise: 0.6,
		wind: 0.5,
		alpha: [
			[0, 0],
			[0.2, 0.5],
			[0.6, 0.32],
			[1, 0]
		]
	})

export const bodies = {
	'smoke-small': { loop: true, parts: [dragged(2.5, 0.35)] },
	'smoke-body': { loop: true, parts: [dragged(3.6, 0.62), embers(amber, 1.2, 0.3, 0.3)] },
	'smoke-wide': { loop: true, parts: [dragged(5, 0.95), embers(amber, 1.8, 0.5, 0.3)] },
	'smoke-high': { loop: true, parts: [dragged(3, 0.5, { gravity: 0.25 })] },
	'crown-cold': { loop: true, parts: [crowned(5, 0.1, 0.42), embers(cold, 1.6, 0.15, 0.1)] },
	'crown-cold-small': { loop: true, parts: [crowned(3.5, 0.06, 0.28)] },
	// (water runs off him and never comes to an end)
	'runs-off': {
		loop: true,
		parts: [
			{
				offset: [0, 0.9, 0],
				particles: {
					...shared('flare', 'flare'),
					shape: { type: 'cylinder', radius: 0.32, height: 0.7 },
					direction: [0, -1, 0],
					rate: 7,
					lifetime: [0.35, 0.6],
					speed: [0.2, 0.6],
					gravity: 6,
					billboard: 'stretched',
					stretch: [1.5, 3],
					size: [
						[0, 0.03, 0.06],
						[1, 0.03]
					],
					color: [
						[0, water.light],
						[1, fade(water.body, 0.2)]
					],
					blend: 'alpha'
				}
			},
			embers(amber, 1, 0.25, 0.8)
		]
	},
	// (the four mouths of it breathe out)
	'choir-breath': {
		loop: true,
		parts: [dragged(3.6, 0.7), { ...clouding(SMOKE, 1.6, 0.4, 0.5, 1.3, { alpha: comes, gravity: -0.5, angle: ANY_WAY }), offset: [0, 1.5, 0] }]
	}
} satisfies Record<string, FxDef>

/** The flames of a wood on fire (`game/lib/forestFire.ts`): a tall fire in a tree's crown and at its foot, sparks, and the smoke that goes up from it */
import type { FxDef, FxPart } from '@v12-engine/client'

/** The tongues of fire and the billows that the burning houses have too (`witheringEffects.ts`) */
const SMOKE = { texture: 'air/smoke.png', fallback: 'puff', flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true } } as const
const FIRE = {
	texture: 'air/fire.png',
	fallback: 'puff',
	flipbook: { columns: 8, rows: 4, upright: true, fps: 21, random: true, loop: true },
	billboard: 'up',
	stretch: 0.66
} as const

type Sized = Record<string, unknown>
const size = (p: Sized) => Number(p.size)

/**
 * A fire at one place of a tree, `at` and `tall` in the tree's own scale: a few pictures of one fire over each other that stay where they are,
 * as a house's do (`flames` in `witheringEffects.ts`), so that it burns on the tree and does not fly off it
 */
const burning = ([x, y, z]: readonly [number, number, number], tall: number, rate: number, lasts: number): FxPart => ({
	for: lasts,
	offset: (p) => [x * size(p), (y + tall * 0.42) * size(p), z * size(p)],
	particles: {
		...FIRE,
		shape: (p) => ({ type: 'box', size: [0.26 * tall * size(p), y ? 0.3 * size(p) : 0, 0.16 * size(p)] }),
		direction: [0, 1, 0],
		rate,
		lifetime: [0.9, 1.6],
		speed: [0.2, 0.7],
		size: (p) => [
			[0, tall * 0.6 * size(p), tall * 0.8 * size(p)],
			[0.35, tall * 0.8 * size(p), tall * 1.12 * size(p)],
			[1, tall * 0.75 * size(p), tall * 1.1 * size(p)]
		],
		color: [
			[0, [1.2, 1.24, 0.52, 1]],
			[0.6, [1.14, 0.98, 0.42, 1]],
			[1, [0.6, 0.3, 0.2, 1]]
		],
		alpha: [
			[0, 0],
			[0.2, 0.92],
			[0.65, 0.8],
			[1, 0]
		],
		blend: 'alpha',
		angle: [-0.1, 0.1],
		wind: 0.35
	}
})

export const forestFireEffects = {
	/** One tree, for as long as it burns: `size` is the tree's own scale */
	'forest-fire': {
		about: 'A tree that burns, from its foot to its crown',
		tags: ['fire', 'smoke', 'nature'],
		params: { size: 2 },
		range: 120,
		detail: { full: 45, far: 120, least: 0.4 },
		parts: [
			// one that stands on the ground against its trunk, one that has climbed it, two that sit on its boughs: none in the air
			burning([0.16, 0, 0.3], 1.5, 4, 11),
			burning([-0.1, 1, 0.16], 1.25, 3.5, 11),
			burning([0.55, 1.9, 0.1], 0.95, 3, 10),
			burning([-0.6, 2.3, -0.1], 0.85, 3, 10),
			{
				for: 12,
				offset: (p) => [0, 2 * size(p), 0],
				particles: {
					texture: 'fx/ember.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'sphere', radius: 0.9 * size(p) }),
					rate: 7,
					lifetime: [1.2, 3],
					speed: [1.6, 4],
					direction: [
						[-0.3, 1, -0.3],
						[0.3, 1, 0.3]
					],
					size: [[0, 0.04, 0.09]],
					color: [
						[0, '#ffe6b0'],
						[0.3, '#ff8226'],
						[1, '#8a1c06']
					],
					noise: { strength: 1.6, scale: 1.4 },
					wind: 1.2
				}
			},
			{
				for: 14,
				offset: (p) => [0, 3.2 * size(p), 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'sphere', radius: 0.6 * size(p) }),
					rate: 2.4,
					lifetime: [4, 6.5],
					speed: [1.6, 2.6],
					direction: [
						[-0.12, 1, -0.12],
						[0.12, 1, 0.12]
					],
					size: (p) => [
						[0, 0.8 * size(p), 1.1 * size(p)],
						[1, 2.4 * size(p), 3.4 * size(p)]
					],
					color: [
						[0, '#7a4a35'],
						[0.25, '#4a4344'],
						[1, '#6a666e']
					],
					alpha: [
						[0, 0],
						[0.2, 0.55],
						[0.6, 0.4],
						[1, 0]
					],
					angle: [-0.5, 0.5],
					rotation: [-0.2, 0.2],
					blend: 'alpha',
					wind: 1
				}
			}
		]
	}
} satisfies Record<string, FxDef>

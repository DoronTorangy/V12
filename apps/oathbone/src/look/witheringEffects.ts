/**
 * The effects of a dying land and of kingdoms that fall (`witheringLife.ts` and `fallen.ts` play them; a film may too, by name).
 *
 * The land: `wither-front` where the front stands, `wither-air` over what is long dead, `wither-leaves` under a tree as it dies,
 * `wither-crows` for the birds that go, `wither-hare` and `wither-deer` for what runs before it. A house: `house-smokes`, `house-burns`,
 * `house-dust` as it comes down (`house-splash` into the water), `ruin-smokes` after. All of a house's take how `wide`, `deep` and `high` it is
 */
import type { FxDef, FxParams, FxPart } from '@v12-engine/client'

/** Thick billows and tongues of fire, drawn for what burns here (`art/fire.py`): the shared ones are thin for a house */
const SMOKE = { texture: 'air/smoke.png', fallback: 'puff', flipbook: { columns: 2, rows: 2, upright: true, fps: 0, random: true } } as const
const FIRE = {
	texture: 'air/fire.png',
	fallback: 'puff',
	flipbook: { columns: 8, rows: 4, upright: true, fps: 21, random: true, loop: true },
	billboard: 'up',
	stretch: 0.66
} as const
const CROW = { texture: 'air/moth.png', fallback: 'leaf', flipbook: { columns: 4, rows: 1, fps: 13, random: true, loop: true } } as const

const softly = (most: number): [number, number][] => [
	[0, 0],
	[0.2, most],
	[0.7, most],
	[1, 0]
]
/** A house's size as knobs, and its body as a box to come out of */
const HOUSE = { wide: 5, deep: 4, high: 4.5 }
const num = (value: unknown) => value as number

/**
 * A fire at one place of a house, `at` in shares of how wide, high and deep it is, `tall` by how high the house is and `least` cells
 * more: a few pictures of one fire over each other that stay where they are, so that it burns out of the house and does not fly off it.
 * Its foot is to lie on something or behind it: within the roof, or on the ground
 */
const flames = (at: (p: FxParams) => [number, number, number], tall: number, least: number, rate: number): FxPart => ({
	when: (p) => p.flames !== false,
	offset: (p) => {
		const [x, y, z] = at(p)
		return [x * num(p.wide), y * num(p.high) + (tall * num(p.high) + least) * 0.42, z * num(p.deep)]
	},
	particles: {
		...FIRE,
		shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.13 * tall, at(p)[1] > 0 ? num(p.high) * 0.16 : 0, num(p.deep) * 0.1] }),
		direction: [0, 1, 0],
		rate,
		lifetime: [0.9, 1.6],
		speed: [0.2, 0.7],
		size: (p) => {
			const size = tall * num(p.high) + least
			return [
				[0, size * 0.6, size * 0.8],
				[0.35, size * 0.8, size * 1.12],
				[1, size * 0.75, size * 1.1]
			]
		},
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

/** Something that runs before the front, away along its own +z, over ground that is not flat for so far only: gone in a few seconds */
const runs = (src: string, scale: number, speed: number, leaps: number): FxDef => ({
	about: 'An animal that runs from the dying land',
	tags: ['nature', 'animals'],
	params: {},
	length: 4.5,
	parts: [
		{
			for: 4.5,
			path: (age) => [Math.sin(age * 2.1) * 0.5, Math.abs(Math.sin(age * leaps)) * 0.16, age * speed],
			// (a beast's front is its -y in Blender: +z here)
			model: { src, clip: 'move', loop: true, scale, fadeIn: 0.3, fade: 0.8 }
		}
	]
})

export const witheringEffects: Record<string, FxDef> = {
	'wither-front': {
		about: 'Where the land is dying now: sparks out of the cracks, crumbs of what was grass going up as ash, a low dark breath',
		tags: ['fire', 'ash', 'curse'],
		params: { radius: 5 },
		range: 80,
		parts: [
			{
				offset: [0, 0.1, 0],
				particles: {
					texture: 'fx/ember.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'ground', radius: num(p.radius) }),
					direction: [
						[-0.3, 1, -0.3],
						[0.3, 1, 0.3]
					],
					rate: (p) => num(p.radius) * 2.6,
					lifetime: [1.4, 3.4],
					speed: [0.3, 1.2],
					noise: { strength: 1, scale: 1.4 },
					size: [
						[0, 0.1, 0.2],
						[1, 0.03, 0.07]
					],
					color: [
						[0, '#ffd9a0'],
						[0.3, '#ff7a26'],
						[1, '#7a1606']
					],
					alpha: softly(1),
					wind: 0.5
				}
			},
			{
				offset: [0, 0.15, 0],
				particles: {
					texture: 'fx/dirt.png',
					fallback: 'splat',
					shape: (p) => ({ type: 'ground', radius: num(p.radius) }),
					direction: [
						[-0.4, 1, -0.4],
						[0.4, 1, 0.4]
					],
					rate: (p) => num(p.radius) * 2.2,
					lifetime: [2, 4.5],
					speed: [0.25, 0.9],
					noise: { strength: 0.8, scale: 2 },
					size: [[0, 0.08, 0.22]],
					color: [[0, '#2b2628', '#6d6148']],
					alpha: softly(0.9),
					angle: [0, 6.28],
					rotation: [-3, 3],
					blend: 'alpha',
					lit: true,
					wind: 1
				}
			},
			{
				offset: [0, 0.3, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'ground', radius: num(p.radius) }),
					rate: 1.3,
					lifetime: [3, 5],
					speed: [0.1, 0.35],
					size: [
						[0, 1.2, 2],
						[1, 3, 4.4]
					],
					color: '#2a2628',
					alpha: softly(0.42),
					rotation: [-0.1, 0.1],
					blend: 'alpha',
					lit: true,
					soft: 1,
					wind: 0.5
				}
			}
		]
	},
	'wither-air': {
		about: 'The air over land long dead: grey spores that hang and hardly sink, here and there one that glows',
		tags: ['ash', 'curse'],
		params: { radius: 9 },
		parts: [
			{
				offset: [0, 2.6, 0],
				particles: {
					texture: 'fx/dirt.png',
					fallback: 'splat',
					shape: (p) => ({ type: 'box', size: [num(p.radius) * 2, 5, num(p.radius) * 2] }),
					direction: [
						[-1, -0.4, -1],
						[1, 0.2, 1]
					],
					rate: 5,
					lifetime: [5, 9],
					speed: [0.05, 0.2],
					noise: { strength: 0.35, scale: 3 },
					size: [[0, 0.06, 0.14]],
					color: [[0, '#8e8a90', '#c9c0b8']],
					alpha: softly(0.6),
					angle: [0, 6.28],
					rotation: [-1, 1],
					blend: 'alpha',
					lit: true,
					wind: 0.5,
					prewarm: 6
				}
			}
		]
	},
	'wither-leaves': {
		about: 'A crown let go: its leaves all at once and then the last of them, brown and turning over',
		tags: ['nature', 'leaves'],
		params: { radius: 2, height: 4.5 },
		parts: [
			{
				offset: (p) => [0, num(p.height), 0],
				particles: {
					texture: 'leaf',
					shape: (p) => ({ type: 'sphere', radius: num(p.radius) }),
					direction: [
						[-0.5, -1, -0.5],
						[0.5, -0.6, 0.5]
					],
					bursts: [
						{ at: 0, count: 14 },
						{ at: 0.7, count: 12 },
						{ at: 1.6, count: 9 },
						{ at: 2.9, count: 6 },
						{ at: 4.4, count: 4 }
					],
					lifetime: (p) => [num(p.height) * 0.8, num(p.height) * 1.25],
					speed: [0.5, 1],
					noise: { strength: 0.7, scale: 1.8 },
					size: [[0, 0.13, 0.26]],
					color: [[0, '#7a5a2c', '#a8763a']],
					alpha: [
						[0, 0],
						[0.05, 1],
						[0.85, 1],
						[1, 0]
					],
					angle: [0, 6.28],
					rotation: [-4, 4],
					blend: 'alpha',
					lit: true,
					wind: 0.9
				}
			}
		]
	},
	'wither-crows': {
		about: 'Dark birds that go up out of the trees all at once and away',
		tags: ['nature', 'animals'],
		params: { count: 16 },
		parts: [
			{
				offset: [0, 3.2, 0],
				particles: {
					...CROW,
					shape: { type: 'sphere', radius: 2.6 },
					direction: [
						[-0.5, 0.5, 0.35],
						[0.5, 1, 1]
					],
					bursts: (p) => [
						{ at: 0, count: num(p.count) },
						{ at: 0.35, count: Math.round(num(p.count) / 2) }
					],
					lifetime: [3.5, 5.5],
					speed: [3.5, 6],
					noise: { strength: 1.1, scale: 1.2 },
					size: [[0, 0.34, 0.6]],
					color: '#17141a',
					alpha: softly(1),
					blend: 'alpha'
				}
			}
		]
	},
	'wither-hare': runs('harrowfell/hare.glb', 1.1, 4.6, 9),
	'wither-deer': runs('harrowfell/deer.glb', 1.1, 5.4, 6),

	'house-smokes': {
		about: 'A house that is about to burn: smoke out of its roof and its door',
		tags: ['fire', 'smoke', 'destruction'],
		params: HOUSE,
		range: 95,
		detail: { full: 55, far: 110, least: 0.4 },
		parts: [
			{
				offset: (p) => [0, num(p.high) * 0.6, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.7, num(p.high) * 0.4, num(p.deep) * 0.7] }),
					direction: [
						[-0.2, 1, -0.2],
						[0.2, 1, 0.2]
					],
					rate: 7,
					lifetime: [2.4, 4],
					speed: [1.2, 2.2],
					noise: 0.3,
					size: [
						[0, 0.8, 1.3],
						[1, 2.8, 4.2]
					],
					color: [
						[0, '#75695f'],
						[1, '#5a5556']
					],
					alpha: softly(0.65),
					angle: [0, 6.28],
					rotation: [-0.3, 0.3],
					blend: 'alpha',
					lit: true,
					wind: 0.4
				}
			}
		]
	},
	'house-burns': {
		about:
			'A house in flames: a great fire out of a hole in its roof, lesser ones at its other end, at the eaves and on the ground against its wall; its glow on the ground, sparks, black smoke before the flames and a thick leaning column of it',
		tags: ['fire', 'burning', 'destruction'],
		// (`side` 1 or -1: at which end the great fire is; `off` 0 to 1: how far out. No two houses of a street burn alike)
		params: { ...HOUSE, flames: true, side: 1, off: 0.5 },
		range: 120,
		detail: { full: 55, far: 130, least: 0.45 },
		priority: 2,
		parts: [
			{
				// the glow in the air round it all, that the eye takes for heat
				when: (p) => p.flames !== false,
				offset: (p) => [num(p.side) * 0.1 * num(p.wide), num(p.high) * 0.75, 0],
				particles: {
					texture: 'fx/glow.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.4, num(p.high) * 0.2, num(p.deep) * 0.3] }),
					direction: [0, 1, 0],
					rate: 4,
					lifetime: [0.6, 1.2],
					speed: [0.3, 0.8],
					size: (p) => [[0, num(p.high) * 1.3, num(p.high) * 2]],
					color: '#ff5a16',
					alpha: softly(0.17)
				}
			},
			{
				// and on the ground about it
				when: (p) => p.flames !== false,
				offset: (p) => [0, 0.3, num(p.deep) * 0.2],
				particles: {
					texture: 'fx/glow.png',
					fallback: 'dot',
					shape: { type: 'box', size: [1, 0, 1] },
					direction: [0, 1, 0],
					rate: 4,
					lifetime: [0.5, 1],
					speed: 0,
					size: (p) => [[0, num(p.wide) * 2 + num(p.high), num(p.wide) * 2.6 + num(p.high)]],
					color: '#d9752e',
					alpha: softly(0.09),
					billboard: 'flat'
				}
			},
			// the great one, out of the hole it made in the roof; one at the other end; one at the eaves, behind their edge; and one on the
			// ground against the wall. The first three stand within the house: whatever it is, its roof hides their feet
			flames((p) => [num(p.side) * (0.1 + 0.16 * num(p.off)), 0.56, 0.04], 1.15, 1.4, 5),
			flames((p) => [-num(p.side) * (0.22 + 0.1 * num(p.off)), 0.5, -0.08], 0.7, 1, 3.5),
			flames((p) => [-num(p.side) * (0.08 + 0.14 * num(p.off)), 0.42, 0.27], 0.55, 0.6, 3),
			flames((p) => [num(p.side) * (0.4 - 0.15 * num(p.off)), 0, 0.47], 0.42, 0.7, 3),
			{
				// the foot of the column: black, lit by the fire under it, and before its flames
				when: (p) => p.flames !== false,
				offset: (p) => [num(p.side) * 0.14 * num(p.wide), num(p.high) * 1.15, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.5, num(p.high) * 0.4, num(p.deep) * 0.4] }),
					direction: [
						[-0.16, 1, -0.16],
						[0.16, 1, 0.16]
					],
					rate: 8,
					lifetime: [1.8, 3],
					speed: [1.6, 2.7],
					noise: 0.35,
					size: [
						[0, 1.1, 1.8],
						[0.5, 2.6, 3.6],
						[1, 3.8, 5.2]
					],
					color: [
						[0, '#a8481a'],
						[0.22, '#54342a'],
						[0.6, '#373235']
					],
					alpha: [
						[0, 0],
						[0.2, 0.7],
						[0.6, 0.65],
						[1, 0]
					],
					angle: [-0.5, 0.5],
					rotation: [-0.3, 0.3],
					blend: 'alpha',
					front: 1.2,
					wind: 0.6
				}
			},
			{
				// and the column, that is seen from far over the land
				offset: (p) => [0, num(p.high) * 1.55, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.3, 0.8, num(p.deep) * 0.28] }),
					direction: [
						[-0.08, 1, -0.08],
						[0.08, 1, 0.08]
					],
					rate: 8,
					lifetime: [6.5, 9.5],
					speed: [2.3, 3],
					drag: 0.25,
					noise: 0.12,
					size: [
						[0, 1.7, 2.4],
						[0.4, 3.8, 5],
						[1, 7, 9.5]
					],
					color: [
						[0, '#5a5150'],
						[0.5, '#635e63'],
						[1, '#7d7a84']
					],
					alpha: [
						[0, 0],
						[0.12, 0.8],
						[0.5, 0.6],
						[1, 0]
					],
					angle: [-0.5, 0.5],
					rotation: [-0.12, 0.12],
					blend: 'alpha',
					lit: true,
					wind: 1.1
				}
			},
			{
				when: (p) => p.flames !== false,
				offset: (p) => [0, num(p.high) * 0.8, 0],
				particles: {
					texture: 'fx/ember.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.8, num(p.high) * 0.4, num(p.deep) * 0.8] }),
					direction: [
						[-0.35, 1, -0.35],
						[0.35, 1, 0.35]
					],
					rate: 14,
					lifetime: [1.6, 4],
					speed: [1.8, 4.2],
					noise: { strength: 1.6, scale: 1.5 },
					size: [[0, 0.05, 0.11]],
					color: [
						[0, '#ffe6b0'],
						[0.3, '#ff8226'],
						[1, '#8a1c06']
					],
					alpha: softly(1),
					wind: 1.3
				}
			}
		]
	},
	'house-dust': {
		about: 'What rises as a house comes down: a wall of dust that rolls out over the street, and sparks where it burned',
		tags: ['dust', 'destruction'],
		params: { ...HOUSE, sparks: true },
		range: 110,
		priority: 3,
		parts: [
			{
				offset: (p) => [0, num(p.high) * 0.15, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'box', size: [num(p.wide), num(p.high) * 0.4, num(p.deep)] }),
					direction: [
						[-1, 0.1, -1],
						[1, 0.6, 1]
					],
					bursts: (p) => {
						const many = Math.min(46, 12 + num(p.wide) * num(p.deep) * 0.6)
						return [
							{ at: 0.15, count: Math.round(many * 0.4) },
							{ at: 0.6, count: Math.round(many) },
							{ at: 1.1, count: Math.round(many * 0.5) }
						]
					},
					lifetime: [2.6, 5.5],
					speed: (p) => [0.8, 1.6 + num(p.high) * 0.35],
					drag: 0.75,
					size: (p) => [
						[0, 0.8, 1.4],
						[1, 2.6 + num(p.high) * 0.2, 4.4 + num(p.high) * 0.25]
					],
					color: [[0, '#67656a', '#7e7b82']],
					alpha: [
						[0, 0],
						[0.06, 0.7],
						[0.5, 0.42],
						[1, 0]
					],
					angle: [0, 6.28],
					rotation: [-0.4, 0.4],
					blend: 'alpha',
					lit: true,
					wind: 0.6,
					soft: 0.8
				}
			},
			{
				when: (p) => p.sparks !== false,
				offset: (p) => [0, num(p.high) * 0.4, 0],
				particles: {
					texture: 'fx/ember.png',
					fallback: 'dot',
					shape: (p) => ({ type: 'box', size: [num(p.wide), num(p.high) * 0.6, num(p.deep)] }),
					direction: [
						[-0.6, 0.6, -0.6],
						[0.6, 1, 0.6]
					],
					bursts: [
						{ at: 0.25, count: 34 },
						{ at: 0.7, count: 40 }
					],
					lifetime: [1.2, 3.4],
					speed: [2, 6],
					drag: 0.4,
					noise: { strength: 1.4, scale: 1.6 },
					size: [[0, 0.06, 0.15]],
					color: [
						[0, '#fff0c0'],
						[0.3, '#ff8a2a'],
						[1, '#8a1c06']
					],
					alpha: softly(1),
					wind: 0.8
				}
			}
		]
	},
	'house-splash': {
		about: 'A house that goes under: water thrown up round it, foam that spreads and is long gone after it',
		tags: ['water', 'destruction'],
		params: { ...HOUSE, wait: 0.2 },
		range: 110,
		priority: 3,
		parts: [
			{
				particles: {
					texture: 'soft',
					shape: (p) => ({ type: 'box', size: [num(p.wide), 0.3, num(p.deep)] }),
					direction: [
						[-0.45, 1, -0.45],
						[0.45, 1, 0.45]
					],
					bursts: (p) => [0, 0.35, 0.8, 1.4].map((after, i) => ({ at: num(p.wait) + after, count: 46 - i * 9 })),
					lifetime: [0.7, 1.5],
					speed: (p) => [2.5, 4 + num(p.high) * 0.7],
					gravity: 8,
					size: [
						[0, 0.1, 0.24],
						[1, 0.22, 0.5]
					],
					color: '#cfdde2',
					alpha: softly(0.75),
					blend: 'alpha',
					lit: true
				}
			},
			{
				offset: [0, 0.2, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 1.1, 0.2, num(p.deep) * 1.1] }),
					direction: [
						[-1, 0.12, -1],
						[1, 0.3, 1]
					],
					bursts: (p) => [0.1, 0.7, 1.5].map((after) => ({ at: num(p.wait) + after, count: 13 })),
					lifetime: [2, 4.2],
					speed: [0.6, 1.8],
					drag: 0.8,
					size: [
						[0, 0.6, 1.1],
						[1, 2.2, 3.4]
					],
					color: '#c3d0d6',
					alpha: softly(0.34),
					angle: [0, 6.28],
					blend: 'alpha',
					lit: true
				}
			}
		]
	},
	'ruin-smokes': {
		about: 'A ruin that still smokes, a low fire left somewhere in it',
		tags: ['smoke', 'destruction'],
		params: { ...HOUSE, fire: true },
		range: 80,
		parts: [
			{
				offset: [0, 0.5, 0],
				particles: {
					...SMOKE,
					shape: (p) => ({ type: 'box', size: [num(p.wide) * 0.6, 0.4, num(p.deep) * 0.6] }),
					direction: [0, 1, 0],
					rate: 4,
					lifetime: [4, 7],
					speed: [0.6, 1.1],
					noise: 0.35,
					size: [
						[0, 0.7, 1.1],
						[0.4, 2, 2.9],
						[1, 4.2, 5.6]
					],
					color: [
						[0, '#4b4543'],
						[1, '#77727a']
					],
					alpha: [
						[0, 0],
						[0.2, 0.42],
						[0.5, 0.24],
						[1, 0]
					],
					soft: 1,
					angle: [0, 6.28],
					rotation: [-0.25, 0.25],
					blend: 'alpha',
					lit: true,
					wind: 0.4
				}
			},
			{
				when: (p) => p.fire !== false,
				for: 26,
				offset: (p) => [num(p.wide) * 0.18, 0.35, num(p.deep) * -0.12],
				particles: {
					...FIRE,
					shape: { type: 'ground', radius: 0.6 },
					direction: [0, 1, 0],
					rate: 6,
					lifetime: [0.6, 1.1],
					speed: [0.2, 0.6],
					size: [
						[0, 0.5, 0.8],
						[0.4, 0.8, 1.3],
						[1, 0.5, 0.7]
					],
					color: [
						[0, [1.1, 0.85, 0.62, 1]],
						[1, [0.6, 0.3, 0.2, 1]]
					],
					alpha: softly(0.8),
					blend: 'alpha',
					wind: 0.3
				}
			}
		]
	}
}

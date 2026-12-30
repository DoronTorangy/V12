/**
 * What flies in the duel that a battle of the game has no room for: seen from two metres and at a tenth of its speed. Sparks that bounce, the rain
 * thrown off two blades, blood that goes the way the blade went, mud, breath in the cold, a sword on fire, eyes in the fog
 */
import type { FxDef, FxPart } from '@v12-engine/client'

const ANY: [number, number] = [0, Math.PI * 2]
const FADES: [number, number][] = [
	[0, 1],
	[0.7, 1],
	[1, 0]
]

/** The first moment of iron on iron: a star, and light on all that is near */
const struck = (star: string, light: string): FxPart[] => [
	{
		particles: {
			texture: 'flare',
			bursts: [{ at: 0, count: 2 }],
			lifetime: 0.11,
			speed: 0,
			angle: ANY,
			size: (p) => [0.5 * p.much, 1.5 * p.much],
			color: star
		}
	},
	{ for: 0.05, light: { color: light, intensity: (p) => 4 * p.much, range: (p) => 7 + 3 * p.much, fade: 0.16 } }
]

/** Sparks: long ones that fall in an arc, and a dust of them that hangs */
const sparks = (hot: string, cooling: string, share = 1): FxPart[] => [
	{
		particles: {
			texture: 'streak',
			shape: { type: 'sphere', radius: 0.05 },
			spread: 0.4,
			bursts: (p) => [{ at: 0, count: Math.round(46 * p.much * share) }],
			lifetime: [0.25, 0.9],
			speed: (p) => [2.5 * p.much, 10 * p.much],
			gravity: 11,
			drag: 0.25,
			billboard: 'stretched',
			stretch: [5, 11],
			size: [
				[0, 0.045, 0.1],
				[1, 0.02]
			],
			color: [
				[0, [3, 2.8, 2.3]],
				[0.3, hot],
				[1, cooling]
			],
			alpha: FADES
		}
	},
	{
		particles: {
			texture: 'dot',
			shape: { type: 'sphere', radius: 0.12 },
			bursts: (p) => [{ at: 0, count: Math.round(34 * p.much * share) }],
			lifetime: [0.7, 1.9],
			speed: [0.4, 3],
			gravity: 1.6,
			drag: 0.7,
			noise: { strength: 0.8, scale: 1 },
			size: [
				[0, 0.035, 0.07],
				[1, 0.012]
			],
			color: [hot, cooling],
			alpha: FADES
		}
	}
]

/** Water that was on something that stopped at once: a ring and a mist of it */
const thrownRain = (share = 1): FxPart[] => [
	{
		particles: {
			texture: 'drop',
			shape: { type: 'sphere', radius: 0.3, rim: true },
			bursts: (p) => [{ at: 0, count: Math.round(90 * p.much * share) }],
			lifetime: [0.3, 0.7],
			speed: (p) => [1.5 * p.much, 7 * p.much],
			gravity: 9,
			billboard: 'stretched',
			stretch: [1.6, 4],
			size: [
				[0, 0.02, 0.05],
				[1, 0.015]
			],
			color: '#8fa3b8',
			alpha: [
				[0, 0.75],
				[0.8, 0.5],
				[1, 0]
			],
			blend: 'alpha'
		}
	},
	{
		particles: {
			texture: 'puff',
			shape: { type: 'sphere', radius: 0.3 },
			bursts: (p) => [{ at: 0, count: Math.round(5 * p.much * share) }],
			lifetime: [0.5, 1],
			speed: [0.4, 1.6],
			drag: 0.8,
			angle: ANY,
			size: (p) => [0.5 * p.much, 1.9 * p.much],
			color: '#33404d',
			alpha: [0.1, 0],
			blend: 'alpha'
		}
	}
]

/** A blade through somebody: a sheet of drops the way it went (`rotation`), heavier ones that fall short, a mist, and what drips after */
const gout = (glow: boolean): FxPart[] => [
	{
		particles: {
			texture: 'drop',
			shape: { type: 'sphere', radius: 0.1 },
			direction: [
				[-0.34, 0.05, 0.5],
				[0.34, 0.95, 1.25]
			],
			bursts: (p) => [
				{ at: 0, count: Math.round(80 * p.much) },
				{ at: 0.05, count: Math.round(50 * p.much) }
			],
			lifetime: [0.45, 1.1],
			speed: (p) => [1.6 * p.much, 6.4 * p.much],
			gravity: 10,
			billboard: 'stretched',
			stretch: [1.3, 3.4],
			size: [
				[0, 0.035, 0.1],
				[1, 0.02, 0.05]
			],
			color: (p) => p.color,
			alpha: FADES,
			blend: 'alpha',
			lit: !glow
		}
	},
	{
		particles: {
			texture: 'splat',
			direction: [
				[-0.3, 0, 0.4],
				[0.3, 0.7, 1]
			],
			bursts: (p) => [{ at: 0, count: Math.round(5 * p.much) }],
			lifetime: [0.16, 0.36],
			speed: (p) => [0.8 * p.much, 3 * p.much],
			gravity: 4,
			angle: ANY,
			size: [
				[0, 0.06, 0.14],
				[1, 0.2, 0.42]
			],
			color: (p) => p.tint,
			alpha: [0.9, 0],
			erode: true,
			blend: 'alpha',
			lit: !glow
		}
	},
	{
		particles: {
			texture: 'puff',
			direction: [
				[-0.3, 0, 0.3],
				[0.3, 0.6, 1]
			],
			bursts: (p) => [{ at: 0, count: Math.round(4 * p.much) }],
			lifetime: [0.4, 0.9],
			speed: [0.6, 2.2],
			drag: 0.8,
			angle: ANY,
			size: [0.3, 1.1],
			color: (p) => p.tint,
			alpha: [0.34, 0],
			blend: 'alpha',
			lit: !glow
		}
	}
]

/** Mud and water thrown up by what falls or stamps */
const mud = (share = 1): FxPart[] => [
	{
		particles: {
			texture: 'drop',
			shape: { type: 'ring', radius: 0.25 },
			direction: [
				[-1, 0.5, -1],
				[1, 1.6, 1]
			],
			bursts: (p) => [{ at: 0, count: Math.round(56 * p.much * share) }],
			lifetime: [0.35, 0.8],
			speed: (p) => [1.4 * p.much, 4.6 * p.much],
			gravity: 11,
			billboard: 'stretched',
			stretch: [1.1, 2.2],
			size: [
				[0, 0.03, 0.09],
				[1, 0.03]
			],
			color: ['#5d5348', '#3a332c'],
			alpha: FADES,
			blend: 'alpha',
			lit: true
		}
	},
	{
		particles: {
			texture: 'splat',
			shape: { type: 'ring', radius: 0.3 },
			bursts: (p) => [{ at: 0, count: Math.round(5 * p.much * share) }],
			lifetime: [0.25, 0.5],
			speed: [0.4, 1.4],
			gravity: 3,
			angle: ANY,
			size: (p) => [0.3 * p.much, 0.95 * p.much],
			color: '#4a433b',
			alpha: [0.75, 0],
			erode: true,
			blend: 'alpha',
			lit: true
		}
	}
]

export const duelEffects = {
	'duel-clash': {
		about: 'Blade on blade, seen from near',
		tags: ['film'],
		params: { much: 1 },
		parts: [...struck('#fff0c8', '#ffd9a0'), ...sparks('#ffb347', '#a02a08'), ...thrownRain(0.7)]
	},
	'duel-clash-huge': {
		about: 'Two who throw their whole weight at each other: the rain itself is thrown back',
		tags: ['film'],
		params: { much: 1.6 },
		parts: [...struck('#fff6e0', '#ffe0b0'), ...sparks('#ffc25e', '#a02a08', 1.8), ...thrownRain(2.6)]
	},
	'duel-clash-fire': {
		about: 'The burning brand on the cleaver: coals and flame come off it',
		tags: ['film'],
		params: { much: 1.4 },
		parts: [
			...struck('#ffd9a0', '#ff7a1a'),
			...sparks('#ff8a24', '#7a1404', 1.7),
			...thrownRain(0.5),
			{
				particles: {
					texture: 'puff',
					shape: { type: 'sphere', radius: 0.15 },
					bursts: (p) => [{ at: 0, count: Math.round(9 * p.much) }],
					lifetime: [0.18, 0.42],
					speed: [0.8, 3.4],
					gravity: -3,
					drag: 0.6,
					angle: ANY,
					size: [
						[0, 0.2, 0.4],
						[1, 0.6, 1]
					],
					color: [
						[0, '#ffe2a0'],
						[0.35, '#ff7a1c'],
						[1, '#5a1002']
					],
					alpha: [0.8, 0]
				}
			}
		]
	},
	'duel-blood': {
		about: 'A blade through flesh: red, or the black of the dead',
		tags: ['film'],
		params: { much: 1, color: '#6d0408', tint: '#3a0204' },
		parts: gout(false)
	},
	'duel-blood-hot': {
		about: 'A blade through one of the kilns, whose blood is slag',
		tags: ['film'],
		params: { much: 1, color: '#ff5a10', tint: '#7a1a04' },
		parts: gout(true)
	},
	'duel-mud': { about: 'Somebody heavy comes down in the mud', tags: ['film'], params: { much: 1 }, parts: [...mud(), ...thrownRain(0.6)] },
	'duel-step': { about: 'A foot in the wet', tags: ['film'], params: { much: 0.5 }, parts: mud(0.5) },
	'duel-slide': {
		about: 'Heels, or a body, ploughing through the mud: for as long as it slides',
		tags: ['film'],
		loop: true,
		params: { much: 1 },
		parts: [
			{
				particles: {
					texture: 'drop',
					shape: { type: 'ring', radius: 0.25 },
					direction: [
						[-0.8, 0.4, -0.8],
						[0.8, 1.3, 0.8]
					],
					rate: (p) => 130 * p.much,
					lifetime: [0.25, 0.6],
					speed: [1, 3.6],
					gravity: 10,
					billboard: 'stretched',
					stretch: [1.1, 2.4],
					size: [
						[0, 0.03, 0.09],
						[1, 0.03]
					],
					color: ['#665c50', '#3a332c'],
					alpha: FADES,
					blend: 'alpha',
					lit: true
				}
			}
		]
	},
	'duel-breath': {
		about: 'Breath in the cold',
		tags: ['film'],
		params: { much: 1 },
		parts: [
			{
				for: 0.5,
				particles: {
					texture: 'puff',
					direction: [
						[-0.12, -0.12, 0.8],
						[0.12, 0.1, 1]
					],
					rate: 22,
					lifetime: [0.6, 1.2],
					speed: (p) => [0.4 * p.much, 0.9 * p.much],
					drag: 0.8,
					wind: 0.2,
					angle: ANY,
					size: (p) => [0.05 * p.much, 0.42 * p.much],
					color: '#4a5866',
					alpha: [
						[0, 0],
						[0.2, 0.11],
						[1, 0]
					],
					blend: 'alpha'
				}
			}
		]
	},
	'duel-brand': {
		about: 'Fire along a blade: played at some places of it, one beside the other',
		tags: ['film'],
		loop: true,
		params: { much: 1 },
		parts: [
			{
				particles: {
					texture: 'fx/flame.png',
					fallback: 'puff',
					flipbook: { columns: 3, rows: 2, fps: 0, random: true },
					shape: { type: 'sphere', radius: 0.13 },
					direction: [
						[-0.1, 0.8, -0.1],
						[0.1, 1, 0.1]
					],
					rate: (p) => 64 * p.much,
					lifetime: [0.2, 0.46],
					speed: [0.4, 1.5],
					angle: [Math.PI - 0.3, Math.PI + 0.3],
					size: (p) => [
						[0, 0.24 * p.much, 0.42 * p.much],
						[0.3, 0.34 * p.much, 0.66 * p.much],
						[1, 0.12]
					],
					color: [
						[0, [1.9, 1.45, 0.55]],
						[0.45, [1.6, 0.74, 0.1]],
						[1, '#a83408']
					],
					alpha: [
						[0, 0.9],
						[1, 0]
					]
				}
			},
			{
				particles: {
					texture: 'dot',
					shape: { type: 'sphere', radius: 0.08 },
					rate: (p) => 9 * p.much,
					lifetime: [0.5, 1.4],
					speed: [0.2, 1],
					gravity: -0.8,
					noise: { strength: 1.4, scale: 1 },
					wind: 0.4,
					size: [
						[0, 0.03, 0.07],
						[1, 0.01]
					],
					color: [[3, 1.4, 0.4], '#a02804'],
					alpha: FADES
				}
			}
		]
	},
	'duel-key': {
		about: 'The cold light a shot is lit with: from beside who it is of, over the rain',
		tags: ['film'],
		loop: true,
		params: { much: 1, range: 13, color: '#b9cdf2' },
		parts: [{ light: { color: (p) => p.color, intensity: (p) => 2 * p.much, range: (p) => p.range, fadeIn: 0, fade: 0 } }]
	},
	'duel-brand-light': {
		about: 'The light a burning blade throws',
		tags: ['film'],
		loop: true,
		params: { much: 1 },
		parts: [{ light: { color: '#ff8a34', intensity: (p) => 1.5 * p.much, range: 12, flicker: 0.35, fadeIn: 0.2, fade: 0.6 } }]
	},
	'duel-eyes': {
		about: 'Two eyes in the fog, before whoever has them can be seen',
		tags: ['film'],
		loop: true,
		params: { much: 1 },
		parts: [-0.12, 0.12].map((aside) => ({
			offset: [aside, 0, 0],
			particles: {
				texture: 'soft',
				rate: 7,
				lifetime: [0.4, 0.6],
				speed: 0,
				local: true,
				size: (p) => 0.2 * p.much,
				color: '#ff9a2a',
				alpha: [
					[0, 0],
					[0.4, 0.9],
					[1, 0]
				]
			}
		}))
	}
} satisfies Record<string, FxDef>

export type DuelEffect = keyof typeof duelEffects

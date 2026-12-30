/** What comes off them as they die: what they were made of, thrown out, then down as light as it is. Whoever flies has it twice: where it is struck, and where it comes down */
import type { FxDef, FxPart } from '@v12-engine/client'
import { amber, attacks, cold, dream, moon, motes, slag, storm, water } from './elements'
import {
	after,
	breaking,
	cloud,
	cracked,
	drifting,
	drops,
	fade,
	flames,
	flare,
	lit,
	type Palette,
	raised,
	shared,
	shock,
	sparks,
	splash
} from './parts'

/** Where a body comes down: dust off the ground, a shake for the big ones */
const lands = (size: number, at: number, dust = '#9a8768'): FxPart[] =>
	after(at, cloud(dust, Math.round(5 * size), 0.9 * size, 1.9 * size, 0.9), ...(size > 1.3 ? [{ shake: 0.09 * size }] : []))
const DUSK = '#8a86a0'
/** The light of them let go of: it hangs over the body, then goes up */
const leaving = (of: Palette, count: number, time: number, at = 0.5): FxPart => ({
	at,
	for: 1.2,
	offset: [0, 0.25, 0],
	particles: {
		...shared('flare', 'flare'),
		shape: { type: 'box', size: [1, 0.2, 1] },
		direction: [0, 1, 0],
		rate: count / 1.2,
		lifetime: [time * 0.5, time],
		speed: [0.3, 1.1],
		size: [
			[0, 0],
			[0.2, 0.08, 0.2],
			[1, 0]
		],
		noise: 0.6,
		color: [
			[0, of.heart],
			[0.4, of.light],
			[1, fade(of.deep, 0)]
		]
	}
})
/** Dust off a moth's wings: a cloud of it that shines as it sinks */
const wingdust = (of: Palette, count: number, wide: number): FxPart[] => [
	{
		offset: [0, 0.7, 0],
		particles: {
			texture: 'dot',
			shape: { type: 'sphere', radius: wide },
			bursts: [{ at: 0, count }],
			lifetime: [1, 2.8],
			speed: [0.1, 1.2],
			gravity: 0.35,
			drag: 0.8,
			noise: 0.8,
			wind: 0.4,
			size: [
				[0, 0.03, 0.07],
				[1, 0.01]
			],
			color: [
				[0, of.heart],
				[0.4, of.light],
				[1, fade(of.deep, 0)]
			]
		}
	},
	cloud(of.deep, 3, 1.6 * wide, 0.5, 1.6, {
		alpha: [
			[0, 0.5],
			[1, 0]
		]
	})
]
/** Embers let out of something that was hot inside */
const embers = (count: number): FxPart[] => raised(0.6, sparks(slag, { count, speed: 6, size: 0.15, life: 1 }), cloud('#4a403c', 3, 1.1, 0.8, 1.6))
const wet = (count: number, speed: number, high = 0.6): FxPart[] => raised(high, drops(water, { count, speed, size: 0.24 }))
/** What they were made of goes back to smoke, and the light in it goes out */
const smokes = (count: number, size: number, high = 0.7): FxPart[] =>
	raised(
		high,
		cloud(['#3a303f', '#17121b'], count, size, 1.6, 2, {
			gravity: -0.7,
			alpha: [
				[0, 0.85],
				[0.5, 0.6],
				[1, 0]
			]
		}),
		sparks(amber, { count: count * 3, speed: 4, size: 0.14, life: 1 })
	)
const kindle: Palette = { deep: '#8a2f10', body: '#e8772a', light: '#ffc46a', heart: '#fff2d8' }

export const deaths = {
	'dies-salt': { parts: [...breaking('shard', ['#e8d9c0', '#3f9a94'], 8, 0.15, { speed: 3.4 }), ...wet(10, 3), ...lands(0.8, 0.55)] },
	'dies-crab': { parts: [...breaking('shard', ['#c8583a', '#f0b48a', '#7a2c24'], 20, 0.24), ...wet(18, 4.5), ...lands(1.4, 0.6)] },
	'dies-tortoise': {
		parts: [
			...breaking('shard', ['#5a6a58', '#b8a888', '#2f3f42'], 26, 0.36, { speed: 6, high: 1.2 }),
			...breaking('splinter', ['#7a5a3a'], 10, 0.5, { at: 0.5, high: 1.4 }),
			...wet(26, 6, 1),
			...lands(2, 0.75)
		]
	},
	'dies-conch': {
		parts: [
			flare(water, 1.8),
			...breaking('shard', ['#f0dcc8', '#d88a8a', '#fff4ea'], 26, 0.32, { speed: 7 }),
			...breaking('splinter', ['#8a6a46', '#5c432c'], 16, 0.45),
			...lands(1.7, 0.1)
		]
	},
	'dies-ray': { parts: [...drifting('scrap', ['#4f8fa8', '#cfe6ea'], 9, 0.22, { high: 0.1, wide: 0.7, life: 2 }), ...wet(26, 4, 0)] },
	'lands-ray': { parts: [splash(water, 3, 1.2, 0.5), ...wet(16, 5, 0.15), ...lands(1.1, 0, '#c8d8dc')] },
	'dies-arm': {
		parts: [
			splash(water, 5, 1.6, 0.6),
			...wet(30, 7, 0.4),
			shock(water, 2, 0.5, { solid: true, picture: 'ripplering' }),
			cloud('#1c1838', 5, 1.4, 1.6, 1.3)
		]
	},
	'dies-kiln': {
		parts: [...breaking('shard', ['#b8623c', '#5c3428'], 12, 0.19, { speed: 4 }), ...embers(14), leaving(slag, 16, 1.4), ...lands(0.8, 0.55)]
	},
	'dies-bag': {
		parts: [
			flare(slag, 2.2),
			flames(slag, 0.7, 16, 1.2),
			...drifting('scrap', ['#c8925a', '#7a4a34', '#3a2a26'], 18, 0.42, { high: 1.1, wide: 0.7, speed: 5, life: 2.6 }),
			...embers(34),
			lit(slag.body, 1.4, 6, 0.4)
		]
	},
	'lands-bag': { parts: [...attacks['blast-pour'].parts, ...breaking('shard', ['#8a4a34', '#3a2a26'], 16, 0.26, { high: 0.2 })] },
	'dies-engine': { parts: [...breaking('splinter', ['#8a6440', '#5a4028', '#a88458'], 26, 0.6, { speed: 6 }), ...embers(20), ...lands(1.7, 0.15)] },
	'dies-jar': {
		parts: [
			flare({ ...slag, body: '#a8c8ff' }, 2),
			...breaking('shard', ['#f7f4ee', '#3a66d8', '#e8b04a', '#ffffff'], 40, 0.34, { high: 0.8, speed: 7 }),
			...embers(24),
			...lands(1.6, 0.4)
		]
	},
	lastfire: {
		parts: [
			flare(slag, 4.4, 0.16),
			shock(slag, 3, 0.45),
			...after(0.05, flames(slag, 1.6, 26, 1.8, 0.9), cloud('#3f3431', 12, 2.4, 5, 2)),
			sparks(slag, { count: 40, speed: 12, size: 0.2, life: 1 }),
			...cracked(2.6, 8, slag),
			...breaking('shard', ['#6a3a2a', '#c8683a', '#2c2220'], 26, 0.34, { speed: 8 }),
			lit(slag.body, 2, 9, 0.6),
			{ shake: 0.3 }
		]
	},
	'dies-wain': {
		parts: [
			...breaking('splinter', ['#b08a5a', '#6a4a30', '#d0b080'], 30, 0.62, { speed: 6.5 }),
			...drifting('scrap', ['#e8d8b0'], 5, 0.4, { high: 1.1 }),
			...lands(1.7, 0.15)
		]
	},
	'dies-wind': { parts: [...drifting('plume', ['#e6d6b8', '#a8764a'], 6, 0.22, { high: 0.9 }), ...lands(0.9, 0.55)] },
	'dies-vulture': {
		parts: [
			...drifting('plume', ['#8a5a34', '#4a3022', '#e8dcc4'], 26, 0.32, { high: 0.9, wide: 0.5 }),
			...drifting('plume', ['#8a5a34'], 6, 0.26, { at: 0.55, high: 0.25, speed: 2 }),
			...lands(1.2, 0.55)
		]
	},
	'dies-ram': {
		parts: [
			...drifting('scrap', ['#e8dcc6', '#c0ac8c'], 16, 0.26, { high: 1, wide: 0.7, speed: 2.4, life: 2.4 }),
			...raised(1, sparks(storm, { count: 22, speed: 6, size: 0.16 })),
			...lands(2, 0.7)
		]
	},
	'dies-roc': {
		parts: [
			flare(storm, 1.6),
			sparks(storm, { count: 18, speed: 7, size: 0.15 }),
			...drifting('plume', ['#3f5a78', '#22303f', '#e8dcb8'], 34, 0.42, { high: 0.2, wide: 0.7, speed: 4, life: 4.4 })
		]
	},
	'falls-roc': { parts: drifting('plume', ['#3f5a78', '#e8dcb8'], 10, 0.36, { high: 0.3, wide: 0.5, speed: 1.4, life: 3.6 }) },
	'lands-roc': { parts: [...drifting('plume', ['#3f5a78', '#22303f'], 14, 0.38, { high: 0.25, wide: 0.6, speed: 3, life: 3 }), ...lands(1.6, 0)] },
	'dies-moth': {
		parts: [
			...drifting('scrap', ['#8a7ab0', '#d8ccf0'], 5, 0.17, { high: 0.9 }),
			...wingdust(moon, 30, 0.45),
			leaving(moon, 22, 1.8),
			...lands(0.7, 0.55, DUSK)
		]
	},
	'dies-dancer': {
		parts: [
			...drifting('scrap', ['#f08a2a', '#2a1a1a', '#ffc46a'], 15, 0.26, { high: 1, wide: 0.6 }),
			...wingdust(kindle, 44, 0.6),
			leaving(moon, 22, 1.8),
			...lands(0.7, 0.55, DUSK)
		]
	},
	'dies-palewing': {
		parts: [
			flare(moon, 2, 0.2),
			...drifting('scrap', ['#f0f4e8', '#b8e0a8', '#cbb8f0'], 26, 0.32, { high: 1.1, wide: 0.7, life: 4.4 }),
			...wingdust(moon, 80, 0.8),
			leaving(moon, 40, 2.4),
			...lands(1, 0.6, DUSK)
		]
	},
	'dies-lullwing': {
		parts: [
			...drifting('scrap', ['#c88ad8', '#5a3a7a', '#ffd0ec'], 24, 0.4, { high: 0.2, wide: 0.8, speed: 3, life: 4.2 }),
			...raised(-0.6, ...wingdust(dream, 90, 0.9))
		]
	},
	'falls-lullwing': { parts: wingdust(dream, 40, 0.5) },
	'lands-lullwing': { parts: [...wingdust(dream, 50, 0.7), leaving(dream, 34, 2.2, 0.2), ...lands(1, 0, DUSK)] },
	'dies-spore': {
		parts: [
			...breaking('shard', ['#7a5a8a', '#c8a8c8'], 14, 0.26),
			cloud(['#d89ae0', '#9a6ab8'], 9, 1.8, 1.4, 2.4),
			motes(dream, 40, 0.22, 3, 2),
			...lands(1.6, 0.6, DUSK)
		]
	},
	'dies-stag': {
		parts: [
			...drifting('scrap', ['#3a3454', '#7ab088', '#241f38'], 20, 0.3, { high: 1.1, wide: 0.8 }),
			...wingdust(moon, 60, 0.9),
			leaving(moon, 44, 2.6),
			...lands(1.8, 0.7, DUSK)
		]
	},
	'dies-brood': {
		parts: [
			...drifting('scrap', ['#f6f2ff', '#7a4aa0', '#e84a6a'], 20, 0.26, { high: 0.8, wide: 0.7 }),
			...wingdust(moon, 50, 0.8),
			...lands(1.6, 0.6, DUSK)
		]
	},
	'dies-mirror': {
		parts: [
			flare(dream, 2.4, 0.2),
			...breaking('shard', ['#ffffff', '#c8d8ff', '#e8b0d8'], 34, 0.36, { high: 1.2, speed: 6 }),
			...drifting('scrap', ['#a83a4a', '#e0a878'], 14, 0.3, { high: 1.1, life: 3.6 }),
			leaving(moon, 34, 2.2),
			...lands(1, 0.6, DUSK)
		]
	},
	'dies-dread': {
		parts: [
			...smokes(5, 1),
			...breaking('shard', ['#b9ab93', '#4d4349'], 8, 0.17, { speed: 3.4 }),
			leaving(amber, 12, 1.2, 0.2),
			...lands(0.8, 0.55, '#4a3f45')
		]
	},
	'dies-skinwing': {
		parts: [...smokes(5, 1.1, 0), ...drifting('scrap', ['#5a4650', '#2a222e'], 14, 0.42, { high: 0.1, wide: 0.8, speed: 4, life: 2.6 })]
	},
	'lands-skinwing': { parts: [...smokes(4, 1.1, 0.2), ...lands(1.2, 0, '#4a3f45')] },
	'dies-goreram': {
		parts: [
			...smokes(7, 1.4),
			...breaking('splinter', ['#d9ccb6', '#4d4349', '#8a7862'], 24, 0.5, { speed: 6 }),
			leaving(amber, 18, 1.4),
			...lands(1.9, 0.6, '#4a3f45')
		]
	},
	'dies-dreadhulk': {
		parts: [
			...smokes(10, 1.8, 1),
			...breaking('shard', ['#2c2a33', '#b9b6bd', '#4d4349'], 26, 0.36, { speed: 6, high: 1.2 }),
			...after(0.6, ...cracked(2, 5, amber)),
			leaving(amber, 34, 2),
			...lands(2.1, 0.7, '#4a3f45')
		]
	},
	/** All of its mouths at once, and then none */
	'dies-painchoir': {
		parts: [
			flare(amber, 2.6, 0.2),
			...[0, 0.12, 0.24].flatMap((at) => after(at, shock(amber, 2.4, 0.5, { broad: 0.2 }))),
			...smokes(9, 1.5, 1),
			...drifting('scrap', ['#6b5c72', '#2a222e'], 16, 0.34, { high: 1.2, speed: 5 }),
			...lands(1.2, 0.6, '#4a3f45')
		]
	},
	/** The great ones do not lie down: the cold fire behind them goes in, and they fall to ash round it */
	'dies-great': {
		parts: [
			flare(cold, 3.4, 0.2),
			flames(cold, 0.8, 22, 1.5, 1.3),
			...smokes(12, 1.9, 1),
			...breaking('shard', ['#2c2a33', '#b9b6bd'], 24, 0.34, { speed: 6, high: 1.3 }),
			...after(0.5, shock(cold, 3.6, 0.7, { broad: 0.2 }), ...cracked(2.2, 7, cold)),
			leaving(cold, 46, 2.6),
			leaving(amber, 20, 1.6),
			...lands(1.9, 0.7, '#4a3f45')
		]
	}
} satisfies Record<string, FxDef>

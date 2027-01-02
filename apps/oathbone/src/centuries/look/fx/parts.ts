/**
 * What the effects of The Red Centuries are put together from: the folk's parts (`packages/folk/src/effects/parts.ts`), and over them what this mode
 * needs: blows and waves as wide as the area they hit, what flies, what closes round somebody, and what a hand says of it. Each part is a few numbers
 * and a palette. Sizes in cells, times in seconds. What is
 * played on somebody is made for one 2.2 high and drawn as large as they are (a hero is about 4); what is on the ground is always as large as it says. The pictures are `art/centuries/spell_pictures.py`'s
 */
import type { FxBand, FxColor, FxCurve, FxDef, FxPart, Gradient, ParticleDef } from '@v12-engine/client'
import { after, breaking, cloud, drifting, fade, flare, hot, own, type Palette, raised, ribbon, shared, shock, sparks, tail } from 'folk/fx/parts'

export * from 'folk/fx/parts'
export { abyss, amber, bile, cold, dream, moon, slag, steel, storm, water } from 'folk/fx/elements'

/** A picture of this mode's own (`public/textures/centuries/fx`) */
export const mine = (name: string) => ({ texture: `centuries/fx/${name}.png`, fallback: 'soft' }) as const

/** Bits that come off a body are drawn so many cells nearer to the camera: inside it nobody would see them */
export const BEFORE = 1.4
/** How high the breast of a hero is, for what goes off there and is not played on them */
export const BREAST = 1.9

/** There at once, held, gone */
export const HELD: FxCurve = [
	[0, 0],
	[0.06, 1],
	[0.6, 0.9],
	[1, 0]
]
/** Eaten late, then all at once */
export const TORN: FxCurve = [
	[0, 0],
	[0.45, 0.06],
	[0.75, 0.45],
	[1, 1]
]
/** From its hottest to its darkest, over a part's life */
export const cooling = (of: Palette): Gradient => [
	[0, hot(of.heart, 1.8)],
	[0.3, hot(of.light, 1.5)],
	[1, hot(of.body, 1.3)]
]

/** So high, and its particles drawn before the body they go off at */
export const before = (high: number, ...parts: FxPart[]): FxPart[] =>
	raised(high, ...parts).map((part) => ('particles' in part ? { ...part, particles: { ...part.particles, front: BEFORE * 1.5 } } : part))

// ---- blows

/** The head of a fan: a wave of something that runs out from the caster to `length`, `angle` wide, and lies down there. The area hit, to the cell */
export const fan = (of: Palette, length: number, angle: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...own('shockwave'),
		ground: true,
		from: [
			[0, 0.1],
			[0.35, length * 0.42],
			[1, length * 0.62]
		],
		to: [
			[0, length * 0.25],
			[0.3, length * 0.88],
			[0.55, length],
			[1, length]
		],
		arc: angle,
		ends: 0.06,
		repeat: [Math.max(1, Math.round(length * angle * 0.3)), 1],
		color: cooling(of),
		far: [
			[0, '#ffffff'],
			[0.4, of.light],
			[1, of.body]
		],
		erode: TORN,
		...more
	}
})
/**
 * A great blow swung round through a fan, from the one side to the other: the edge going round, and the crescent it leaves. `high` off the ground,
 * `way` 1 from the caster's left
 */
export const sweep = (of: Palette, length: number, angle: number, time = 0.34, { high = 0.9, way = 1, inner = 0.45 } = {}): FxPart[] => {
	const swing = time * 0.55
	// (the edge stays inside the fan: what it goes through is what is left of it)
	const wide = Math.min(angle * 0.4, 1.3)
	const goes = way * (angle - wide)
	return [
		{
			offset: [0, high, 0],
			for: swing,
			band: {
				...own('slash'),
				from: length * inner * 0.8,
				to: length,
				arc: [
					[0, 0.3],
					[1, wide]
				],
				turn: -goes / 2,
				spin: goes / swing,
				ends: way > 0 ? [0.7, 0.02] : [0.02, 0.7],
				color: of.light,
				far: '#ffffff',
				fade: 0.02
			}
		},
		{
			at: swing * 0.45,
			offset: [0, high - 0.06, 0],
			for: time,
			band: {
				...own('slash'),
				from: [
					[0, length * inner],
					[1, length * (inner + 0.2)]
				],
				to: length,
				arc: angle,
				narrow: 0.8,
				ends: 0.05,
				color: cooling(of),
				far: [
					[0, of.heart],
					[0.5, of.light],
					[1, of.body]
				],
				erode: [
					[0, 0],
					[0.25, 0.08],
					[1, 1]
				]
			}
		}
	]
}
/** A stab: a blade of light `length` long that is there at once, and the line it leaves on the ground, as wide as it hits (`width` out on either side) */
export const stab = (of: Palette, length: number, width: number, time = 0.28, high = 1): FxPart[] => [
	{
		offset: [0, high, 0],
		for: time,
		band: {
			shape: 'along',
			facing: 'camera',
			...mine('thrust'),
			from: [
				[0, -0.4],
				[0.4, 0.2],
				[1, length * 0.55]
			],
			to: [
				[0, length * 0.5],
				[0.22, length],
				[1, length * 1.02]
			],
			width: [
				[0, width * 3],
				[0.25, width * 5],
				[1, width * 1.4]
			],
			color: [
				[0, hot(of.heart, 1.5)],
				[0.4, hot(of.light, 1.5)],
				[1, hot(of.body, 1.4)]
			],
			alpha: [
				[0, 1],
				[0.55, 0.9],
				[1, 0]
			]
		}
	},
	{
		offset: [0, high, 0],
		for: time * 0.7,
		band: {
			shape: 'along',
			facing: 'camera',
			...mine('aim_line'),
			from: [
				[0, 0],
				[1, length * 0.5]
			],
			to: [
				[0, length * 0.6],
				[0.2, length]
			],
			width: [width * 1.6, width * 0.6],
			color: hot(of.heart, 1.8),
			ends: [0.5, 0.06],
			alpha: [
				[0, 1],
				[0.6, 1],
				[1, 0]
			]
		}
	},
	{
		for: time * 1.7,
		band: {
			shape: 'along',
			...mine('thrust'),
			ground: true,
			from: 0.2,
			to: [
				[0, length * 0.6],
				[0.2, length]
			],
			width: width * 2.4,
			color: [of.light, of.body],
			alpha: [
				[0, 0.8],
				[1, 0]
			]
		}
	}
]
/** Three gouges torn through the air or the ground before whoever claws */
export const clawed = (of: Palette, size: number, time = 0.3, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		facing: 'camera',
		...mine('claws'),
		from: -size,
		to: [
			[0, -size * 0.2],
			[0.25, size]
		],
		width: size * 1.7,
		color: cooling(of),
		erode: [
			[0, 0],
			[0.35, 0.05],
			[1, 1]
		],
		...more
	}
})
/** Somebody is struck: a star, bits off them, a ring that snaps open towards who looks. At their feet; it goes off at their breast */
export const impact = (of: Palette, size = 1, high = 1.1): FxPart[] =>
	raised(high, flare(of, 1.7 * size, 0.14), sparks(of, { count: Math.round(12 * size), speed: 7 * size, size: 0.15 * size, life: 0.45 }), {
		for: 0.2,
		band: {
			shape: 'along',
			facing: 'camera',
			texture: 'ring',
			from: [-0.2 * size, -1.1 * size],
			to: [0.2 * size, 1.1 * size],
			width: [0.4 * size, 2.2 * size],
			color: of.light,
			alpha: [0.8, 0]
		}
	})
/** The same by an edge: two cuts across one another, drawn before whoever is struck, and what flies off them */
export const slashed = (of: Palette, size = 1, high = 1.1): FxPart[] => {
	const cut = (angle: number): FxPart => ({
		particles: {
			...mine('cut'),
			bursts: [{ at: 0, count: 1 }],
			lifetime: 0.24,
			speed: 0,
			angle: [angle - 0.1, angle + 0.1],
			size: [
				[0, size * 2.2],
				[0.3, size * 3.6],
				[1, size * 4]
			],
			color: cooling(of),
			alpha: [
				[0, 1],
				[0.5, 1],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE * 1.5
		}
	})
	return before(
		high,
		cut(0.7),
		...after(0.07, cut(2.5)),
		flare(of, 1.5 * size, 0.14),
		sparks(of, { count: Math.round(14 * size), speed: 8 * size, size: 0.2 * size, life: 0.45 })
	)
}
/** The ground takes a great blow: dust thrown out of it, and a second, slower ring of it */
export const dusted = (color: string, radius: number, count = 8): FxPart[] => [
	cloud(color, count, radius * 0.5, radius * 1.5, 1.1),
	...after(0.04, shock({ deep: color, body: color, light: color, heart: '#ffffff' }, radius * 1.05, 0.6, { solid: true, broad: 0.35 }))
]

// ---- what goes along the ground

/** Something that runs along a path as wide as it hits (`width` out on either side), and is gone behind itself */
export const surge = (of: Palette, length: number, width: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		...own('tail'),
		ground: true,
		from: [
			[0, 0],
			[0.3, 0],
			[1, length * 0.8]
		],
		to: [
			[0, length * 0.2],
			[0.4, length],
			[1, length]
		],
		width: width * 2.2,
		color: cooling(of),
		alpha: [
			[0, 1],
			[0.6, 0.9],
			[1, 0]
		],
		...more
	}
})
/** A furrow the same path leaves in the ground */
export const furrowed = (length: number, width: number, time = 3): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		...own('furrow'),
		ground: true,
		from: 0.3,
		to: [
			[0, length * 0.4],
			[0.06, length]
		],
		width: width * 2,
		color: '#ffffffb0',
		ends: [0.12, 0.12],
		fade: 1
	}
})

// ---- between two

/** Light from a hand to whoever it is on (the style's `tie`): its glare, and the white of it */
export const beam = (of: Palette, wide: number, time: number): FxPart[] =>
	(
		[
			[1, of.body, 0.8],
			[0.4, of.heart, 1]
		] as const
	).map(([share, color, alpha]) => ({
		for: time,
		band: {
			shape: 'along',
			facing: 'camera',
			toward: true,
			...mine('aim_line'),
			width: [
				[0, wide * share * 0.6],
				[0.15, wide * share * 2],
				[1, wide * share * 0.4]
			],
			color,
			alpha: [
				[0, alpha],
				[0.6, alpha * 0.8],
				[1, 0]
			]
		}
	}))
/** What ties one to another for as long as it holds: a rope, a chain, a thread (`rope`, `chain`, `silk`) */
export const tied = (picture: 'rope' | 'chain' | 'silk', color: FxColor, wide: number, more: Partial<FxBand> = {}): FxPart => ({
	band: {
		shape: 'along',
		facing: 'camera',
		toward: true,
		...own(picture),
		width: wide,
		every: wide * (picture === 'silk' ? 3 : 1.4),
		bulge: -0.25,
		color,
		lit: picture !== 'silk',
		fadeIn: 0.08,
		fade: 0.2,
		...more
	}
})

// ---- what flies

export interface Flying {
	/** What falls off it, and how many a second */
	bits?: Partial<ParticleDef>
	rate?: number
	/** A model in the place of its heart (`folk/<name>.glb`), and how large */
	model?: [string, number]
	tumble?: number
	light?: boolean
	/** How long its tail is, to its size */
	long?: number
}
/** Something let fly: its heart, the glow about it, a torn tail, a thread of light behind it, bits that fall off it, and its light */
export const missile = (of: Palette, size: number, { bits, rate = 26, model, tumble, light = true, long = 5 }: Flying = {}): FxDef => ({
	loop: true,
	parts: [
		{
			particles: {
				...shared('glow', 'soft'),
				rate: 24,
				lifetime: 0.14,
				speed: 0,
				size: size * 3,
				color: fade(of.body, 0.6),
				blend: 'alpha',
				local: true
			}
		},
		...(model
			? [{ model: { src: `folk/${model[0]}.glb`, turn: 0, scale: model[1], ...(tumble && { tumble }) } }]
			: [
					{
						particles: {
							...shared('flare', 'flare'),
							rate: 36,
							lifetime: 0.1,
							speed: 0,
							size: [[0, size * 1.6, size * 2.2]],
							angle: [0, 6.28],
							color: of.heart,
							alpha: 1,
							blend: 'alpha',
							local: true
						}
					} satisfies FxPart
				]),
		tail(of, size * long, size * 2.1),
		ribbon(of.body, size * 0.9, 0.34),
		ribbon(of.heart, size * 0.3, 0.2),
		{
			particles: {
				...shared('ember', 'spark'),
				shape: { type: 'sphere', radius: size * 0.35 },
				rate,
				lifetime: [0.25, 0.6],
				speed: [0.2, 1],
				size: [
					[0, size * 0.25, size * 0.5],
					[1, 0]
				],
				color: [
					[0, of.heart],
					[0.4, of.light],
					[1, fade(of.deep, 0)]
				],
				blend: 'alpha',
				...bits
			}
		},
		...(light ? [{ light: { color: of.body, intensity: 0.45, range: 4, fade: 0.2 } }] : [])
	] as FxPart[]
})

// ---- what hangs in the air

/** Small lights that burst off a spot and hang there: dust of a moth, embers, the light off ink (`up`: under 0 they sink) */
export const motes = (of: Palette, count: number, size = 0.2, { speed = 2.4, time = 1, wide = 0.3, up = 0.3 } = {}): FxPart => ({
	particles: {
		...shared('flare', 'flare'),
		shape: { type: 'sphere', radius: wide },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.4, time],
		speed: [speed * 0.2, speed],
		velocity: [
			[0, 1],
			[0.25, 0.3],
			[1, 0.1]
		],
		noise: 0.9,
		gravity: -up,
		size: [
			[0, size * 0.5, size],
			[0.6, size * 0.4, size * 0.8],
			[1, 0]
		],
		color: [
			[0, of.heart],
			[0.3, of.light],
			[1, fade(of.deep, 0)]
		],
		blend: 'alpha'
	}
})
/** The same coming off something for as long as it lasts: so many a second */
export const moting = (of: Palette, rate: number, size = 0.18, { radius = 0.45, high = 1.4, up = 0.9 } = {}): FxPart => ({
	offset: [0, 0.3, 0],
	particles: {
		...shared('flare', 'flare'),
		shape: { type: 'cylinder', radius, height: high },
		direction: [0, up < 0 ? -1 : 1, 0],
		rate,
		lifetime: [0.5, 1],
		speed: [Math.abs(up) * 0.5, Math.abs(up)],
		noise: 0.5,
		size: [
			[0, 0],
			[0.25, size * 0.6, size],
			[1, 0]
		],
		color: [
			[0, of.heart],
			[0.5, of.light],
			[1, fade(of.body, 0)]
		],
		blend: 'alpha',
		front: BEFORE
	}
})
export const feathers = (colors: readonly string[], count: number, size = 0.4, options?: Parameters<typeof drifting>[4]): FxPart[] =>
	drifting('plume', colors, count, size, options)
export const shards = (colors: readonly string[], count: number, size = 0.35, options?: Parameters<typeof breaking>[4]): FxPart[] =>
	breaking('shard', colors, count, size, options)

// ---- what closes round somebody

/** A skin of something all round them, from their feet to over their head. `picture`: `film`, `glaze`, `veil`, or one of the folk's with `own` */
export const dome = (of: Palette, picture: Pick<FxBand, 'texture' | 'fallback'> = mine('film'), more: Partial<FxBand> = {}): FxPart => ({
	offset: [0, 0.05, 0],
	band: {
		...picture,
		from: 0.95,
		to: 0.12,
		rise: 2.35,
		bulge: 0.55,
		repeat: [2, 1],
		spin: 0.25,
		color: hot(of.body, 1.4),
		far: hot(of.light, 1.3),
		alpha: 0.6,
		fadeIn: 0.12,
		fade: 0.2,
		...more
	}
})
/** The moment it closes: a flash of it past its size */
export const closes = (of: Palette, time = 0.35): FxPart => ({
	for: time,
	offset: [0, 0.05, 0],
	band: {
		...mine('film'),
		from: [
			[0, 1.6],
			[0.4, 1],
			[1, 1.05]
		],
		to: 0.12,
		rise: [
			[0, 3],
			[0.4, 2.4],
			[1, 2.5]
		],
		bulge: 0.55,
		repeat: [2, 1],
		color: hot(of.light, 1.8),
		alpha: [
			[0, 0],
			[0.35, 1],
			[1, 0]
		]
	}
})
/** The moment it breaks: the skin thrown outward in pieces, and what it was made of */
export const breaks = (of: Palette, pieces: readonly string[] = [of.light, of.body], count = 14): FxPart[] => [
	{
		for: 0.3,
		offset: [0, 0.05, 0],
		band: {
			...own('goldseams'),
			from: [0.95, 1.7],
			to: [0.12, 0.6],
			rise: [2.3, 2.9],
			bulge: 0.6,
			repeat: [3, 1],
			color: of.heart,
			far: of.light,
			erode: [
				[0, 0],
				[1, 1]
			]
		}
	},
	...shards(pieces, count, 0.3, { high: 1.1, speed: 5, wide: 0.7 })
]

// ---- what a hand says of somebody

/** A sign over the head that stays there, breathing (`sign` of the folk's comes and goes) */
export const over = (picture: Pick<ParticleDef, 'texture' | 'fallback'>, color: FxColor, size = 0.6, high = 2.75): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...picture,
		rate: 2,
		bursts: [{ at: 0, count: 1 }],
		lifetime: 0.95,
		speed: 0,
		size: [
			[0, size * 0.75],
			[0.25, size * 1.05],
			[0.6, size],
			[1, size * 0.9]
		],
		color,
		alpha: [
			[0, 0],
			[0.25, 1],
			[0.7, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE,
		local: true
	}
})
/** Arrowheads going up or sinking all round them: quicker, slower, stronger */
export const arrows = (up: boolean, color: FxColor, rate = 5): FxPart => ({
	offset: [0, up ? 0.3 : 1.7, 0],
	particles: {
		...mine(up ? 'sign_haste' : 'sign_slow'),
		shape: { type: 'ring', radius: 0.7 },
		direction: [0, up ? 1 : -1, 0],
		rate,
		lifetime: [0.6, 0.9],
		speed: [1, 1.5],
		size: [
			[0, 0.3],
			[0.3, 0.55],
			[1, 0.42]
		],
		color,
		alpha: [
			[0, 0],
			[0.25, 1],
			[1, 0]
		],
		blend: 'alpha',
		front: BEFORE,
		local: true
	}
})
/** Light that comes back into somebody: round their feet, up along them, and small crosses that rise */
export const mends = (of: Palette, count = 8): FxPart[] => [
	{
		for: 0.7,
		band: {
			...own('beams'),
			from: 0.85,
			to: 0.75,
			rise: [
				[0, 0.4],
				[0.35, 2.3],
				[1, 2.6]
			],
			repeat: [2, 1],
			spin: 1.2,
			color: of.light,
			alpha: [
				[0, 0],
				[0.2, 0.9],
				[1, 0]
			]
		}
	},
	shock(of, 1.3, 0.45),
	{
		offset: [0, 0.5, 0],
		particles: {
			texture: 'plus',
			shape: { type: 'cylinder', radius: 0.55, height: 0.9 },
			direction: [0, 1, 0],
			bursts: [
				{ at: 0, count: Math.ceil(count / 2) },
				{ at: 0.15, count: Math.floor(count / 2) }
			],
			lifetime: [0.6, 1],
			speed: [0.8, 1.6],
			size: [
				[0, 0],
				[0.2, 0.2, 0.32],
				[1, 0.08]
			],
			color: [of.heart, of.light],
			alpha: [
				[0, 1],
				[0.7, 1],
				[1, 0]
			],
			blend: 'alpha',
			front: BEFORE
		}
	}
]
/** Light lying round the feet: a soft ring and what it throws on the ground in it */
export const halo = (of: Palette, radius = 0.95, strength = 1.4): FxPart[] => [
	{
		band: {
			...mine('aim_line'),
			ground: true,
			from: radius - 0.22,
			to: radius + 0.22,
			color: hot(of.light, strength),
			fadeIn: 0.12,
			fade: 0.3
		}
	},
	{ band: { ...mine('aim_fill'), ground: true, from: 0, to: radius, color: hot(of.body, strength), alpha: 0.2, fadeIn: 0.12, fade: 0.3 } }
]
/** Beams that stand round them, low */
export const beams = (of: Palette, high: number, radius = 0.95): FxPart => ({
	band: {
		...own('beams'),
		from: radius,
		to: radius * 1.12,
		rise: high,
		repeat: [3, 1],
		spin: 0.9,
		color: hot(of.light, 1.5),
		far: hot(of.body, 1.3),
		alpha: 0.85,
		fadeIn: 0.15,
		fade: 0.3
	}
})
/** A light in who has become stronger: it lies round their feet, stands up round them and rises off them */
export const stronger = (of: Palette, rate = 10): FxPart[] => [...halo(of), beams(of, 1), moting(of, rate, 0.3, { radius: 0.7, high: 1.6, up: 1.3 })]

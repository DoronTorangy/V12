/**
 * What the effects of the folk are put together from: each a part of one (`FxPart`) by a plain name, a few numbers and a
 * palette. Sizes in cells, times in seconds. The pictures are `art/spells.py`'s and `art/bits.py`'s, the shared art's `fx/`
 */
import type { FxBand, FxColor, FxCurve, FxDef, FxPart, Gradient, ParticleDef, PartTiming } from '@v12-engine/client'

type Rgb = [number, number, number]
export const hex = (color: string): Rgb => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16) / 255) as Rgb
export const fade = (color: string, alpha: number): [number, number, number, number] => [...hex(color), alpha]

/** A colour that shines by itself, so many times as bright: what burns, laid over the ground and not added to it, keeps its colour there */
export const hot = (color: string, times = 1.7): Rgb => hex(color).map((part) => part * times) as Rgb

/** The four values of one stuff: its dark body, its colour, its light edge and its near-white core */
export interface Palette {
	deep: string
	body: string
	light: string
	heart: string
}

/** A picture of the folk's own (`public/textures/folk`), and a page of several, read the right way up */
export const own = (name: string) => ({ texture: `folk/${name}.png`, fallback: 'soft' }) as const
const page = (name: string, columns: number, rows: number) => ({ ...own(name), flipbook: { columns, rows, upright: true } }) as const
/** Any one of a page's pictures, for each */
const anyOf = (name: string, columns: number, rows: number) =>
	({ ...own(name), flipbook: { columns, rows, upright: true, fps: 0, random: true } }) as const
export const shared = (name: string, fallback: ParticleDef['fallback']) => ({ texture: `fx/${name}.png`, fallback })
/** The flames of the shared picture point down: turned over, they burn upwards */
const FLAME = { ...shared('flame', 'puff'), flipbook: { columns: 3, rows: 2, fps: 0, random: true }, angle: [Math.PI - 0.3, Math.PI + 0.3] } as const
export const ANY_WAY: [number, number] = [0, Math.PI * 2]

// ---- when and where

/** Parts put off by so many seconds, or lifted by so many cells */
export const after = (seconds: number, ...parts: FxPart[]): FxPart[] => parts.map((part) => ({ ...part, at: (part.at ?? 0) + seconds }))
export const raised = (high: number, ...parts: FxPart[]): FxPart[] =>
	parts.map((part) => {
		const [x, y, z] = typeof part.offset === 'function' ? [0, 0, 0] : (part.offset ?? [0, 0, 0])
		return { ...part, offset: [x, y + high, z] }
	})

// ---- curves

/** Out fast, past where it ends, and back to it: how what has a weight opens */
export const thrownOpen = (size: number, past = 1.06): FxCurve => [
	[0, size * 0.2],
	[0.18, size * 0.8],
	[0.4, size * past],
	[1, size]
]
/** Up quickly, held, gone unevenly */
const HELD: FxCurve = [
	[0, 0],
	[0.08, 1],
	[0.6, 0.85],
	[0.8, 0.4],
	[1, 0]
]
/** Eaten away late, then all at once */
const EATEN: FxCurve = [
	[0, 0],
	[0.35, 0.08],
	[0.7, 0.45],
	[1, 1]
]

// ---- light

/** The first two or three frames of a blow: a star of light, then its colour */
export const flare = (of: Palette, size: number, time = 0.13): FxPart => ({
	particles: {
		...own('burst'),
		bursts: [{ at: 0, count: 1 }],
		lifetime: time,
		speed: 0,
		angle: ANY_WAY,
		size: [
			[0, size * 0.5],
			[0.25, size],
			[1, size * 0.7]
		],
		color: [
			[0, hot(of.heart, 2)],
			[0.45, hot(of.light, 1.6)],
			[1, hot(of.body)]
		],
		alpha: [
			[0, 1],
			[0.5, 0.9],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** A burst of powder or slag: a ball of fire that swells and is smoke in the end, and smaller ones that break from it */
export const fireball = (size: number, time = 0.6): FxPart[] => {
	const ball: ParticleDef = {
		...page('fireball', 4, 2),
		speed: 0,
		angle: [-0.4, 0.4],
		color: [
			[0, [2.4, 2.2, 2]],
			[0.35, [1.5, 1.4, 1.3]],
			[1, [1, 1, 1]]
		],
		blend: 'alpha'
	}
	return [
		{
			particles: {
				...ball,
				bursts: [{ at: 0, count: 1 }],
				lifetime: time,
				direction: [0, 1, 0],
				speed: 0.6,
				size: [
					[0, size * 0.7],
					[0.3, size],
					[1, size * 1.15]
				]
			}
		},
		{
			at: 0.03,
			particles: {
				...ball,
				shape: { type: 'hemisphere', radius: size * 0.15 },
				bursts: [{ at: 0, count: 4 }],
				lifetime: [time * 0.6, time * 0.95],
				speed: [size * 0.7, size * 1.2],
				velocity: [
					[0, 1],
					[0.5, 0.2],
					[1, 0]
				],
				size: [
					[0, size * 0.2],
					[0.4, size * 0.45, size * 0.6],
					[1, size * 0.5]
				]
			}
		}
	]
}
/**
 * How much of its light, its reach and its time a flash has of what its effect asks for. In a fight many are lit at once and their light
 * adds up: with all of it a crowd is one orange, and nobody sees whose is whose
 */
const FLASH = { strength: 0.5, range: 0.85, time: 0.65 }
/** Light it throws on the ground and on whoever is near */
export const lit = (color: string, strength: number, range: number, time: number): FxPart => ({
	for: time * FLASH.time * 0.3,
	light: { color, intensity: strength * FLASH.strength, range: range * FLASH.range, fade: time * FLASH.time * 0.7 }
})
/** What burns on the ground for a while: a low light, for the ground it lies on more than for who stands in it */
export const glows = (color: string, strength: number, range: number, flicker = 0.3): FxPart => ({
	light: { color, intensity: strength * 0.45, range: range * 0.85, fade: 0.3, flicker }
})
/** A shaft of light, or anything else painted along, from the ground up */
export const shaft = (of: Palette, wide: number, high: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		facing: 'camera',
		texture: 'soft',
		repeat: [0.5, 1],
		to: 0.01,
		rise: high,
		width: [
			[0, wide * 0.3],
			[0.12, wide * 1.15],
			[0.3, wide],
			[1, wide * 0.25]
		],
		ends: [0, 0.5],
		color: [
			[0, of.heart],
			[0.3, of.light],
			[1, of.body]
		],
		alpha: [
			[0, 1],
			[0.4, 0.8],
			[1, 0]
		],
		...more
	}
})
/** A bolt's own two bands, one on the other: the glare about it in its colour, and the white of it. There, gone, there again */
export const bolt = (of: Palette, wide: number, time: number, way: Partial<FxBand>): FxPart[] => {
	const forked: Partial<FxBand> = {
		shape: 'along',
		facing: 'camera',
		...own('lightning'),
		flipbook: { columns: 2, rows: 2, fps: 24, loop: true },
		...way
	}
	return [
		{
			for: time,
			band: {
				...forked,
				width: wide * 1.25,
				color: hot(of.body, 1.5),
				alpha: [
					[0, 1],
					[0.3, 0.6],
					[0.45, 1],
					[0.7, 0.8],
					[1, 0]
				]
			}
		},
		{
			for: time * 0.8,
			band: {
				...forked,
				width: wide,
				color: [
					[0, hot(of.heart, 2.2)],
					[1, hot(of.light, 1.6)]
				],
				alpha: [
					[0, 1],
					[0.35, 0.5],
					[0.5, 1],
					[1, 0]
				]
			}
		}
	]
}
/** Lightning from the sky down to the spot */
export const lightning = (of: Palette, high: number, wide = 2.6, time = 0.3): FxPart[] => [
	shaft(of, wide * 0.5, high, time * 0.7, {
		to: 0.6,
		alpha: [
			[0, 0.5],
			[1, 0]
		]
	}),
	...bolt(of, wide, time, { to: 0.6, rise: high })
]

// ---- on the ground

export interface ShockOptions {
	/** A stuff the sun lights: water, dust, ink */
	solid?: boolean
	/** How broad its band is, as a share of its radius */
	broad?: number
	picture?: string
	/** Where it starts from, as a share of its radius: 0 its middle, over 1 it closes in */
	from?: number
}
/** A ring that races out over the ground, and tears */
export const shock = (
	of: Palette,
	radius: number,
	time: number,
	{ solid, broad = 0.5, picture = 'shockwave', from = 0.1 }: ShockOptions = {}
): FxPart => {
	const opened = (share: number): FxCurve => [
		[0, radius * from * share],
		[0.2, radius * 0.62 * share],
		[0.5, radius * 0.92 * share],
		[1, radius * share]
	]
	return {
		for: time,
		band: {
			...own(picture),
			ground: true,
			from: opened(1 - broad),
			to: opened(1),
			repeat: [Math.max(1, Math.round(radius * 1.2)), 1],
			color: [
				[0, of.heart],
				[0.25, of.light],
				[1, of.body]
			],
			far: [
				[0, '#ffffff'],
				[0.4, of.light],
				[1, of.body]
			],
			erode: EATEN,
			// (never added to the ground: gold over grass would be lime)
			lit: solid
		}
	}
}
/** How far it truly reaches: a thin edge that stays for as long as it says */
export const reach = (color: FxColor, radius: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...own('shockwave'),
		ground: true,
		from: radius * 0.86,
		to: radius,
		repeat: [Math.max(2, Math.round(radius * 1.5)), 1],
		color,
		alpha: HELD,
		...more
	}
})
/** The same edge round ground that something is on, for as long as it is */
export const edge = (color: FxColor, radius: number, more: Partial<FxBand> = {}): FxPart => ({
	band: {
		...own('shockwave'),
		ground: true,
		from: radius * 0.86,
		to: radius,
		repeat: [Math.max(2, Math.round(radius * 1.5)), 1],
		spin: 0.15,
		color,
		fadeIn: 0.2,
		fade: 0.5,
		...more
	}
})
/** A dark or shining patch as wide as it says, for as long as the effect goes on */
export const pooled = (color: FxColor, radius: number, more: Partial<FxBand> = {}): FxPart => ({
	band: {
		shape: 'along',
		...own('pool'),
		ground: true,
		from: -radius * 1.1,
		to: radius * 1.1,
		width: radius * 2.2,
		color,
		spin: 0.08,
		fadeIn: 0.25,
		fade: 0.8,
		...more
	}
})
/** A picture lying on the ground, turned the way the effect is: it opens past its size, holds, and is eaten away */
export const stamp = (picture: string, color: Gradient, radius: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		shape: 'along',
		...own(picture),
		ground: true,
		from: thrownOpen(-radius),
		to: thrownOpen(radius),
		width: thrownOpen(radius * 2),
		color,
		alpha: HELD,
		erode: [
			[0, 0],
			[0.55, 0],
			[1, 0.9]
		],
		...more
	}
})
/** Ground broken open, and for as long as it is hot, what shines out of it */
export const cracked = (size: number, time: number, from?: Palette): FxPart[] => [
	{ decal: { ...own('cracks'), size: size * 2, color: '#ffffffa0', time, fade: time * 0.4, turn: 0.4 } },
	...(from
		? [
				stamp(
					'molten',
					[
						[0, hot(from.heart)],
						[0.2, hot(from.light)],
						[0.6, hot(from.body)],
						[1, from.deep]
					],
					size,
					time * 0.55,
					{
						turn: 0.4,
						from: -size,
						to: size,
						width: size * 2,
						alpha: [
							[0, 1],
							[0.6, 0.9],
							[1, 0]
						],
						erode: [
							[0, 0],
							[0.3, 0.12],
							[1, 1]
						]
					}
				)
			]
		: [])
]
/** A dark wet, burnt or inked patch */
export const stained = (color: string, size: number, time: number): FxPart => ({
	decal: { ...shared('scorch', 'stain'), size: size * 2, color, time, fade: time * 0.5 }
})

// ---- standing up round it

/** A wall of something all the way round: flames, a crest of water, beams of light. It leaps up past its height and falls */
export const ringWall = (picture: string, of: Palette, radius: number, high: number, time: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...own(picture),
		from: [
			[0, radius * 0.6],
			[0.3, radius * 0.86],
			[1, radius * 0.92]
		],
		to: [
			[0, radius * 0.7],
			[0.3, radius],
			[1, radius * 1.04]
		],
		rise: [
			[0, high * 0.1],
			[0.2, high * 1.12],
			[0.45, high],
			[1, high * 0.3]
		],
		repeat: [Math.max(2, Math.round((radius * 5) / Math.max(1, high))), 1],
		color: [
			[0, of.heart],
			[0.3, of.light],
			[1, of.body]
		],
		far: [
			[0, of.light],
			[0.3, of.body],
			[1, of.deep]
		],
		erode: EATEN,
		...more
	}
})
/** A band that burns: white hot at its foot, its own colour at its tips */
export const burningUp = (of: Palette): Partial<FxBand> => ({
	...page('flames', 4, 2),
	flipbook: { columns: 4, rows: 2, upright: true, fps: 14, loop: true },
	color: hot(of.light),
	far: hot(of.body)
})
/** Flames in a ring: as a wall, its frames burning */
export const fireRing = (of: Palette, radius: number, high: number, time: number, more: Partial<FxBand> = {}): FxPart =>
	ringWall('flames', of, radius, high, time, { ...burningUp(of), ...more })
/** Wind going round, seen by what it carries */
export const gust = (color: string, radius: number, high: number, time: number, spin: number, more: Partial<FxBand> = {}): FxPart => ({
	for: time,
	band: {
		...own('wind'),
		from: radius * 0.8,
		to: radius,
		rise: high,
		repeat: [2, 1],
		spin,
		color,
		alpha: HELD,
		erode: [
			[0, 0.3],
			[0.3, 0],
			[0.6, 0.1],
			[1, 0.9]
		],
		...more
	}
})

// ---- blows

export interface CrescentOptions {
	arc?: number
	/** Turned about the up axis, tipped down in front, rolled to a side */
	turn?: number
	tip?: number
	roll?: number
	broad?: number
	time?: number
}
/** The crescent an edge leaves in the air: there at once, gone in shreds from its beginning on */
export const crescent = (
	of: Palette,
	radius: number,
	{ arc = 2.6, turn = 0, tip = 0, roll = 0, broad = 0.55, time = 0.26 }: CrescentOptions = {}
): FxPart => ({
	for: time,
	band: {
		...own('slash'),
		from: [
			[0, radius * (1 - broad) * 0.9],
			[1, radius * (1 - broad * 0.6)]
		],
		to: [
			[0, radius * 0.92],
			[0.3, radius],
			[1, radius * 1.05]
		],
		arc: [
			[0, arc * 0.45],
			[0.25, arc],
			[1, arc]
		],
		narrow: 1,
		turn,
		tip,
		roll,
		color: [
			[0, of.heart],
			[0.35, of.light],
			[1, of.body]
		],
		far: [
			[0, '#ffffff'],
			[0.4, of.light],
			[1, of.body]
		],
		erode: [
			[0, 0],
			[0.3, 0.05],
			[1, 1]
		]
	}
})

// ---- matter

export interface Thrown {
	count: number
	speed: number
	size: number
	life?: number
	/** From how wide a patch */
	wide?: number
	/** One way rather than all: between two directions, turned with the effect */
	way?: ParticleDef['direction']
}
const from = ({ wide = 0.15, way }: Thrown): Pick<ParticleDef, 'shape' | 'direction'> =>
	way ? { shape: { type: 'box', size: [wide * 2, wide, wide * 2] }, direction: way } : { shape: { type: 'hemisphere', radius: wide } }
/** Drops of water, each with a body and a light in it */
export const drops = (of: Palette, thrown: Thrown): FxPart => ({
	particles: {
		...own('drop'),
		...from(thrown),
		bursts: [{ at: 0, count: thrown.count }],
		lifetime: [(thrown.life ?? 0.8) * 0.45, thrown.life ?? 0.8],
		speed: [thrown.speed * 0.3, thrown.speed],
		gravity: 13,
		billboard: 'stretched',
		stretch: [1.4, 2.6],
		size: [
			[0, thrown.size * 0.4, thrown.size],
			[0.8, thrown.size * 0.3, thrown.size * 0.8],
			[1, 0]
		],
		color: [
			[0, of.heart],
			[0.3, of.light, of.body],
			[1, of.body]
		],
		alpha: [
			[0, 1],
			[0.85, 1],
			[1, 0]
		],
		blend: 'alpha'
	}
})
/** Sheets of water that leap up, open and fall apart */
export const splash = (of: Palette, count: number, size: number, wide = 0.3, time = 0.6): FxPart => ({
	offset: [0, size * 0.42, 0],
	particles: {
		...page('splash', 4, 2),
		shape: { type: 'cylinder', radius: wide, height: 0.05 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.75, time],
		speed: 0,
		billboard: 'up',
		size: [
			[0, size * 0.6, size * 0.85],
			[0.4, size * 0.8, size * 1.1],
			[1, size * 0.85, size * 1.15]
		],
		stretch: [-1.2, 1.2],
		color: [
			[0, of.heart],
			[0.5, of.light],
			[1, of.body]
		],
		alpha: [
			[0, 1],
			[0.6, 0.85],
			[1, 0]
		],
		erode: true,
		blend: 'alpha',
		lit: true
	}
})
/** Hot or bright bits, drawn out by their speed */
export const sparks = (of: Palette, thrown: Thrown, gravity = 8): FxPart => ({
	particles: {
		...shared('ember', 'spark'),
		...from(thrown),
		bursts: [{ at: 0, count: thrown.count }],
		lifetime: [(thrown.life ?? 0.6) * 0.35, thrown.life ?? 0.6],
		speed: [thrown.speed * 0.25, thrown.speed],
		drag: 0.4,
		gravity,
		billboard: 'stretched',
		stretch: [2, 5],
		size: [
			[0, thrown.size * 0.5, thrown.size],
			[1, 0]
		],
		color: [
			[0, hot(of.heart, 1.3)],
			[0.3, hot(of.light, 1.4)],
			[0.7, hot(of.body, 1.4)],
			[1, fade(of.deep, 0)]
		],
		blend: 'alpha'
	}
})
/** Dust, smoke, spray: clouds with a lit and a dark side that open, hang and break up */
export const cloud = (color: Gradient, count: number, size: number, speed: number, time = 1.1, more: Partial<ParticleDef> = {}): FxPart => ({
	offset: [0, size * 0.18, 0],
	particles: {
		...anyOf('billow', 2, 2),
		shape: { type: 'ring', radius: size * 0.25 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.55, time],
		speed: [speed * 0.35, speed],
		velocity: [
			[0, 1],
			[0.2, 0.4],
			[1, 0.08]
		],
		size: [
			[0, size * 0.5, size * 0.8],
			[0.3, size, size * 1.4],
			[1, size * 1.4, size * 2]
		],
		angle: ANY_WAY,
		rotation: [
			[0, -1.2, 1.2],
			[1, -0.2, 0.2]
		],
		color,
		alpha: [
			[0, 0.7],
			[0.3, 0.55],
			[0.7, 0.22],
			[1, 0]
		],
		blend: 'alpha',
		lit: true,
		gravity: -0.25,
		wind: 0.3,
		...more
	}
})
/** The same, coming off something for as long as it lasts: so many a second */
export const clouding = (color: Gradient, rate: number, size: number, speed: number, time = 1, more: Partial<ParticleDef> = {}): FxPart =>
	cloud(color, 0, size, speed, time, { bursts: undefined, rate, shape: 'point', ...more })
/** Embers and flames off what burns */
export const flames = (of: Palette, radius: number, count: number, size: number, time = 0.7, more: Partial<ParticleDef> = {}): FxPart => ({
	particles: {
		...FLAME,
		shape: { type: 'cylinder', radius, height: 0.1 },
		direction: [0, 1, 0],
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.5, time],
		speed: [0.8, 2.4],
		size: [
			[0, size * 0.4],
			[0.25, size * 0.8, size * 1.1],
			[1, size * 0.15]
		],
		color: [
			[0, hot(of.heart, 1.3)],
			[0.2, hot(of.light)],
			[0.6, hot(of.body)],
			[1, fade(of.deep, 0)]
		],
		blend: 'alpha',
		...more
	}
})
/** Lights that come up out of the ground all over a circle, and wander */
export const rising = (of: Palette, radius: number, count: number, time: number, size = 0.24): FxPart => ({
	particles: {
		...shared('flare', 'flare'),
		shape: { type: 'cylinder', radius, height: 0.2 },
		direction: [0, 1, 0],
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.4, time],
		speed: [0.5, 2.4],
		velocity: [
			[0, 1],
			[1, 0.35]
		],
		noise: 0.6,
		size: [
			[0, 0],
			[0.15, size * 0.5, size],
			[1, 0]
		],
		color: [
			[0, of.heart],
			[0.5, of.light],
			[1, fade(of.body, 0)]
		],
		blend: 'alpha'
	}
})
/** What gathers in a hand is drawn before the sleeves and the body round it: so many cells nearer to the camera */
const IN_FRONT = 1.4

/** What is drawn in to a hand or a spot before it goes off */
export const gather = (of: Palette, radius: number, rate: number, size = 0.16): FxPart => ({
	for: (p) => p.time * 0.8,
	particles: {
		...shared('ember', 'spark'),
		shape: { type: 'sphere', radius, rim: true },
		rate,
		lifetime: [0.16, 0.26],
		speed: [-radius * 4.4, -radius * 3.2],
		billboard: 'stretched',
		stretch: [2, 4],
		size: [
			[0, size * 0.3],
			[1, size]
		],
		color: [
			[0, fade(of.body, 0)],
			[0.4, of.light],
			[1, of.heart]
		],
		alpha: 1,
		blend: 'alpha',
		front: IN_FRONT,
		local: true
	}
})
/** The light that grows where it gathers */
export const kindled = (of: Palette, size: number): FxPart => ({
	for: (p) => p.time,
	particles: {
		...shared('flare', 'flare'),
		bursts: [{ at: 0, count: 1 }],
		lifetime: 0.5,
		speed: 0,
		rotation: 4,
		size: [
			[0, 0],
			[0.7, size],
			[0.92, size * 1.5],
			[1, 0]
		],
		color: [
			[0, of.body],
			[0.7, of.light],
			[1, of.heart]
		],
		alpha: 1,
		blend: 'alpha',
		front: IN_FRONT,
		local: true
	}
})

/** What a caster has in each hand while a great one gathers: a light that swells, and sparks that fall off it as the hand goes */
export const inHand = (of: Palette, size = 0.9): FxDef => ({
	parts: [
		{
			for: (p) => p.time,
			particles: {
				...shared('glow', 'soft'),
				rate: 30,
				lifetime: [0.14, 0.22],
				speed: 0,
				size: [size * 1.2, size * 1.6],
				color: of.body,
				alpha: [
					[0, 0],
					[0.4, 0.55],
					[1, 0]
				],
				blend: 'alpha',
				front: IN_FRONT,
				local: true
			}
		},
		{
			for: (p) => p.time,
			particles: {
				...shared('flare', 'flare'),
				rate: 22,
				lifetime: [0.1, 0.18],
				speed: 0,
				angle: ANY_WAY,
				size: [
					[0, size * 1.4, size * 2.2],
					[1, size]
				],
				color: [of.heart, of.light],
				blend: 'alpha',
				front: IN_FRONT,
				local: true
			}
		},
		{
			for: (p) => p.time,
			particles: {
				...shared('ember', 'spark'),
				shape: { type: 'sphere', radius: size * 0.25 },
				rate: 44,
				lifetime: [0.3, 0.6],
				speed: [0.3, 1],
				gravity: 1.2,
				size: [
					[0, size * 0.22, size * 0.4],
					[1, 0]
				],
				color: [of.light, of.body],
				blend: 'alpha',
				front: IN_FRONT
			}
		}
	]
})

// ---- what flies

/** The tail of a thing that flies: broad and torn at its head, a point at its end */
export const tail = (of: Palette, long: number, wide: number, more: Partial<FxBand> = {}): FxPart => ({
	band: {
		shape: 'along',
		facing: 'camera',
		...own('tail'),
		from: -long,
		to: wide * 0.3,
		width: wide,
		color: of.light,
		fadeIn: 0.08,
		fade: 0.12,
		...more
	}
})
export const ribbon = (color: string, wide: number, time: number, alpha = 0.85): FxPart => ({
	trail: { color: fade(color, alpha), width: wide, time, soft: true, blend: 'alpha', taper: true }
})

// ---- things that come off things (`art/bits.py`: four to a sheet)

export type Bit = 'plume' | 'shard' | 'scrap' | 'splinter' | 'confetti'
const sheet = (name: Bit) =>
	name === 'confetti'
		? ({ ...anyOf('confetti', 2, 2), blend: 'alpha', lit: true } as const)
		: ({ ...own(name), fallback: 'dot', flipbook: { columns: 4, rows: 1, fps: 0, random: true }, blend: 'alpha', lit: true } as const)
/** Things that float: they burst off, stop in the air and sway down, turning. One system a colour */
export const drifting = (
	name: 'plume' | 'scrap' | 'confetti',
	colors: readonly string[],
	count: number,
	size: number,
	options: { at?: number; high?: number; wide?: number; speed?: number; life?: number } = {}
): FxPart[] => {
	const { at = 0, high = 0.8, wide = 0.45, speed = 3.2, life = 3.4 } = options
	return colors.map((color) => ({
		at,
		offset: [0, high, 0],
		particles: {
			...sheet(name),
			shape: { type: 'sphere', radius: wide },
			bursts: [{ at: 0, count: Math.ceil(count / colors.length) }],
			lifetime: [life * 0.55, life],
			speed: [speed * 0.25, speed],
			// (off fast, then only their weight)
			velocity: [
				[0, 1],
				[0.12, 0.28],
				[0.3, 0.1],
				[1, 0.06]
			],
			gravity: name === 'plume' ? 0.55 : 0.4,
			noise: { strength: 0.9, scale: 1.4 },
			wind: 0.5,
			size: [
				[0, size * 0.55, size],
				[1, size * 0.55, size]
			],
			angle: ANY_WAY,
			rotation: [
				[0, -5, 5],
				[0.25, -1.6, 1.6],
				[1, -0.7, 0.7]
			],
			color,
			alpha: [
				[0, 1],
				[0.8, 1],
				[1, 0]
			]
		}
	}))
}
/** Things with a weight: thrown up, down again at once, tumbling. One system a colour */
export const breaking = (
	name: 'shard' | 'splinter',
	colors: readonly string[],
	count: number,
	size: number,
	options: { at?: number; high?: number; speed?: number; wide?: number } = {}
): FxPart[] => {
	const { at = 0, high = 0.7, speed = 5, wide = 0.35 } = options
	return colors.map((color) => ({
		at,
		offset: [0, high, 0],
		particles: {
			...sheet(name),
			shape: { type: 'hemisphere', radius: wide },
			bursts: [{ at: 0, count: Math.ceil(count / colors.length) }],
			lifetime: [0.55, 1.05],
			speed: [speed * 0.35, speed],
			gravity: 11,
			size: [
				[0, size * 0.45, size],
				[0.85, size * 0.45, size],
				[1, 0]
			],
			angle: ANY_WAY,
			rotation: [
				[0, -11, 11],
				[1, -5, 5]
			],
			color,
			alpha: 1
		}
	}))
}

// ---- things that stand there for a moment

/** A model that comes up past its size, stands, and goes into the ground or out of sight */
export const thing = (
	name: string,
	scale: number,
	time: number,
	more: Partial<PartTiming> & { turn?: number; fade?: number; sink?: boolean } = {}
): FxPart => {
	const { turn = 0, fade: out = 0.35, sink = true, ...timing } = more
	return {
		for: time,
		...timing,
		model: {
			src: `folk/${name}.glb`,
			turn,
			scale: [
				[0, scale * 0.3],
				[0.08, scale * 1.12],
				[0.16, scale],
				[1, scale]
			],
			fadeIn: 0.04,
			fade: out,
			sink
		}
	}
}

// ---- on whoever has it

/** A small sign over the head of who has a state, coming and going */
export const sign = (picture: string, color: FxColor, size = 0.55, high = 2.55): FxPart => ({
	offset: [0, high, 0],
	particles: {
		...own(picture),
		rate: 1.6,
		lifetime: 1.1,
		speed: [0.12, 0.16],
		angle: [-0.25, 0.25],
		size: [
			[0, size * 0.4],
			[0.18, size * 1.15],
			[0.3, size],
			[1, size]
		],
		color,
		alpha: [
			[0, 0],
			[0.15, 1],
			[0.7, 1],
			[1, 0]
		],
		blend: 'alpha',
		local: true
	}
})
/** A ring lying round their feet */
export const footed = (picture: string, color: FxColor, radius = 0.95, more: Partial<FxBand> = {}): FxPart => ({
	band: {
		shape: 'along',
		...own(picture),
		ground: true,
		from: -radius,
		to: radius,
		width: radius * 2,
		color,
		spin: 0.6,
		fadeIn: 0.15,
		fade: 0.3,
		...more
	}
})

export type { FxPart, Gradient, ParticleDef }

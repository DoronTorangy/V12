/**
 * What the blows and shots of the folk are made of. Each race has an element of its own, so who does what to whom can be
 * read off a crowd: the Brinehold's water, the Coldforge's slag, the Windhollow's wind and lightning, the Mothveil's
 * moonlight and dust. Hundreds of these are seen at once, so each is few parts, and short
 */
import type { FxDef, FxPart, ParticleDef } from '@v12-engine/client'
import {
	after,
	cloud,
	clouding,
	cracked,
	crescent,
	drops,
	fade,
	flare,
	fireball,
	flames,
	lightning,
	lit,
	own,
	type Palette,
	raised,
	ribbon,
	shared,
	shock,
	sparks,
	splash,
	stained,
	tail
} from './parts'

export const water: Palette = { deep: '#0d3f72', body: '#2391cf', light: '#8fe6ff', heart: '#f4fdff' }
export const slag: Palette = { deep: '#a01c08', body: '#ff6414', light: '#ffc04a', heart: '#fff3c8' }
export const storm: Palette = { deep: '#2a3f9e', body: '#5a8cff', light: '#cfe2ff', heart: '#ffffff' }
/** The moths' light: ash and ivory with violet under it, as they are themselves, and never the green of something that grows */
export const moon: Palette = { deep: '#46307c', body: '#a48fd0', light: '#e8def2', heart: '#fffaf0' }
export const steel: Palette = { deep: '#b8501c', body: '#ff9a3a', light: '#ffd98a', heart: '#fffbe8' }
/** The sea where no light comes; the moths' other light */
export const abyss: Palette = { deep: '#1c1050', body: '#5a4ad8', light: '#b0a0ff', heart: '#f2f0ff' }
export const dream: Palette = { deep: '#5a1fa0', body: '#e85ab8', light: '#ffb0e0', heart: '#fff2fb' }
/** The Dreadmarrow's: what looks out of them, the fire the dead get up by, and what a Spitejaw spits. Amber, and never the kilns' orange */
export const amber: Palette = { deep: '#6a3406', body: '#eda01e', light: '#ffdc8c', heart: '#fff8e4' }
export const cold: Palette = { deep: '#24407a', body: '#86b4f4', light: '#d6e9ff', heart: '#ffffff' }
export const bile: Palette = { deep: '#120c10', body: '#4a3a20', light: '#e8b040', heart: '#fff0c0' }

/** What flies off each of them as something is hit */
const drip = (of: Palette, count: number, size: number, speed: number): FxPart => drops(of, { count, speed, size: 0.26 * size, life: 0.65 })
const spit = (of: Palette, count: number, size: number, speed: number): FxPart => sparks(of, { count, speed, size: 0.15 * size })
/** The moths' dust: it hangs where it was struck off */
export const motes = (of: Palette, count: number, size: number, speed = 2.4, time = 1): FxPart => ({
	particles: {
		...shared('flare', 'flare'),
		shape: { type: 'sphere', radius: 0.15 },
		bursts: [{ at: 0, count }],
		lifetime: [time * 0.4, time],
		speed: [speed * 0.2, speed],
		velocity: [
			[0, 1],
			[0.25, 0.3],
			[1, 0.1]
		],
		noise: 0.9,
		gravity: -0.3,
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
const BITS: Record<Element, (count: number, size: number, speed: number) => FxPart> = {
	water: (count, size, speed) => drip(water, count, size, speed),
	slag: (count, size, speed) => spit(slag, count, size, speed),
	storm: (count, size, speed) => spit(storm, count, size, speed * 1.3),
	moon: (count, size, speed) => motes(moon, count, 0.2 * size, speed * 0.7),
	steel: (count, size, speed) => spit(steel, count, size, speed),
	amber: (count, size, speed) => spit(amber, count, size, speed),
	cold: (count, size, speed) => motes(cold, count, 0.2 * size, speed),
	bile: (count, size, speed) => drip(bile, count, size, speed)
}
type Element = 'water' | 'slag' | 'storm' | 'moon' | 'steel' | 'amber' | 'cold' | 'bile'
const OF: Record<Element, Palette> = { water, slag, storm, moon, steel, amber, cold, bile }
/** What is thrown up off the ground by each */
const DUST: Record<Element, string> = {
	water: '#d3e8ee',
	slag: '#5c4a42',
	storm: '#c9b68e',
	moon: '#9a8cb4',
	steel: '#a8977c',
	amber: '#3a303f',
	cold: '#4a4654',
	bile: '#2a222a'
}

/** What a shot carries: a drawn-out heart, a torn tail and its ribbon, bits falling off it */
const orb = (of: Palette, size: number, bits: Pick<ParticleDef, 'texture' | 'fallback' | 'gravity' | 'noise'>): FxDef => ({
	parts: [
		{
			particles: {
				...shared('glow', 'soft'),
				rate: 24,
				lifetime: 0.16,
				speed: 0,
				size: size * 2.4,
				color: fade(of.body, 0.6),
				blend: 'alpha',
				local: true
			}
		},
		{
			particles: {
				...shared('flare', 'flare'),
				rate: 40,
				lifetime: 0.1,
				speed: 0,
				size: [[0, size * 1.2, size * 1.7]],
				angle: [0, 6.28],
				color: of.heart,
				local: true
			}
		},
		tail(of, size * 4.6, size * 1.9),
		ribbon(of.body, size * 0.9, 0.34),
		{
			particles: {
				...bits,
				shape: { type: 'sphere', radius: size * 0.3 },
				rate: 24,
				lifetime: [0.25, 0.6],
				speed: [0.2, 0.9],
				size: [
					[0, size * 0.25, size * 0.5],
					[1, 0]
				],
				color: [
					[0, of.heart],
					[0.4, of.light],
					[1, fade(of.deep, 0)]
				],
				blend: 'alpha'
			}
		},
		{ light: { color: of.body, intensity: 0.4, range: 3.5, fade: 0.2 } }
	]
})
const DROP = { ...own('drop'), gravity: 5 }
const EMBER = { ...shared('ember', 'spark'), gravity: 4 }
const SPARK = { ...shared('spark', 'spark'), gravity: 1 }
const MOTE = { ...shared('flare', 'flare'), gravity: -0.4, noise: 0.8 }

/** What follows a thing with a point: a torn tail in its colour, a bright thread in it, a few bits */
const streak = (of: Palette, wide: number, time = 0.22, rate = 12, bits = SPARK as Pick<ParticleDef, 'texture' | 'fallback' | 'gravity'>): FxDef => ({
	parts: [
		tail(of, wide * 9, wide * 3, { color: of.body, alpha: 0.75 }),
		ribbon(of.light, wide * 0.7, time),
		{
			particles: {
				...bits,
				rate,
				lifetime: [0.2, 0.5],
				speed: [0.1, 0.6],
				size: [
					[0, 0.06, 0.14],
					[1, 0]
				],
				color: [
					[0, of.heart],
					[1, fade(of.body, 0)]
				]
			}
		}
	]
})
const smoking = (color: string, size: number, rate = 16): FxPart =>
	clouding(color, rate, size, 0.4, 0.9, {
		alpha: [
			[0, 0.7],
			[1, 0]
		]
	})

/** What a barrel does as it speaks: a star, a tongue ahead of it, sparks, smoke that hangs */
const muzzle = (of: Palette, size: number, smoke: string): FxDef => ({
	parts: [
		{
			for: 0.12,
			band: {
				shape: 'along',
				facing: 'camera',
				...own('tail'),
				from: 2.6 * size,
				to: -0.1,
				width: [
					[0, 0.5 * size],
					[0.3, 1.25 * size],
					[1, 0.3 * size]
				],
				color: [
					[0, of.heart],
					[0.4, of.light],
					[1, of.body]
				],
				alpha: [
					[0, 1],
					[0.5, 0.9],
					[1, 0]
				]
			}
		},
		flare(of, 1.3 * size, 0.09),
		sparks(of, {
			count: 12,
			speed: 11 * size,
			size: 0.12,
			life: 0.4,
			way: [
				[-0.3, -0.1, 1],
				[0.3, 0.4, 1]
			]
		}),
		cloud(smoke, 5, 0.85 * size, 1, 1.1, {
			shape: 'point',
			direction: [
				[-0.2, 0, 1],
				[0.2, 0.35, 1]
			],
			speed: [0.8 * size, 3 * size],
			wind: 0.6
		}),
		lit(of.body, 1.1 * size, 5, 0.14)
	]
})
/** Light let go of at a staff's tip, a hand, a beak */
const spark = (element: Element, size: number): FxDef => ({
	parts: [flare(OF[element], 1.2 * size, 0.16), BITS[element](8, 0.9 * size, 3 * size), lit(OF[element].body, 0.6, 4, 0.2)]
})
/** A string let go: a snap of air, a ring of it */
const twang = (element: Element): FxDef => ({
	parts: [
		flare(OF[element], 0.7, 0.09),
		{ for: 0.18, band: { ...own('shockwave'), from: 0.05, to: [0.1, 0.65], tip: Math.PI / 2, color: OF[element].light, alpha: [0.8, 0] } },
		BITS[element](4, 0.6, 2.5)
	]
})

/** A blow of an edge: the crescent it leaves over who is struck, a star where it went in, bits off what they wear */
const cut = (element: Element, size: number): FxDef => {
	const of = OF[element]
	return {
		parts: [
			...[0.5, -0.55]
				.map((roll, i) => ({ ...crescent(of, 1.05 * size, { arc: 2.7, roll, tip: 0.35, time: 0.2, broad: 0.4 }), at: i * 0.03 }))
				.slice(0, size > 1.5 ? 2 : 1),
			flare(of, 0.95 * size, 0.1),
			BITS[element](Math.round(9 * size), size, 5.5 * size)
		]
	}
}
/** A blow of a weight: the ground gives, dust is thrown out of it */
const thud = (element: Element, size: number): FxDef => {
	const of = OF[element]
	return {
		parts: [
			flare(of, 1.4 * size, 0.12),
			{
				...shock({ deep: DUST[element], body: DUST[element], light: DUST[element], heart: of.heart }, 1.5 * size, 0.38, { solid: true, broad: 0.6 }),
				offset: [0, HIGH, 0]
			},
			BITS[element](Math.round(9 * size), size, 5.5 * size),
			cloud(DUST[element], Math.round(4 * size), 0.95 * size, 2.4 * size, 0.8),
			...(size > 1.2 ? [{ shake: 0.1 * size }] : [])
		]
	}
}
/** Where a shot goes in */
const strike = (element: Element, size: number): FxDef => {
	const of = OF[element]
	return {
		parts: [
			flare(of, 1.35 * size, 0.13),
			BITS[element](Math.round(12 * size), size, 5 * size),
			cloud(DUST[element], 2, 0.75 * size, 1, 0.45, {
				alpha: [
					[0, 0.6],
					[1, 0]
				]
			}),
			lit(of.body, 0.7 * size, 4, 0.22)
		]
	}
}
/** How far under the middle of who is hit the ground is, about: there a shot goes in, and its rings lie on the ground */
const HIGH = -0.65
/** Where something big comes down: `size` 1 is as wide as two men lie */
const blast = (element: Element, size: number, low = HIGH): FxPart[] => {
	const of = OF[element]
	const dust = DUST[element]
	return [
		flare(of, 2.6 * size, 0.15),
		...raised(
			low + 0.05,
			shock(of, 2.3 * size, 0.42),
			...after(0.05, shock({ deep: dust, body: dust, light: dust, heart: of.heart }, 2.6 * size, 0.6, { solid: true, broad: 0.4 }))
		),
		BITS[element](Math.round(26 * size), 1.3 * size, 9 * size),
		cloud(dust, Math.round(8 * size), 1.6 * size, 4.4 * size, 1.2),
		lit(of.body, 1.6 * size, 7 * size, 0.4),
		{ shake: 0.2 * size }
	]
}

/** Under a big hot shot, and a wet one */
const burnt = (size: number): FxPart[] => cracked(size, 7, slag)
const soaked = (size: number): FxPart[] => [splash(water, 5, 1.5 * size, 0.9 * size), stained('#12303f90', 1.6 * size, 6)]

/** The heavier fires leave smoke behind them */
const slagTail = (of: FxDef, size: number): FxDef => ({
	parts: [...of.parts!, smoking('#4a403c', size), { light: { color: slag.body, intensity: 0.7, range: 4, fade: 0.2 } }]
})

export const attacks = {
	// carried by shots
	'orb-water': orb(water, 0.3, DROP),
	'orb-deep': orb(abyss, 0.4, DROP),
	'orb-slag': orb(slag, 0.32, EMBER),
	'orb-breath': { parts: [...orb(slag, 0.5, EMBER).parts!, smoking('#4a403c', 0.7, 12)] },
	'orb-storm': orb(storm, 0.3, SPARK),
	'orb-moon': orb(moon, 0.3, MOTE),
	'orb-dream': orb(dream, 0.36, MOTE),
	'orb-bile': orb(bile, 0.32, DROP),
	'orb-cold': orb(cold, 0.3, MOTE),
	'orb-amber': { parts: [...orb(amber, 0.34, MOTE).parts!, smoking('#2a222e', 0.6, 12)] },
	'streak-water': streak(water, 0.16, 0.22, 12, DROP),
	'streak-lance': streak(water, 0.26, 0.32, 22, DROP),
	'streak-shell': streak(water, 0.4, 0.4, 34, DROP),
	'streak-buck': streak(slag, 0.22, 0.16, 22, EMBER),
	'streak-ball': streak(steel, 0.1, 0.14, 8),
	'streak-storm': streak(storm, 0.19, 0.3),
	'streak-moon': streak(moon, 0.14, 0.3, 18, MOTE),
	'streak-slag': slagTail(streak(slag, 0.42, 0.4, 40, EMBER), 0.9),
	'streak-spore': streak(dream, 0.32, 0.4, 36, MOTE),
	// where shots leave from
	'muzzle-steel': muzzle(steel, 1, '#a89f94'),
	'muzzle-slag': muzzle(slag, 1.5, '#5a504c'),
	'muzzle-harpoon': muzzle(water, 0.75, '#dbe8ec'),
	'muzzle-conch': muzzle(water, 2.2, '#e2eff2'),
	'spark-water': spark('water', 1),
	'spark-slag': spark('slag', 1.1),
	'spark-storm': spark('storm', 1),
	'spark-moon': spark('moon', 1),
	'spark-bile': spark('bile', 1),
	'spark-cold': spark('cold', 1),
	'spark-amber': spark('amber', 1.1),
	'twang-moon': twang('moon'),
	'twang-steel': twang('steel'),
	// where blows and shots land
	'cut-steel': cut('steel', 1),
	'cut-water': cut('water', 1.1),
	'cut-slag': cut('slag', 1.05),
	'cut-moon': cut('moon', 1.05),
	'cut-storm': cut('storm', 1.05),
	'cut-amber': cut('amber', 1.1),
	'cut-cold': cut('cold', 1.15),
	'thud-water': thud('water', 1.5),
	'thud-slag': thud('slag', 1.5),
	'thud-storm': thud('storm', 1.6),
	'thud-moon': thud('moon', 1.4),
	'thud-amber': thud('amber', 1.6),
	'thud-cold': thud('cold', 1.6),
	'hit-water': strike('water', 1),
	'hit-slag': strike('slag', 1),
	'hit-storm': strike('storm', 1),
	'hit-moon': strike('moon', 1),
	'hit-bile': strike('bile', 1),
	'hit-cold': strike('cold', 1),
	'hit-amber': strike('amber', 1.1),
	'hit-steel': strike('steel', 0.7),
	'hit-arrow': strike('moon', 0.6),
	'hit-bolt': { parts: [...strike('storm', 1.2).parts!, ...raised(HIGH, ...lightning(storm, 6, 1.8, 0.24))] },
	'blast-water': { parts: [...blast('water', 1.1), ...raised(HIGH, ...soaked(1))] },
	'blast-slag': { parts: [...blast('slag', 1.2), ...raised(HIGH + 0.4, ...fireball(2.4)), ...raised(HIGH, flames(slag, 0.7, 12, 1), ...burnt(1.5))] },
	'blast-pour': {
		parts: [...blast('slag', 0.85), ...raised(HIGH + 0.3, ...fireball(1.6, 0.5)), ...raised(HIGH, flames(slag, 0.5, 8, 0.8), ...burnt(1.1))]
	},
	'blast-bolt': { parts: blast('steel', 0.8) },
	'blast-spore': {
		parts: [
			...blast('moon', 0.7),
			...raised(HIGH, shock(dream, 2.4, 0.5), cloud(['#d89ae0', '#9a6ab8'], 9, 1.9, 1.6, 2.4)),
			motes(dream, 26, 0.24, 3, 1.8)
		]
	}
} satisfies Record<string, FxDef>

// ---- blood

/**
 * What runs in them, struck out of them: round drops thrown on the way the blow went, a finer spray, a few heavy globs, a
 * mist where it opened. `glow`: it shines by itself as well (the moths' light, the kilns' slag). Told its colour, drops,
 * height and speed by who bleeds (the client's blood: `looks.ts`, `BLOOD`)
 */
const spurt = (glow?: Palette): FxDef => ({
	params: { amount: 16, color: '#800408', tint: '#400204', speed: 3.5, height: 1 },
	parts: [
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'dot',
				shape: { type: 'sphere', radius: 0.1 },
				direction: [
					[-0.55, -0.1, 0.25],
					[0.55, 0.9, 1]
				],
				bursts: (p) => [{ at: 0, count: Math.round(p.amount * 1.6) }],
				lifetime: [0.35, 0.8],
				speed: (p) => [p.speed * 0.35, p.speed * 1.35],
				gravity: 12,
				billboard: 'stretched',
				stretch: [1.1, 2],
				size: [
					[0, 0.06, 0.15],
					[1, 0.04, 0.09]
				],
				color: (p) => p.color,
				alpha: [
					[0, 1],
					[0.85, 1],
					[1, 0]
				],
				blend: 'alpha',
				lit: !glow
			}
		},
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'dot',
				shape: { type: 'sphere', radius: 0.14 },
				direction: [
					[-0.8, -0.2, -0.1],
					[0.8, 1, 1]
				],
				bursts: (p) => [{ at: 0, count: Math.round(p.amount * 2.2) }],
				lifetime: [0.25, 0.55],
				speed: (p) => [p.speed * 0.4, p.speed * 1.8],
				gravity: 9,
				size: [
					[0, 0.025, 0.06],
					[1, 0.02]
				],
				color: (p) => p.color,
				blend: 'alpha',
				lit: !glow
			}
		},
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'splat',
				bursts: (p) => [{ at: 0, count: Math.max(2, Math.round(p.amount / 6)) }],
				direction: [
					[-0.4, 0, 0.3],
					[0.4, 0.7, 1]
				],
				lifetime: [0.18, 0.34],
				speed: (p) => [p.speed * 0.15, p.speed * 0.5],
				gravity: 5,
				size: [
					[0, 0.16, 0.26],
					[1, 0.36, 0.55]
				],
				angle: [0, 6.28],
				color: (p) => p.tint,
				alpha: [
					[0, 0.95],
					[0.4, 0.8],
					[1, 0]
				],
				blend: 'alpha',
				lit: !glow
			}
		},
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'soft',
				bursts: [{ at: 0, count: 4 }],
				direction: [
					[-0.3, 0, 0.2],
					[0.3, 0.4, 1]
				],
				lifetime: [0.2, 0.45],
				speed: [0.4, 1.4],
				size: [
					[0, 0.25],
					[1, 0.8]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0.4],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		...(glow
			? [
					{
						offset: (p) => [0, p.height, 0],
						particles: {
							...shared('ember', 'spark'),
							direction: [
								[-0.6, -0.1, 0.1],
								[0.6, 1, 1]
							],
							bursts: (p) => [{ at: 0, count: Math.round(p.amount * 0.7) }],
							lifetime: [0.4, 0.9],
							speed: [0.8, 4],
							size: [
								[0, 0.1, 0.2],
								[1, 0]
							],
							color: [
								[0, glow.heart],
								[0.4, glow.light],
								[1, fade(glow.body, 0)]
							]
						}
					} satisfies FxPart
				]
			: [])
	]
})
export const blood = {
	'blood-red': spurt(),
	'blood-slag': spurt(slag),
	'blood-moth': spurt(moon),
	'blood-dread': spurt(amber)
} satisfies Record<string, FxDef>

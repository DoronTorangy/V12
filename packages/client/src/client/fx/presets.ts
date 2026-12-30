import type { FxDef, FxPart, FxColor, FxParams, KnobInfo, ParticleDef } from './types'
import { rgba } from './values'

/*
 * Ready-made effects (effects plan C1): fire, smoke, explosions, dust, magic, water, blood. A game takes those it wants
 * (`presetFx(['fire', 'smoke'])`) into its view's `fx` and tunes them by their knobs (`params`), or extends them
 * (`fx.extend('fire', { color: '#7fd0ff' })`). Each is made of nothing a game cannot write: parts of the effect system
 * and `ParticleDef`s. They draw with the pictures of `@v12-engine/assets`' `fx` group where the game has it, and with
 * pictures made in the page where it has not (`fallback`).
 */

/** A picture of the `fx` group, and what is drawn in its place without it */
const art = (file: string, fallback: ParticleDef['fallback']) => ({ texture: `fx/${file}.png`, fallback })
const SMOKE_ART = { ...art('smoke', 'puff'), flipbook: { columns: 4, rows: 2, fps: 0, random: true } } as const
const FLAME_ART = { ...art('flame', 'puff'), flipbook: { columns: 3, rows: 2, fps: 14, random: true, loop: true } } as const

/** A colour a part darker or lighter, keeping its alpha */
const shade = (color: FxColor, by: number, alpha?: number): [number, number, number, number] => {
	const [r, g, b, a] = rgba(color)
	return [Math.min(1, r * by), Math.min(1, g * by), Math.min(1, b * by), alpha ?? a]
}

/** The knobs most effects have */
const SIZE: KnobInfo = { label: 'Size', about: 'How big, 1 as made', min: 0.1, max: 5, step: 0.1 }
const COLOR: KnobInfo = { label: 'Colour', about: 'Its main colour' }
const SOUND: KnobInfo = { label: 'Sound', about: 'A sound of the game’s played as it starts (`GameView.sounds`): none when left out' }

const smoke: FxDef = {
	about: 'A column of smoke rising and drifting with the wind',
	tags: ['smoke', 'fire'],
	params: { size: 1, darkness: 0.4, rate: 12, color: '#b4aea5' },
	knobs: {
		size: SIZE,
		darkness: { label: 'Darkness', about: '0 white steam to 1 black smoke', min: 0, max: 1, step: 0.05 },
		rate: { label: 'Puffs a second', min: 0, max: 60, step: 1 },
		color: COLOR
	},
	parts: [
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'cylinder', radius: 0.35 * p.size, height: 0.3 }),
				direction: [0, 1, 0],
				rate: (p) => p.rate * Math.sqrt(p.size),
				lifetime: [3, 5],
				speed: (p) => [0.6 * p.size, 1.2 * p.size],
				size: (p) => [
					[0, 0.8 * p.size, 1.1 * p.size],
					[1, 3 * p.size, 4 * p.size]
				],
				color: (p) => shade(p.color, 1 - p.darkness * 0.75),
				alpha: [
					[0, 0],
					[0.12, 0.75],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [
					[0, -0.3, 0.3],
					[1, -0.1, 0.1]
				],
				velocity: [1, 0.35],
				blend: 'alpha',
				wind: 1,
				noise: 0.25,
				lit: true,
				prewarm: 2
			}
		}
	]
}

const embers: FxDef = {
	about: 'Glowing embers rising off something burning',
	tags: ['fire'],
	params: { size: 1, rate: 8, color: '#ff8a30', radius: 0.6 },
	knobs: {
		size: SIZE,
		rate: { label: 'Embers a second', min: 0, max: 80, step: 1 },
		color: COLOR,
		radius: { label: 'Radius', min: 0, max: 10, step: 0.1 }
	},
	parts: [
		{
			particles: {
				...art('ember', 'dot'),
				shape: (p) => ({ type: 'cylinder', radius: p.radius * p.size, height: 0.2 }),
				direction: [
					[-0.2, 1, -0.2],
					[0.2, 1, 0.2]
				],
				rate: (p) => p.rate,
				lifetime: [1.4, 2.6],
				speed: (p) => [1 * p.size, 2.4 * p.size],
				size: (p) => [
					[0, 0.25 * p.size, 0.4 * p.size],
					[1, 0.05, 0.1]
				],
				color: (p) => [
					[0, '#fff2c0'],
					[0.3, p.color],
					[1, shade(p.color, 0.5, 0)]
				],
				gravity: -0.4,
				drag: 0.3,
				noise: 0.8,
				wind: 0.6
			}
		}
	]
}

const fire: FxDef = {
	about: 'A fire: flames, embers, a light that flickers, and smoke over it',
	tags: ['fire', 'burning'],
	params: { size: 1, color: '#ff9a2e', tint: '#e8360c', rate: 60, light: 1.4, smoke: { darkness: 0.55 }, embers: true },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The flames’ heart' },
		tint: { label: 'Tint', about: 'The flames’ tips' },
		rate: { label: 'Flames a second', min: 0, max: 300, step: 1 },
		light: { label: 'Light', about: 'How bright its light is: 0 for none', min: 0, max: 6, step: 0.1 },
		smoke: { label: 'Smoke', about: 'The smoke’s knobs (`darkness`, `rate`), or false for none' },
		embers: { label: 'Embers', about: 'Whether embers rise off it' }
	},
	parts: [
		// the body of the flames, over what is behind them: orange to red
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'cylinder', radius: 0.45 * p.size, height: 0.15 }),
				direction: [
					[-0.15, 1, -0.15],
					[0.15, 1, 0.15]
				],
				rate: (p) => p.rate * p.size,
				lifetime: [0.5, 1.1],
				speed: (p) => [0.8 * p.size, 1.8 * p.size],
				size: (p) => [
					[0, 1 * p.size, 1.3 * p.size],
					[0.4, 1.3 * p.size, 1.7 * p.size],
					[1, 0.3 * p.size, 0.5 * p.size]
				],
				color: (p) => [
					[0, p.color],
					[0.55, p.tint],
					[1, shade(p.tint, 0.4, 0)]
				],
				alpha: [
					[0, 0.5],
					[0.15, 0.95],
					[1, 0]
				],
				blend: 'alpha',
				billboard: 'up',
				angle: [-0.2, 0.2],
				noise: 0.35,
				wind: 0.3,
				gravity: -0.6
			}
		},
		// its bright heart, added on
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'cylinder', radius: 0.3 * p.size, height: 0.1 }),
				direction: [0, 1, 0],
				rate: (p) => p.rate * 0.6 * p.size,
				lifetime: [0.3, 0.6],
				speed: (p) => [0.6 * p.size, 1.4 * p.size],
				size: (p) => [
					[0, 0.6 * p.size, 0.8 * p.size],
					[1, 0.2 * p.size, 0.3 * p.size]
				],
				color: (p) => [
					[0, '#fff3c0'],
					[1, shade(p.color, 0.8, 0)]
				],
				billboard: 'up',
				noise: 0.3,
				gravity: -0.6
			},
			offset: [0, 0.1, 0]
		},
		{ fx: embers, when: (p) => p.embers !== false, params: (p) => ({ size: p.size, rate: 8 * p.size, color: p.tint }) },
		{ fx: smoke, when: (p) => p.smoke !== false, offset: (p) => [0, 1.1 * p.size, 0], params: (p) => ({ size: p.size, ...p.smoke }) },
		{
			when: (p) => p.light > 0,
			offset: (p) => [0, 0.8 * p.size, 0],
			light: {
				color: (p) => p.color,
				intensity: (p) => p.light,
				range: (p) => 7 * p.size,
				flicker: { amount: 0.3, speed: 1.5 },
				fadeIn: 0.3,
				fade: 0.8
			}
		}
	]
}

const explosion: FxDef = {
	about: 'An explosion: a flash, a fireball, sparks and smoke flung out, a shockwave, a light, the view shaken, the ground scorched',
	tags: ['explosion', 'fire', 'blast'],
	params: { size: 1, color: '#ffb24a', tint: '#ff4a10', light: 5, shake: 0.6, scorch: true, sound: undefined },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The fireball’s heart' },
		tint: { label: 'Tint', about: 'Its edge, and the sparks' },
		light: { label: 'Light', min: 0, max: 12, step: 0.5 },
		shake: { label: 'Shake', about: 'How hard the view shakes: 0 for not', min: 0, max: 3, step: 0.1 },
		scorch: { label: 'Scorch', about: 'Whether the ground is left scorched' },
		sound: SOUND
	},
	parts: [
		{
			particles: {
				...art('flare', 'flare'),
				bursts: [{ at: 0, count: 2 }],
				lifetime: [0.12, 0.2],
				speed: 0,
				size: (p) => [[0, 4 * p.size, 6 * p.size]],
				color: '#fff8e0',
				alpha: [1, 0]
			},
			offset: (p) => [0, 0.8 * p.size, 0]
		},
		{
			particles: {
				...art('fire', 'puff'),
				shape: (p) => ({ type: 'sphere', radius: 0.4 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(30 * Math.sqrt(p.size)) }],
				lifetime: [0.35, 0.8],
				speed: (p) => [1.5 * p.size, 4.5 * p.size],
				size: (p) => [
					[0, 1 * p.size, 1.4 * p.size],
					[1, 2.2 * p.size, 3 * p.size]
				],
				color: (p) => [
					[0, '#fffbe8'],
					[0.2, p.color],
					[0.6, p.tint],
					[1, '#20100800']
				],
				angle: [0, 6.28],
				rotation: [-1, 1],
				drag: 0.6
			},
			offset: (p) => [0, 0.6 * p.size, 0]
		},
		{
			particles: {
				...art('ember', 'spark'),
				shape: (p) => ({ type: 'hemisphere', radius: 0.3 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(40 * Math.sqrt(p.size)) }],
				lifetime: [0.4, 0.9],
				speed: (p) => [5 * p.size, 13 * p.size],
				size: [[0, 0.12, 0.25]],
				stretch: [3, 6],
				billboard: 'stretched',
				color: (p) => [
					[0, '#fff8d0'],
					[1, shade(p.tint, 1, 0)]
				],
				gravity: (p) => 12 * p.size
			},
			offset: (p) => [0, 0.5 * p.size, 0]
		},
		{
			at: 0.05,
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'sphere', radius: 0.8 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(16 * Math.sqrt(p.size)) }],
				lifetime: [1.6, 3],
				speed: (p) => [0.6 * p.size, 2 * p.size],
				size: (p) => [
					[0, 1.4 * p.size],
					[1, 3.6 * p.size]
				],
				color: '#3c3834',
				alpha: [
					[0, 0],
					[0.1, 0.8],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				lit: true,
				wind: 0.8,
				drag: 0.5,
				gravity: -0.4
			},
			offset: (p) => [0, 1 * p.size, 0]
		},
		{
			particles: {
				...art('ring', 'ring'),
				bursts: [{ at: 0, count: 1 }],
				billboard: 'flat',
				lifetime: 0.45,
				speed: 0,
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 7 * p.size]
				],
				color: (p) => [
					[0, '#fff2d0'],
					[1, shade(p.color, 1, 0)]
				]
			},
			offset: [0, 0.15, 0]
		},
		{
			offset: (p) => [0, 1 * p.size, 0],
			light: { color: (p) => p.color, intensity: (p) => p.light, range: (p) => 9 * p.size, fade: 0.7 },
			for: 0.15,
			when: (p) => p.light > 0
		},
		{ shake: (p) => ({ strength: p.shake * p.size, time: 0.35 }), when: (p) => p.shake > 0 },
		{ at: 0.05, decal: { ...art('scorch', 'stain'), size: (p) => 3.2 * p.size, color: [0.05, 0.04, 0.035, 0.85], time: 40 }, when: (p) => p.scorch },
		{ sound: (p) => p.sound }
	]
}

const dustCloud = (lift: number): ParticleDef => ({
	...SMOKE_ART,
	shape: (p) => ({ type: 'hemisphere', radius: 0.6 * p.size }),
	bursts: (p) => [{ at: 0, count: Math.round(p.amount * Math.sqrt(p.size)) }],
	lifetime: [1.2, 2.4],
	speed: (p) => [1 * p.size * lift, 2.6 * p.size * lift],
	size: (p) => [
		[0, 0.8 * p.size],
		[1, 2.8 * p.size]
	],
	color: (p) => p.color,
	alpha: [
		[0, 0],
		[0.1, 0.7],
		[1, 0]
	],
	angle: [0, 6.28],
	rotation: [-0.4, 0.4],
	drag: 0.7,
	blend: 'alpha',
	lit: true,
	wind: 0.6
})

const dirtBits: ParticleDef = {
	...art('dirt', 'square'),
	shape: (p) => ({ type: 'hemisphere', radius: 0.4 * p.size }),
	bursts: (p) => [{ at: 0, count: Math.round(10 * Math.sqrt(p.size)) }],
	lifetime: [0.6, 1.1],
	speed: (p) => [2 * p.size, 5 * p.size],
	size: [[0, 0.3, 0.6]],
	color: (p) => shade(p.color, 0.6),
	angle: [0, 6.28],
	rotation: [-4, 4],
	gravity: 12,
	blend: 'alpha',
	lit: true
}

const dust: FxDef = {
	about: 'A cloud of dust thrown up: an impact, something falling, a building coming down',
	tags: ['dust', 'earth', 'impact'],
	params: { size: 1, amount: 18, color: '#9a8466', bits: true },
	knobs: {
		size: SIZE,
		amount: { label: 'Puffs', min: 0, max: 80, step: 1 },
		color: COLOR,
		bits: { label: 'Bits', about: 'Whether bits of dirt fly too' }
	},
	parts: [{ particles: dustCloud(1) }, { particles: dirtBits, when: (p) => p.bits }]
}

const dustTrail: FxDef = {
	about: 'Dust kicked up behind what moves over the ground: feet, wheels. Played on a unit, it follows it',
	tags: ['dust', 'trail'],
	params: { size: 1, rate: 14, color: '#a08a6a' },
	knobs: { size: SIZE, rate: { label: 'Puffs a second', min: 0, max: 60, step: 1 }, color: COLOR },
	parts: [
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ground', radius: 0.4 * p.size }),
				rate: (p) => p.rate,
				lifetime: [0.7, 1.3],
				speed: [0.2, 0.6],
				size: (p) => [
					[0, 0.3 * p.size],
					[1, 1.1 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0.55],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				lit: true,
				wind: 0.5
			}
		}
	]
}

const rubbleFall: FxDef = {
	about: 'Rubble falling from a height and the dust where it lands: a wall or a roof giving way',
	tags: ['dust', 'earth', 'destruction'],
	params: { size: 1, height: 3, amount: 24, color: '#8a7a68' },
	knobs: {
		size: SIZE,
		height: { label: 'Height', about: 'How high it falls from', min: 0, max: 20, step: 0.5 },
		amount: { label: 'Pieces', min: 0, max: 120, step: 1 },
		color: COLOR
	},
	parts: [
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'square',
				shape: (p) => ({ type: 'box', size: [1.6 * p.size, 0.4, 1.6 * p.size] }),
				direction: [
					[-0.3, 0, -0.3],
					[0.3, 0.3, 0.3]
				],
				bursts: (p) => [
					{ at: 0, count: Math.round(p.amount / 2) },
					{ at: 0.25, count: Math.round(p.amount / 2) }
				],
				lifetime: [1, 1.5],
				speed: [0.2, 1],
				size: (p) => [[0, 0.25 * p.size, 0.55 * p.size]],
				color: (p) => [[0, p.color, shade(p.color, 0.7)]],
				angle: [0, 6.28],
				rotation: [-5, 5],
				gravity: 9.8,
				blend: 'alpha',
				lit: true,
				soft: 0.1
			}
		},
		{ at: 0.6, fx: dust, params: (p) => ({ size: p.size, color: p.color, amount: 12 }) }
	]
}

const groundCrack: FxDef = {
	about: 'The ground cracked open: cracks left on it, dust and bits thrown up',
	tags: ['earth', 'impact'],
	params: { size: 1, color: '#2c241c', time: 20 },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The cracks’' },
		time: { label: 'Seconds', about: 'How long the cracks stay', min: 1, max: 120, step: 1 }
	},
	parts: [
		{ decal: { texture: 'crack', size: (p) => 4 * p.size, color: (p) => shade(p.color, 1, 0.9), time: (p) => p.time } },
		{ fx: dust, params: (p) => ({ size: p.size * 0.8, color: '#8a7860', amount: 12 }) }
	]
}

const shockwave: FxDef = {
	about: 'A ring flung out along the ground, and dust with it',
	tags: ['explosion', 'blast', 'magic'],
	params: { size: 1, color: '#fff0d0', dust: true },
	knobs: { size: SIZE, color: COLOR, dust: { label: 'Dust', about: 'Whether dust is flung out with it' } },
	parts: [
		{
			offset: [0, 0.15, 0],
			particles: {
				...art('ring', 'ring'),
				bursts: [{ at: 0, count: 1 }],
				billboard: 'flat',
				lifetime: 0.6,
				speed: 0,
				size: (p) => [
					[0, 0.5 * p.size],
					[1, 9 * p.size]
				],
				color: (p) => [
					[0, p.color],
					[1, shade(p.color, 1, 0)]
				]
			}
		},
		{
			when: (p) => p.dust,
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ring', radius: 0.5 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(24 * Math.sqrt(p.size)) }],
				lifetime: [0.8, 1.4],
				speed: (p) => [4 * p.size, 7 * p.size],
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 1.8 * p.size]
				],
				color: '#a89276',
				alpha: [
					[0, 0.6],
					[1, 0]
				],
				drag: 0.85,
				blend: 'alpha',
				lit: true
			}
		}
	]
}

const sparkBurst: FxDef = {
	about: 'Sparks flung out: steel on steel, a blow on stone, sparks off a hammer',
	tags: ['sparks', 'impact'],
	params: { size: 1, count: 24, color: '#ffd27a', sound: undefined },
	knobs: { size: SIZE, count: { label: 'Sparks', min: 1, max: 200, step: 1 }, color: COLOR, sound: SOUND },
	parts: [
		{
			particles: {
				...art('ember', 'spark'),
				shape: (p) => ({ type: 'sphere', radius: 0.1 * p.size }),
				bursts: (p) => [{ at: 0, count: p.count }],
				lifetime: [0.3, 0.7],
				speed: (p) => [3 * p.size, 8 * p.size],
				size: [[0, 0.1, 0.2]],
				stretch: [4, 7],
				billboard: 'stretched',
				color: (p) => [
					[0, '#ffffff'],
					[0.3, p.color],
					[1, shade(p.color, 0.6, 0)]
				],
				gravity: 9
			}
		},
		{
			particles: {
				...art('flare', 'flare'),
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.1,
				speed: 0,
				size: (p) => 0.8 * p.size,
				color: (p) => p.color
			}
		},
		{ sound: (p) => p.sound }
	]
}

const puff: FxDef = {
	about: 'One puff of smoke: a shot fired, something landing, a unit appearing',
	tags: ['smoke'],
	params: { size: 1, color: '#bdb6aa', amount: 10 },
	knobs: { size: SIZE, color: COLOR, amount: { label: 'Puffs', min: 1, max: 60, step: 1 } },
	parts: [
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'sphere', radius: 0.3 * p.size }),
				bursts: (p) => [{ at: 0, count: p.amount }],
				lifetime: [0.9, 1.7],
				speed: (p) => [0.6 * p.size, 1.6 * p.size],
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 1.8 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0.8],
					[1, 0]
				],
				angle: [0, 6.28],
				drag: 0.6,
				blend: 'alpha',
				lit: true,
				wind: 0.6
			}
		}
	]
}

const leaves: FxDef = {
	about: 'Leaves flung up and fluttering down: one pushing into a bush (`FoliageLook.leaves`), a tree struck',
	tags: ['nature', 'leaves'],
	params: { size: 1, amount: 10, color: '#4f7a2a', tint: '#a8a03a' },
	knobs: {
		size: SIZE,
		amount: { label: 'Leaves', min: 1, max: 60, step: 1 },
		color: COLOR,
		tint: { label: 'Tint', about: 'The colour of the odd dry leaf among them' }
	},
	parts: [
		{
			offset: (p) => [0, 0.7 * p.size, 0],
			particles: {
				texture: 'leaf',
				shape: (p) => ({ type: 'sphere', radius: 0.45 * p.size }),
				direction: [
					[-1, 0.6, -1],
					[1, 1.4, 1]
				],
				bursts: (p) => [{ at: 0, count: p.amount }],
				lifetime: [1.2, 2.2],
				speed: (p) => [1.2 * p.size, 2.6 * p.size],
				size: (p) => [[0, 0.16 * p.size, 0.26 * p.size]],
				color: (p) => [[0, p.color, p.tint]],
				alpha: [
					[0, 1],
					[0.8, 1],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-6, 6],
				gravity: 2.2,
				drag: 1.4,
				blend: 'alpha',
				lit: true,
				wind: 1
			}
		}
	]
}

const chimney: FxDef = {
	...smoke,
	about: 'Thin smoke from a chimney, a pipe, a lamp',
	tags: ['smoke'],
	params: { size: 0.45, darkness: 0.35, rate: 4, color: '#9c968e' }
}

const smokeTrail: FxDef = {
	about: 'Smoke left behind what flies or burns as it moves: a rocket, a flaming piece. Played on a unit or moved, it is left behind',
	tags: ['smoke', 'trail'],
	params: { size: 1, rate: 30, color: '#57524c' },
	knobs: { size: SIZE, rate: { label: 'Puffs a second', min: 0, max: 120, step: 1 }, color: COLOR },
	parts: [
		{
			particles: {
				...SMOKE_ART,
				rate: (p) => p.rate,
				lifetime: [0.9, 1.6],
				speed: [0.1, 0.4],
				direction: [
					[-1, 0.5, -1],
					[1, 1, 1]
				],
				size: (p) => [
					[0, 0.3 * p.size],
					[1, 1.2 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0.7],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				lit: true,
				wind: 0.6
			}
		}
	]
}

const torch: FxDef = {
	...fire,
	about: 'A torch’s flame: small, flickering, with its light',
	tags: ['fire', 'light'],
	params: { size: 0.35, color: '#ffb24a', tint: '#ff5a18', rate: 40, light: 1.1, smoke: { darkness: 0.3, rate: 3 }, embers: false }
}

const campfire: FxDef = {
	...fire,
	about: 'A campfire: flames, embers, a warm light and a little smoke',
	tags: ['fire', 'light'],
	params: { size: 0.7, color: '#ffae45', tint: '#ff4e12', rate: 45, light: 1.8, smoke: { darkness: 0.45, rate: 6 }, embers: true }
}

const burningGround: FxDef = {
	about: 'The ground on fire over a radius: low flames all over it, smoke, a light, scorched where it burnt',
	tags: ['fire', 'burning'],
	params: { radius: 2, color: '#ffa640', tint: '#ff4010', rate: 25, light: 1.6, scorch: true },
	knobs: {
		radius: { label: 'Radius', min: 0.5, max: 20, step: 0.5 },
		color: COLOR,
		tint: { label: 'Tint' },
		rate: { label: 'Flames a second a cell', min: 0, max: 100, step: 1 },
		light: { label: 'Light', min: 0, max: 6, step: 0.1 },
		scorch: { label: 'Scorch', about: 'Whether the ground is left scorched' }
	},
	parts: [
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'ground', radius: p.radius }),
				rate: (p) => p.rate * p.radius * p.radius,
				lifetime: [0.4, 0.9],
				speed: [0.4, 1.2],
				direction: [0, 1, 0],
				size: [
					[0, 0.8, 1.1],
					[0.4, 1, 1.3],
					[1, 0.2, 0.35]
				],
				color: (p) => [
					[0, p.color],
					[0.55, p.tint],
					[1, shade(p.tint, 0.4, 0)]
				],
				alpha: [
					[0, 0.5],
					[0.15, 0.95],
					[1, 0]
				],
				blend: 'alpha',
				billboard: 'up',
				noise: 0.3,
				wind: 0.4
			}
		},
		{ fx: smoke, offset: [0, 0.6, 0], params: (p) => ({ size: Math.max(0.6, p.radius * 0.5), darkness: 0.7, rate: 3 * p.radius }) },
		{
			offset: [0, 0.8, 0],
			light: { color: (p) => p.color, intensity: (p) => p.light, range: (p) => 3 + p.radius * 2.5, flicker: 0.3, fade: 1 },
			when: (p) => p.light > 0
		},
		{ decal: { ...art('scorch', 'stain'), size: (p) => p.radius * 2.3, color: [0.05, 0.04, 0.03, 0.75], time: 60 }, when: (p) => p.scorch }
	]
}

const glow: FxDef = {
	about: 'A soft glowing orb, breathing, with its light: a wisp, a rune’s heart, a lantern of magic',
	tags: ['magic', 'light'],
	params: { size: 1, color: '#7fd0ff', light: 1, height: 1 },
	knobs: {
		size: SIZE,
		color: COLOR,
		light: { label: 'Light', min: 0, max: 6, step: 0.1 },
		height: { label: 'Height', about: 'How far over the ground', min: 0, max: 10, step: 0.1 }
	},
	parts: [
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				...art('glow', 'dot'),
				rate: 6,
				lifetime: [1.2, 1.6],
				speed: 0,
				size: (p) => [
					[0, 0.6 * p.size],
					[0.5, 1.2 * p.size],
					[1, 0.6 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0],
					[0.5, 0.8],
					[1, 0]
				],
				prewarm: 1.5
			}
		},
		{
			offset: (p) => [0, p.height, 0],
			light: {
				color: (p) => p.color,
				intensity: (p) => p.light,
				range: (p) => 5 * p.size,
				flicker: { amount: 0.15, speed: 0.4 },
				fadeIn: 0.4,
				fade: 0.6
			},
			when: (p) => p.light > 0
		}
	]
}

const sparkle: FxDef = {
	about: 'Twinkles of light around something: treasure, a blessing, a charm',
	tags: ['magic', 'sparkle'],
	params: { size: 1, color: '#fff2a0', rate: 14 },
	knobs: { size: SIZE, color: COLOR, rate: { label: 'Twinkles a second', min: 0, max: 100, step: 1 } },
	parts: [
		{
			particles: {
				...art('flare', 'flare'),
				shape: (p) => ({ type: 'sphere', radius: 0.7 * p.size }),
				rate: (p) => p.rate,
				lifetime: [0.4, 0.9],
				speed: [0, 0.2],
				size: (p) => [
					[0, 0],
					[0.4, 0.35 * p.size, 0.5 * p.size],
					[1, 0]
				],
				angle: [0, 6.28],
				color: (p) => p.color
			}
		}
	]
}

const aura: FxDef = {
	about: 'A ring of light under a unit, turning, with motes rising off it: a buff, a hero’s presence',
	tags: ['magic', 'buff'],
	params: { size: 1, color: '#ffd76a' },
	knobs: { size: SIZE, color: COLOR },
	parts: [
		{
			offset: [0, 0.08, 0],
			particles: {
				...art('rune', 'ring'),
				rate: 1.5,
				lifetime: 2,
				speed: 0,
				billboard: 'flat',
				size: (p) => 2.2 * p.size,
				rotation: 0.6,
				color: (p) => p.color,
				alpha: [
					[0, 0],
					[0.3, 0.8],
					[0.7, 0.8],
					[1, 0]
				],
				prewarm: 2,
				local: true
			}
		},
		{
			particles: {
				...art('ember', 'dot'),
				shape: (p) => ({ type: 'cylinder', radius: 0.9 * p.size, height: 0.1, rim: true }),
				direction: [0, 1, 0],
				rate: 10,
				lifetime: [0.8, 1.4],
				speed: [0.5, 1.2],
				size: [[0, 0.06, 0.14]],
				color: (p) => p.color,
				local: true
			}
		}
	]
}

const beam: FxDef = {
	about: 'A pillar of light coming down from the sky: a blessing, a summoning, a target marked from above',
	tags: ['magic', 'light'],
	params: { size: 1, color: '#fff4c0', height: 12, light: 3 },
	knobs: { size: SIZE, color: COLOR, height: { label: 'Height', min: 1, max: 40, step: 0.5 }, light: { label: 'Light', min: 0, max: 10, step: 0.1 } },
	parts: [
		{
			particles: {
				...art('ember', 'spark'),
				shape: (p) => ({ type: 'cylinder', radius: 0.45 * p.size, height: 0.2 }),
				direction: [0, 1, 0],
				rate: (p) => 60 * p.size,
				lifetime: (p) => [p.height / 14, p.height / 10],
				speed: [10, 14],
				size: (p) => [[0, 0.25 * p.size, 0.5 * p.size]],
				stretch: [4, 8],
				billboard: 'stretched',
				color: (p) => [
					[0, '#ffffff'],
					[1, shade(p.color, 1, 0)]
				]
			}
		},
		{
			offset: [0, 0.06, 0],
			particles: {
				...art('glow', 'dot'),
				rate: 4,
				lifetime: 1,
				speed: 0,
				billboard: 'flat',
				size: (p) => 2.4 * p.size,
				color: (p) => p.color,
				prewarm: 1
			}
		},
		{
			offset: [0, 1.5, 0],
			light: { color: (p) => p.color, intensity: (p) => p.light, range: (p) => 7 * p.size, fadeIn: 0.2, fade: 0.5 },
			when: (p) => p.light > 0
		}
	]
}

const portal: FxDef = {
	about: 'A portal: a swirl turning on the ground, motes drawn into it, its light',
	tags: ['magic'],
	params: { size: 1, color: '#b07aff', light: 2 },
	knobs: { size: SIZE, color: COLOR, light: { label: 'Light', min: 0, max: 8, step: 0.1 } },
	parts: [
		{
			offset: [0, 0.08, 0],
			particles: {
				...art('swirl', 'ring'),
				rate: 3,
				lifetime: 1.6,
				speed: 0,
				billboard: 'flat',
				angle: [0, 6.28],
				rotation: 2.5,
				size: (p) => [
					[0, 3.2 * p.size],
					[1, 2 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0],
					[0.3, 0.9],
					[1, 0]
				],
				prewarm: 2
			}
		},
		{
			particles: {
				...art('ember', 'dot'),
				shape: (p) => ({ type: 'cylinder', radius: 1.6 * p.size, height: 1.5, rim: true }),
				direction: [0, 0.3, 0],
				rate: 24,
				lifetime: [0.6, 1],
				speed: [0.2, 0.6],
				size: [[0, 0.08, 0.16]],
				color: (p) => p.color,
				velocity: [1, 0.1],
				noise: 0.6
			}
		},
		{
			offset: [0, 1, 0],
			light: { color: (p) => p.color, intensity: (p) => p.light, range: (p) => 6 * p.size, flicker: 0.1, fadeIn: 0.5, fade: 0.8 },
			when: (p) => p.light > 0
		}
	]
}

const lightning: FxDef = {
	about: 'A bolt of lightning striking: the bolt, a flash of light, sparks where it hits, the view shaken',
	tags: ['magic', 'lightning', 'storm'],
	params: { size: 1, color: '#bfe0ff', light: 8, shake: 0.4, sound: undefined },
	knobs: {
		size: SIZE,
		color: COLOR,
		light: { label: 'Light', min: 0, max: 20, step: 0.5 },
		shake: { label: 'Shake', min: 0, max: 3, step: 0.1 },
		sound: SOUND
	},
	parts: [
		{
			offset: (p) => [0, 5 * p.size, 0],
			particles: {
				...art('bolt', 'spark'),
				bursts: [
					{ at: 0, count: 1 },
					{ at: 0.08, count: 1 },
					{ at: 0.18, count: 1 }
				],
				lifetime: [0.08, 0.14],
				speed: 0,
				size: (p) => [[0, 10 * p.size, 11 * p.size]],
				billboard: 'up',
				angle: [-0.15, 0.15],
				color: (p) => p.color
			}
		},
		{ fx: sparkBurst, params: (p) => ({ size: p.size, color: p.color, count: 20 }) },
		{
			offset: [0, 3, 0],
			light: { color: (p) => p.color, intensity: (p) => p.light, range: (p) => 14 * p.size, fade: 0.35 },
			for: 0.05,
			when: (p) => p.light > 0
		},
		{ shake: (p) => ({ strength: p.shake, time: 0.2 }), when: (p) => p.shake > 0 },
		{ decal: { ...art('scorch', 'stain'), size: (p) => 1.6 * p.size, color: [0.06, 0.05, 0.06, 0.8], time: 20 } },
		{ sound: (p) => p.sound }
	]
}

const frost: FxDef = {
	about: 'Frost: a burst of cold, glinting ice and a pale ring of rime left on the ground',
	tags: ['magic', 'ice', 'cold'],
	params: { size: 1, color: '#bfeaff' },
	knobs: { size: SIZE, color: COLOR },
	parts: [
		{
			particles: {
				...art('flare', 'flare'),
				shape: (p) => ({ type: 'hemisphere', radius: 0.8 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(30 * p.size) }],
				lifetime: [0.5, 1.1],
				speed: (p) => [0.6 * p.size, 2 * p.size],
				size: [[0, 0.15, 0.35]],
				angle: [0, 6.28],
				color: (p) => p.color,
				drag: 0.5
			}
		},
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ring', radius: 0.6 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(14 * p.size) }],
				lifetime: [1, 1.8],
				speed: (p) => [1 * p.size, 2.5 * p.size],
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 1.6 * p.size]
				],
				color: '#e6f6ff',
				alpha: [
					[0, 0.6],
					[1, 0]
				],
				drag: 0.8,
				blend: 'alpha'
			}
		},
		{ decal: { ...art('scorch', 'stain'), size: (p) => 3 * p.size, color: (p) => shade(p.color, 1.1, 0.55), time: 12 } }
	]
}

const poisonCloud: FxDef = {
	about: 'A cloud of poison lying low over the ground, drifting',
	tags: ['magic', 'poison', 'gas'],
	params: { radius: 2.5, color: '#b8f060', rate: 12 },
	knobs: { radius: { label: 'Radius', min: 0.5, max: 20, step: 0.5 }, color: COLOR, rate: { label: 'Puffs a second', min: 0, max: 80, step: 1 } },
	parts: [
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ground', radius: p.radius }),
				rate: (p) => p.rate * Math.max(1, p.radius / 2),
				lifetime: [2.5, 4.5],
				speed: [0.1, 0.35],
				direction: [
					[-0.3, 0.4, -0.3],
					[0.3, 1, 0.3]
				],
				size: [
					[0, 1, 1.4],
					[1, 2.4, 3.2]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0],
					[0.25, 0.75],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-0.3, 0.3],
				blend: 'alpha',
				noise: 0.3,
				wind: 0.5,
				prewarm: 3
			}
		}
	]
}

const splash: FxDef = {
	about: 'A splash in water: drops thrown up and a ring of ripple',
	tags: ['water'],
	params: { size: 1, color: '#d6ecff', sound: undefined },
	knobs: { size: SIZE, color: COLOR, sound: SOUND },
	parts: [
		{
			particles: {
				texture: 'drop',
				shape: (p) => ({ type: 'hemisphere', radius: 0.3 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(24 * p.size) }],
				lifetime: [0.4, 0.8],
				speed: (p) => [2 * p.size, 4.5 * p.size],
				size: [[0, 0.08, 0.16]],
				billboard: 'stretched',
				stretch: [1.5, 2.5],
				color: (p) => p.color,
				gravity: 9.8,
				blend: 'alpha'
			}
		},
		{
			offset: [0, 0.04, 0],
			particles: {
				...art('ring', 'ring'),
				bursts: [{ at: 0, count: 2 }],
				lifetime: [0.8, 1.2],
				speed: 0,
				billboard: 'flat',
				size: (p) => [
					[0, 0.3 * p.size],
					[1, 2.4 * p.size]
				],
				color: (p) => p.color
			}
		},
		{ sound: (p) => p.sound }
	]
}

const ripple: FxDef = {
	about: 'Rings spreading on still water: a fountain, a spring, something under the surface',
	tags: ['water'],
	params: { size: 1, color: '#d6ecff', rate: 1.2 },
	knobs: { size: SIZE, color: COLOR, rate: { label: 'Rings a second', min: 0, max: 10, step: 0.1 } },
	parts: [
		{
			offset: [0, 0.04, 0],
			particles: {
				...art('ring', 'ring'),
				shape: (p) => ({ type: 'ground', radius: 0.5 * p.size }),
				rate: (p) => p.rate,
				lifetime: [1.4, 2],
				speed: 0,
				billboard: 'flat',
				size: (p) => [
					[0, 0.2 * p.size],
					[1, 2 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0.7],
					[1, 0]
				],
				prewarm: 2
			}
		}
	]
}

const mist: FxDef = {
	about: 'Mist lying low over an area: a waterfall’s spray, a marsh, a haunted glade',
	tags: ['water', 'fog'],
	params: { radius: 3, color: '#eef4f8', rate: 6, opacity: 0.3 },
	knobs: {
		radius: { label: 'Radius', min: 0.5, max: 30, step: 0.5 },
		color: COLOR,
		rate: { label: 'Puffs a second', min: 0, max: 60, step: 1 },
		opacity: { label: 'Opacity', min: 0, max: 1, step: 0.05 }
	},
	parts: [
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ground', radius: p.radius }),
				rate: (p) => p.rate * Math.max(1, p.radius / 3),
				lifetime: [4, 7],
				speed: [0.05, 0.2],
				size: [
					[0, 2, 3],
					[1, 3.5, 5]
				],
				color: (p) => p.color,
				alpha: (p) => [
					[0, 0],
					[0.3, p.opacity],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-0.1, 0.1],
				blend: 'alpha',
				lit: true,
				wind: 0.4,
				soft: 0.6,
				prewarm: 5
			}
		}
	]
}

/** The brightest a pool's colour is: a little over the client's own blood */
const POOL_BRIGHTEST = 0.24

/** The colour of what lies deep on the ground: the drops' own, however bright they fly, no brighter than a pool of blood is */
function pooled(color: FxColor, much: number, alpha: number): [number, number, number, number] {
	const [r, g, b] = shade(color, 1)
	const less = Math.min(1, POOL_BRIGHTEST / Math.max(r, g, b, 1e-6)) * much
	return [r * less, g * less, b * less, alpha]
}

const bloodPool: FxDef = {
	about: 'A pool of blood on the ground, drying away (the client’s blood plays it)',
	tags: ['blood', 'decal'],
	params: { size: 1.1, color: '#730508', seconds: 30 },
	knobs: { size: SIZE, color: COLOR, seconds: { label: 'Seconds', about: 'How long it lies', min: 1, max: 300, step: 1 } },
	parts: [
		// what ran out from it, thin and ragged, and the pool itself, darker to its middle
		{ decal: { texture: 'splat', size: (p) => 1.5 * p.size, color: (p) => pooled(p.color, 0.75, 0.6), time: (p) => p.seconds } },
		{ decal: { texture: 'stain', size: (p) => p.size, color: (p) => pooled(p.color, 1, 0.8), time: (p) => p.seconds } },
		{ decal: { texture: 'stain', size: (p) => 0.62 * p.size, color: (p) => pooled(p.color, 0.6, 0.7), time: (p) => p.seconds } }
	]
}

/*
 * The detailed ones (2026-10-15): healing, a ring of impact, a trail of fire, an essence of intertwining ribbons, a
 * sunburst, a cloud of gas with bubbles, a fireball, and blood: sprayed, burst, splattered. Each made of the same parts
 * as the rest, every knob said.
 */

const LIGHT: KnobInfo = { label: 'Light', about: 'How bright its light is: 0 for none', min: 0, max: 10, step: 0.1 }

/** A ribbon of healing light winding up a unit, sparkles left off its head: the `index`th of two */
function healSpiral(index: number): FxPart[] {
	const orbit = (p: FxParams) => ({
		radius: [
			[0, 0.75 * p.size],
			[1, 0.35 * p.size]
		] as const,
		turns: 1.3,
		phase: index / 2,
		height: [
			[0, 0.05],
			[1, 2.3 * p.size]
		] as const
	})
	return [
		{
			for: 1.1,
			when: (p) => !!p.spirals,
			orbit,
			trail: {
				// laid over, so it shows on bright ground by day; its heart, after it, added
				color: (p) => shade(p.color, 0.8, 0.85),
				width: (p) => 0.16 * p.size,
				time: 0.57,
				soft: true,
				strength: [
					[0, 0],
					[0.1, 1],
					[0.75, 0.8],
					[1, 0]
				]
			}
		},
		{
			for: 1.1,
			when: (p) => !!p.spirals,
			orbit,
			trail: {
				color: (p) => p.accent,
				width: (p) => 0.03 * p.size,
				time: 0.4,
				soft: true,
				blend: 'add',
				strength: [
					[0, 0],
					[0.1, 1],
					[1, 0]
				]
			}
		},
		{
			for: 1.1,
			when: (p) => !!p.spirals,
			orbit,
			particles: {
				...art('flare', 'flare'),
				rate: 40,
				lifetime: [0.4, 0.8],
				speed: [0, 0.2],
				size: (p) => [
					[0, 0],
					[0.2, 0.14 * p.size, 0.24 * p.size],
					[1, 0]
				],
				angle: [0, 6.28],
				color: (p) => [
					[0, p.accent],
					[0.5, p.color],
					[1, shade(p.color, 1, 0)]
				],
				gravity: -0.3
			}
		}
	]
}

const heal: FxDef = {
	about:
		'Healing: ribbons of light winding up a unit, a column of light, rings rising, motes and crosses of light, a glow at its feet, a soft green light, the unit flashed green',
	tags: ['magic', 'heal', 'buff'],
	params: { size: 1, color: '#42ff6e', accent: '#f0ffd0', rate: 40, light: 2.2, rings: 3, spirals: true, crosses: true, sound: undefined },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The green of it' },
		accent: { label: 'Accent', about: 'Its bright heart: the ribbons’ core, the rings’ and the motes’ first colour' },
		rate: { label: 'Motes a second', min: 0, max: 200, step: 1 },
		light: LIGHT,
		rings: { label: 'Rings', about: 'How many rings rise up the unit', min: 0, max: 6, step: 1 },
		spirals: { label: 'Ribbons', about: 'Whether ribbons of light wind up the unit' },
		crosses: { label: 'Crosses', about: 'Whether crosses of light rise with the motes' },
		sound: SOUND
	},
	length: 2,
	parts: [
		// a glow on the ground at its feet, and a ring flung out over it
		{
			offset: [0, 0.05, 0],
			particles: {
				texture: 'soft',
				billboard: 'flat',
				bursts: [{ at: 0, count: 2 }],
				lifetime: 1.8,
				speed: 0,
				size: (p) => [
					[0, 1.2 * p.size],
					[0.25, 3 * p.size],
					[1, 2.6 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0],
					[0.15, 0.85],
					[1, 0]
				]
			}
		},
		// and laid over the ground, darker, so it shows on bright ground by day
		{
			offset: [0, 0.04, 0],
			particles: {
				texture: 'soft',
				billboard: 'flat',
				bursts: [{ at: 0, count: 1 }],
				lifetime: 1.8,
				speed: 0,
				size: (p) => [
					[0, 1.4 * p.size],
					[0.25, 2.6 * p.size],
					[1, 2.2 * p.size]
				],
				color: (p) => shade(p.color, 0.55),
				alpha: [
					[0, 0],
					[0.15, 0.5],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		{
			offset: [0, 0.07, 0],
			particles: {
				...art('ring', 'ring'),
				billboard: 'flat',
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.8,
				speed: 0,
				size: (p) => [
					[0, 0.4 * p.size],
					[1, 4 * p.size]
				],
				color: (p) => [
					[0, p.accent],
					[0.4, p.color],
					[1, shade(p.color, 1, 0)]
				]
			}
		},
		// a column of light, shimmering
		{
			for: 1.1,
			particles: {
				texture: 'streak',
				shape: (p) => ({ type: 'cylinder', radius: 0.3 * p.size, height: 0.1 }),
				direction: [0, 1, 0],
				rate: 14,
				lifetime: [0.5, 0.8],
				speed: [0.2, 0.5],
				size: (p) => [
					[0, 2.4 * p.size],
					[1, 3 * p.size]
				],
				stretch: [0.45, 0.6],
				billboard: 'up',
				color: (p) => [
					[0, p.accent],
					[1, p.color]
				],
				alpha: [
					[0, 0],
					[0.3, 0.45],
					[1, 0]
				]
			},
			offset: (p) => [0, 1.1 * p.size, 0]
		},
		// rings of light rising up the unit, one after another, closing in
		{
			offset: [0, 0.1, 0],
			particles: {
				texture: 'ring',
				billboard: 'flat',
				bursts: (p) => Array.from({ length: Math.max(0, Math.round(p.rings)) }, (_, i) => ({ at: 0.1 + i * 0.22, count: 1 })),
				direction: [0, 1, 0],
				lifetime: 1.1,
				speed: (p) => 2 * p.size,
				velocity: [1, 0.3],
				size: (p) => [
					[0, 2.2 * p.size],
					[1, 1 * p.size]
				],
				color: (p) => [
					[0, p.accent],
					[0.35, p.color],
					[1, shade(p.color, 1, 0)]
				],
				alpha: [
					[0, 0],
					[0.12, 1],
					[1, 0]
				]
			}
		},
		...healSpiral(0),
		...healSpiral(1),
		// motes of light, swirling up
		{
			for: 1.3,
			particles: {
				...art('flare', 'flare'),
				shape: (p) => ({ type: 'cylinder', radius: 0.8 * p.size, height: 0.6 }),
				direction: [0, 1, 0],
				rate: (p) => p.rate * p.size,
				lifetime: [0.8, 1.4],
				speed: (p) => [0.6 * p.size, 1.5 * p.size],
				size: (p) => [
					[0, 0],
					[0.2, 0.2 * p.size, 0.38 * p.size],
					[1, 0]
				],
				color: (p) => [
					[0, p.accent],
					[0.4, p.color],
					[1, shade(p.color, 1, 0)]
				],
				angle: [0, 6.28],
				gravity: -0.6,
				noise: 0.45
			}
		},
		// crosses of light rising
		{
			for: 1.2,
			when: (p) => !!p.crosses,
			particles: {
				texture: 'plus',
				shape: (p) => ({ type: 'cylinder', radius: 0.75 * p.size, height: 1.2 }),
				direction: [0, 1, 0],
				rate: (p) => 6 * p.size,
				lifetime: [1, 1.4],
				speed: (p) => [0.5 * p.size, 0.9 * p.size],
				size: (p) => [
					[0, 0],
					[0.2, 0.4 * p.size],
					[0.8, 0.32 * p.size],
					[1, 0]
				],
				color: (p) => [
					[0, p.accent],
					[0.5, p.color]
				],
				alpha: [
					[0, 0],
					[0.2, 1],
					[1, 0]
				],
				angle: [-0.15, 0.15]
			}
		},
		{
			when: (p) => p.light > 0,
			offset: [0, 1.2, 0],
			for: 1.1,
			light: { color: (p) => p.color, intensity: (p) => p.light, range: (p) => 5 * p.size, fadeIn: 0.2, fade: 0.9 }
		},
		{ flash: { color: (p) => p.color, time: 0.4 } },
		{ sound: (p) => p.sound }
	]
}

const impactRing: FxDef = {
	about: 'A ring of impact: a flash, a bright ring and a second after it racing out over the ground, dust and sparks flung low, the ground cracked',
	tags: ['impact', 'blast', 'magic'],
	params: { size: 1, color: '#ffe4a8', tint: '#ff8a2a', speed: 1, light: 3, shake: 0.35, dust: true, sparks: true, crack: true, sound: undefined },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The ring’s' },
		tint: { label: 'Tint', about: 'Its edge, the second ring and the sparks' },
		speed: { label: 'Speed', about: 'How fast the rings race out, 1 as made', min: 0.2, max: 4, step: 0.1 },
		light: LIGHT,
		shake: { label: 'Shake', about: 'How hard the view shakes: 0 for not', min: 0, max: 3, step: 0.1 },
		dust: { label: 'Dust', about: 'Whether dust and bits are flung out' },
		sparks: { label: 'Sparks', about: 'Whether sparks fly low over the ground' },
		crack: { label: 'Crack', about: 'Whether the ground is left cracked' },
		sound: SOUND
	},
	parts: [
		{
			offset: (p) => [0, 0.4 * p.size, 0],
			particles: {
				...art('flare', 'flare'),
				bursts: [{ at: 0, count: 2 }],
				lifetime: [0.12, 0.2],
				speed: 0,
				size: (p) => [[0, 3.4 * p.size, 4.4 * p.size]],
				color: '#ffffff'
			}
		},
		// a dome of light, gone in a moment
		{
			offset: (p) => [0, 0.3 * p.size, 0],
			particles: {
				texture: 'soft',
				bursts: [{ at: 0, count: 1 }],
				lifetime: 0.3,
				speed: 0,
				size: (p) => [
					[0, 1.5 * p.size],
					[1, 4 * p.size]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0.9],
					[1, 0]
				]
			}
		},
		// the glow where it struck
		{
			offset: [0, 0.08, 0],
			particles: {
				texture: 'soft',
				billboard: 'flat',
				bursts: [{ at: 0, count: 1 }],
				lifetime: (p) => 0.5 / p.speed,
				speed: 0,
				size: (p) => [
					[0, 1 * p.size],
					[1, 3.2 * p.size]
				],
				color: (p) => p.tint,
				alpha: [
					[0, 0.9],
					[1, 0]
				]
			}
		},
		// the ring, and a second, thinner, after it
		{
			offset: [0, 0.12, 0],
			particles: {
				...art('ring', 'ring'),
				billboard: 'flat',
				bursts: [{ at: 0, count: 2 }],
				lifetime: (p) => 0.55 / p.speed,
				speed: 0,
				size: (p) => [
					[0, 0.4 * p.size],
					[0.55, 5.4 * p.size],
					[1, 7 * p.size]
				],
				color: (p) => [
					[0, '#ffffff'],
					[0.3, p.color],
					[1, shade(p.tint, 1, 0)]
				]
			}
		},
		{
			at: 0.07,
			offset: [0, 0.1, 0],
			particles: {
				texture: 'ring',
				billboard: 'flat',
				bursts: [{ at: 0, count: 1 }],
				lifetime: (p) => 0.7 / p.speed,
				speed: 0,
				size: (p) => [
					[0, 0.3 * p.size],
					[1, 6 * p.size]
				],
				color: (p) => [
					[0, p.color],
					[1, shade(p.tint, 1, 0)]
				]
			}
		},
		// dust thrown out along the ground with the ring
		{
			when: (p) => !!p.dust,
			offset: [0, 0.15, 0],
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ring', radius: 0.4 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(40 * Math.sqrt(p.size)) }],
				lifetime: [0.8, 1.5],
				speed: (p) => [5 * p.size * p.speed, 9 * p.size * p.speed],
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 2 * p.size]
				],
				color: '#8f7d64',
				alpha: [
					[0, 0.85],
					[1, 0]
				],
				angle: [0, 6.28],
				drag: 0.88,
				blend: 'alpha',
				lit: true
			}
		},
		{ when: (p) => !!p.dust, particles: { ...dirtBits, color: '#5c4c3a' } },
		// sparks flung low over the ground
		{
			when: (p) => !!p.sparks,
			offset: [0, 0.2, 0],
			particles: {
				...art('ember', 'spark'),
				shape: (p) => ({ type: 'ring', radius: 0.2 * p.size }),
				spread: 0.12,
				bursts: (p) => [{ at: 0, count: Math.round(36 * Math.sqrt(p.size)) }],
				lifetime: [0.25, 0.55],
				speed: (p) => [6 * p.size * p.speed, 12 * p.size * p.speed],
				size: [[0, 0.08, 0.16]],
				stretch: [4, 7],
				billboard: 'stretched',
				color: (p) => [
					[0, '#ffffff'],
					[0.3, p.color],
					[1, shade(p.tint, 1, 0)]
				],
				drag: 0.4,
				gravity: 6
			}
		},
		{ when: (p) => !!p.crack, decal: { texture: 'crack', size: (p) => 2 * p.size, color: [0.12, 0.1, 0.08, 0.75], time: 15 } },
		{ when: (p) => !!p.crack, decal: { ...art('scorch', 'stain'), size: (p) => 2.6 * p.size, color: [0.08, 0.065, 0.05, 0.7], time: 15 } },
		{
			when: (p) => p.light > 0,
			offset: [0, 0.8, 0],
			for: 0.12,
			light: { color: (p) => p.tint, intensity: (p) => p.light, range: (p) => 8 * p.size, fade: 0.4 }
		},
		{ shake: (p) => ({ strength: p.shake * p.size, time: 0.25 }), when: (p) => p.shake > 0 },
		{ sound: (p) => p.sound }
	]
}

const fireTrail: FxDef = {
	about:
		'A trail of fire left behind what moves: low flames that burn out where it passed, embers, smoke, scorched ground, a light that goes with it. Played on a unit, it follows it',
	tags: ['fire', 'trail', 'burning'],
	params: { size: 1, color: '#ffae3c', tint: '#ff3d0c', rate: 70, light: 1.2, smoke: true, embers: true, scorch: true },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The flames’ heart' },
		tint: { label: 'Tint', about: 'The flames’ tips' },
		rate: { label: 'Flames a second', min: 0, max: 300, step: 1 },
		light: LIGHT,
		smoke: { label: 'Smoke', about: 'Whether smoke rises off it' },
		embers: { label: 'Embers', about: 'Whether embers rise off it' },
		scorch: { label: 'Scorch', about: 'Whether the ground it passed is left black for a while' }
	},
	parts: [
		// the ground it passed, black for a while
		{
			when: (p) => !!p.scorch,
			particles: {
				...art('scorch', 'stain'),
				billboard: 'flat',
				shape: (p) => ({ type: 'ground', radius: 0.25 * p.size }),
				rate: 12,
				lifetime: [3, 5],
				speed: 0,
				size: (p) => [[0, 1.1 * p.size, 1.6 * p.size]],
				angle: [0, 6.28],
				color: [0.07, 0.055, 0.045, 0.4],
				alpha: [
					[0, 0],
					[0.05, 1],
					[0.7, 1],
					[1, 0]
				],
				blend: 'alpha',
				lit: true
			}
		},
		// flames left behind, burning out
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'ground', radius: 0.35 * p.size }),
				direction: [0, 1, 0],
				rate: (p) => p.rate * p.size,
				lifetime: [0.45, 0.9],
				speed: (p) => [0.3 * p.size, 0.9 * p.size],
				size: (p) => [
					[0, 0.6 * p.size, 0.9 * p.size],
					[0.3, 1 * p.size, 1.3 * p.size],
					[1, 0.25 * p.size, 0.4 * p.size]
				],
				color: (p) => [
					[0, p.color],
					[0.5, p.tint],
					[1, shade(p.tint, 0.4, 0)]
				],
				alpha: [
					[0, 0.4],
					[0.12, 0.95],
					[1, 0]
				],
				blend: 'alpha',
				billboard: 'up',
				angle: [-0.2, 0.2],
				noise: 0.3,
				gravity: -1.2,
				wind: 0.3
			}
		},
		// their hot heart, added on
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'ground', radius: 0.25 * p.size }),
				direction: [0, 1, 0],
				rate: (p) => p.rate * 0.5 * p.size,
				lifetime: [0.25, 0.5],
				speed: (p) => [0.3 * p.size, 0.8 * p.size],
				size: (p) => [
					[0, 0.45 * p.size],
					[1, 0.15 * p.size]
				],
				color: (p) => [
					[0, '#fff3c0'],
					[1, shade(p.color, 0.8, 0)]
				],
				billboard: 'up',
				gravity: -1
			}
		},
		{
			when: (p) => !!p.embers,
			particles: {
				...art('ember', 'dot'),
				shape: (p) => ({ type: 'cylinder', radius: 0.35 * p.size, height: 0.3 }),
				direction: [
					[-0.3, 1, -0.3],
					[0.3, 1, 0.3]
				],
				rate: (p) => 18 * p.size,
				lifetime: [0.8, 1.6],
				speed: (p) => [0.8 * p.size, 2 * p.size],
				size: [
					[0, 0.06, 0.12],
					[1, 0.02, 0.04]
				],
				color: (p) => [
					[0, '#fff2c0'],
					[0.3, p.color],
					[1, shade(p.tint, 0.5, 0)]
				],
				gravity: -0.8,
				noise: 0.8,
				wind: 0.6
			}
		},
		{
			when: (p) => !!p.smoke,
			offset: (p) => [0, 0.8 * p.size, 0],
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'sphere', radius: 0.3 * p.size }),
				direction: [0, 1, 0],
				rate: (p) => 9 * p.size,
				lifetime: [1.2, 2.2],
				speed: (p) => [0.4 * p.size, 0.9 * p.size],
				size: (p) => [
					[0, 0.5 * p.size],
					[1, 2 * p.size]
				],
				color: '#3c3733',
				alpha: [
					[0, 0],
					[0.15, 0.5],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				lit: true,
				wind: 0.9,
				noise: 0.2
			}
		},
		{
			when: (p) => p.light > 0,
			offset: (p) => [0, 0.7 * p.size, 0],
			light: {
				color: (p) => p.color,
				intensity: (p) => p.light,
				range: (p) => 5 * p.size,
				flicker: { amount: 0.35, speed: 1.6 },
				fadeIn: 0.2,
				fade: 0.6
			}
		}
	]
}

/** The colours of an essence's strands when not given: one each, round again past eight */
const ESSENCE_PALETTE = ['#6ff2ff', '#c48bff', '#ff8fd8', '#8dffb0', '#ffe27a', '#7aa8ff', '#ff9a6b', '#e8f6ff']

/**
 * A strand of an essence: a glow, a ribbon and its bright heart going round the unit on a flattened ring, waving up
 * and down as it goes (crossing over and under its neighbours, loosely braided), sparkles off its head. The `index`th
 * of eight
 */
function strand(index: number): FxPart[] {
	const colorOf = (p: FxParams) => {
		const palette: readonly string[] = Array.isArray(p.palette) && p.palette.length ? p.palette : ESSENCE_PALETTE
		return palette[index % palette.length]
	}
	/** How far into its life it starts to weaken: `fade` seconds before its end */
	const weakens = (p: FxParams) => Math.min(0.95, Math.max(0.1, 1 - p.fade / Math.max(0.1, p.time)))
	const orbit = (p: FxParams) => ({
		// how far out, closing in as it weakens
		radius: [
			[0, 0.7 * p.radius],
			[weakens(p), 0.6 * p.radius],
			[1, 0.15 * p.radius]
		] as const,
		turns: p.turns,
		// spread evenly round
		phase: index / Math.max(1, p.strands),
		// not a round ring: flattened (`flat` of its width deep), turning slowly so it is not always the same way
		depth: 1 - 0.7 * p.flat,
		spin: 0.12 * Math.sign(p.turns || 1),
		// rising over its life, once
		height: [
			[0, 0.35 * p.height],
			[1, 1.5 * p.height]
		] as const,
		wobble: 0.2
	})
	/**
	 * Waving up and down twice a turn, every other strand the other way: each on a way of its own (not following the
	 * one before round the same ring), crossing over one neighbour and under the next four times a turn
	 */
	const wave: [number, number, number] = [0, 0, 0]
	const path = (age: number, _life: number, p: FxParams) => {
		const turn = (index / Math.max(1, p.strands) + p.turns * age) * Math.PI * 2
		wave[1] = Math.sin(2 * turn + Math.PI * index) * 0.3 * p.wave * p.height
		return wave
	}
	const when = (p: FxParams) => p.strands > index
	const strength = (p: FxParams) =>
		[
			[0, 0],
			[0.06, 1],
			[weakens(p), 0.85],
			[1, 0]
		] as const
	return [
		// a wide faint glow about it, the ribbon, and its bright heart
		{
			when,
			orbit,
			path,
			for: (p) => p.time,
			trail: { color: (p) => shade(colorOf(p), 0.6, 0.45), width: (p) => 0.75 * p.width * p.size, time: 0.67, soft: true, strength }
		},
		{
			when,
			orbit,
			path,
			for: (p) => p.time,
			trail: { color: colorOf, width: (p) => 0.3 * p.width * p.size, time: 0.83, soft: true, blend: 'add', strength }
		},
		{
			when,
			orbit,
			path,
			for: (p) => p.time,
			trail: { color: (p) => shade(colorOf(p), 1.4), width: (p) => 0.09 * p.width * p.size, time: 0.67, soft: true, blend: 'add', strength }
		},
		{
			when: (p) => when(p) && p.sparkles > 0,
			orbit,
			path,
			for: (p) => p.time,
			particles: {
				...art('flare', 'flare'),
				rate: (p) => p.sparkles,
				over: {
					rate: (p) => [
						[0, 1],
						[weakens(p), 0.7],
						[1, 0]
					]
				},
				lifetime: [0.5, 1.1],
				speed: [0, 0.3],
				direction: [
					[-1, -0.3, -1],
					[1, 0.5, 1]
				],
				size: (p) => [
					[0, 0],
					[0.15, 0.16 * p.size, 0.3 * p.size],
					[1, 0]
				],
				angle: [0, 6.28],
				color: (p) => [
					[0, '#ffffff'],
					[0.3, colorOf(p)],
					[1, shade(colorOf(p), 1, 0)]
				],
				gravity: 0.3,
				noise: 0.3
			}
		}
	]
}

const essence: FxDef = {
	about:
		'An essence: ribbons of magic going round a unit on a flattened ring, waving up and down over and under each other like loose braids, sparkles trailing off them, weakening, closing in and gone. Played on a unit, it follows it',
	tags: ['magic', 'trail', 'buff', 'sparkle'],
	params: {
		size: 1,
		palette: ESSENCE_PALETTE,
		strands: 5,
		time: 4,
		fade: 1.6,
		turns: 0.8,
		radius: 1,
		flat: 0.5,
		wave: 1,
		height: 1,
		width: 1,
		sparkles: 30,
		light: 1.2
	},
	knobs: {
		size: SIZE,
		palette: { label: 'Colours', about: 'A colour for each strand, round again when there are more strands than colours' },
		strands: { label: 'Strands', about: 'How many ribbons go round, evenly apart', min: 1, max: 8, step: 1 },
		time: { label: 'Seconds', about: 'How long until it is gone', min: 0.5, max: 30, step: 0.5 },
		fade: { label: 'Weakening', about: 'Seconds at its end over which it weakens, closing in, and is gone', min: 0.1, max: 10, step: 0.1 },
		turns: { label: 'Turns a second', about: 'How fast the ribbons go round, the other way under 0', min: -3, max: 3, step: 0.05 },
		radius: { label: 'Reach', about: 'How far out they go round, 1 as made', min: 0.2, max: 4, step: 0.1 },
		flat: { label: 'Flatness', about: 'How flattened their ring is: 0 round, 1 nearly a line', min: 0, max: 1, step: 0.05 },
		wave: {
			label: 'Wave',
			about: 'How far up and down the ribbons wave as they go, over and under each other, 1 as made',
			min: 0,
			max: 3,
			step: 0.05
		},
		height: { label: 'Height', about: 'How high they climb, 1 as made', min: 0, max: 4, step: 0.1 },
		width: { label: 'Width', about: 'How wide the ribbons are, 1 as made', min: 0.2, max: 5, step: 0.1 },
		sparkles: { label: 'Sparkles a second', about: 'Off each ribbon', min: 0, max: 200, step: 1 },
		light: LIGHT
	},
	parts: [
		...Array.from({ length: 8 }, (_, index) => strand(index)).flat(),
		// a soft glow in their middle, fading as they do
		{
			for: (p) => p.time,
			offset: (p) => [0, 0.9 * p.height, 0],
			particles: {
				...art('glow', 'dot'),
				rate: 4,
				over: {
					rate: [
						[0, 1],
						[1, 0]
					]
				},
				lifetime: 1.2,
				speed: 0,
				local: true,
				size: (p) => [
					[0, 0.8 * p.size * p.radius],
					[1, 1.4 * p.size * p.radius]
				],
				color: (p) => (Array.isArray(p.palette) && p.palette[0]) || ESSENCE_PALETTE[0],
				alpha: [
					[0, 0],
					[0.4, 0.3],
					[1, 0]
				]
			}
		},
		{
			when: (p) => p.light > 0,
			for: (p) => p.time,
			offset: (p) => [0, 1 * p.height, 0],
			light: {
				color: (p) => (Array.isArray(p.palette) && p.palette[0]) || ESSENCE_PALETTE[0],
				intensity: (p) => p.light,
				range: (p) => 4 * p.size,
				fadeIn: 0.3,
				fade: 1.2
			}
		}
	]
}

const sunburst: FxDef = {
	about:
		'Sunshine breaking out around a unit: turning rays of light, rays shooting out, a bright heart, the ground lit, motes in the light, a warm light. Played on a unit, it follows it',
	tags: ['magic', 'light', 'buff', 'holy'],
	params: { size: 1, color: '#ffe9a0', tint: '#ffb43c', rays: 22, spin: 0.25, height: 1.1, light: 3 },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The light’s' },
		tint: { label: 'Tint', about: 'Its warm edge' },
		rays: { label: 'Rays a second', about: 'Rays shooting out', min: 0, max: 120, step: 1 },
		spin: { label: 'Spin', about: 'How fast the rays turn, radians a second', min: -3, max: 3, step: 0.05 },
		height: { label: 'Height', about: 'How high over the ground its heart is', min: 0, max: 6, step: 0.1 },
		light: LIGHT
	},
	parts: [
		// rays turning about its heart, two the other way of each other
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'rays',
				rate: 1.2,
				lifetime: 2.6,
				speed: 0,
				prewarm: 2.6,
				angle: [0, 6.28],
				rotation: (p) => p.spin,
				size: (p) => [
					[0, 3.2 * p.size],
					[0.5, 3.9 * p.size],
					[1, 3.2 * p.size]
				],
				color: (p) => [
					[0, p.tint],
					[0.5, p.color],
					[1, p.tint]
				],
				alpha: [
					[0, 0],
					[0.3, 0.55],
					[0.7, 0.55],
					[1, 0]
				]
			}
		},
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'rays',
				rate: 0.9,
				lifetime: 3.2,
				speed: 0,
				prewarm: 3.2,
				angle: [0, 6.28],
				rotation: (p) => -0.6 * p.spin,
				size: (p) => [
					[0, 4.4 * p.size],
					[1, 5 * p.size]
				],
				color: (p) => p.tint,
				alpha: [
					[0, 0],
					[0.4, 0.45],
					[1, 0]
				],
				// laid over what is behind, not added: it shows on bright ground by day too
				blend: 'alpha'
			}
		},
		// rays shooting out
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'streak',
				shape: (p) => ({ type: 'sphere', radius: 0.3 * p.size, rim: true }),
				rate: (p) => p.rays,
				lifetime: [0.5, 0.9],
				speed: (p) => [2.5 * p.size, 4 * p.size],
				size: (p) => [
					[0, 0.1 * p.size],
					[1, 0.18 * p.size]
				],
				stretch: [9, 14],
				billboard: 'stretched',
				color: (p) => [
					[0, '#ffffff'],
					[0.3, p.color],
					[1, shade(p.tint, 1, 0)]
				],
				alpha: [
					[0, 0],
					[0.15, 1],
					[1, 0]
				],
				drag: 0.4,
				prewarm: 1
			}
		},
		// its bright heart, breathing
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				...art('glow', 'dot'),
				rate: 4,
				lifetime: 1,
				speed: 0,
				prewarm: 1,
				size: (p) => [
					[0, 1.3 * p.size],
					[0.5, 1.8 * p.size],
					[1, 1.3 * p.size]
				],
				color: '#fffbe6',
				alpha: [
					[0, 0],
					[0.5, 0.8],
					[1, 0]
				]
			}
		},
		// the ground lit around it
		{
			offset: [0, 0.05, 0],
			particles: {
				texture: 'rays',
				billboard: 'flat',
				rate: 0.6,
				lifetime: 3.5,
				speed: 0,
				prewarm: 3.5,
				angle: [0, 6.28],
				rotation: (p) => 0.5 * p.spin,
				size: (p) => 5 * p.size,
				color: (p) => p.tint,
				alpha: [
					[0, 0],
					[0.4, 0.4],
					[1, 0]
				],
				blend: 'alpha'
			}
		},
		{
			offset: [0, 0.04, 0],
			particles: {
				texture: 'soft',
				billboard: 'flat',
				rate: 0.8,
				lifetime: 2.5,
				speed: 0,
				prewarm: 2.5,
				size: (p) => 4 * p.size,
				color: (p) => p.tint,
				alpha: [
					[0, 0],
					[0.4, 0.45],
					[1, 0]
				]
			}
		},
		// motes floating in the light
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				...art('flare', 'flare'),
				shape: (p) => ({ type: 'sphere', radius: 1.6 * p.size }),
				rate: 12,
				lifetime: [1.5, 2.5],
				speed: [0, 0.2],
				size: [
					[0, 0],
					[0.3, 0.07, 0.12],
					[1, 0]
				],
				color: (p) => p.color,
				noise: 0.2,
				prewarm: 2
			}
		},
		{
			when: (p) => p.light > 0,
			offset: (p) => [0, p.height, 0],
			light: {
				color: (p) => p.color,
				intensity: (p) => p.light,
				range: (p) => 8 * p.size,
				flicker: { amount: 0.08, speed: 0.3 },
				fadeIn: 0.4,
				fade: 0.8
			}
		}
	]
}

/** A bubble's end: a ring of its skin, or drops of it */
const pops: ParticleDef[] = [
	{
		texture: 'ring',
		billboard: 'camera',
		bursts: [{ at: 0, count: 1 }],
		lifetime: 0.18,
		speed: 0,
		size: [0.25, 0.65],
		color: (p) => p.tint,
		alpha: [1, 0]
	},
	{
		texture: 'dot',
		shape: { type: 'sphere', radius: 0.08 },
		bursts: [{ at: 0, count: 6 }],
		lifetime: [0.2, 0.45],
		speed: [0.6, 1.5],
		size: [0.07, 0.02],
		color: (p) => p.tint,
		gravity: 3
	}
]

const gasCloud: FxDef = {
	about:
		'A circle of poisonous gas: thick green gas rolling low, a sickly glow inside it, fumes rising, bubbles welling up from the ground and popping, its edge marked',
	tags: ['magic', 'poison', 'gas', 'area'],
	params: { radius: 3, color: '#5f9e2a', tint: '#c6ff4a', density: 1, bubbles: 14, height: 1, light: 0.8, edge: true },
	knobs: {
		radius: { label: 'Radius', min: 0.5, max: 20, step: 0.5 },
		color: { label: 'Colour', about: 'The gas’s' },
		tint: { label: 'Tint', about: 'Its glow and its bubbles' },
		density: { label: 'Density', about: 'How thick the gas is, 1 as made', min: 0, max: 4, step: 0.05 },
		bubbles: { label: 'Bubbles a second', about: 'Over a radius of 3, more over a bigger one', min: 0, max: 120, step: 1 },
		height: { label: 'Height', about: 'How high the fumes rise, 1 as made', min: 0, max: 4, step: 0.1 },
		light: LIGHT,
		edge: { label: 'Edge', about: 'Whether its edge is marked on the ground' }
	},
	parts: [
		// the ground under it, stained
		{
			offset: [0, 0.04, 0],
			particles: {
				texture: 'soft',
				billboard: 'flat',
				rate: 0.8,
				lifetime: 4,
				prewarm: 4,
				speed: 0,
				angle: [0, 6.28],
				size: (p) => [
					[0, 2.3 * p.radius],
					[1, 2.5 * p.radius]
				],
				color: (p) => shade(p.color, 0.45),
				alpha: [
					[0, 0],
					[0.3, 0.45],
					[0.7, 0.45],
					[1, 0]
				],
				blend: 'alpha',
				lit: true
			}
		},
		{
			when: (p) => !!p.edge,
			offset: [0, 0.06, 0],
			particles: {
				texture: 'ring',
				billboard: 'flat',
				rate: 0.5,
				lifetime: 3,
				prewarm: 3,
				speed: 0,
				size: (p) => [
					[0, 2.35 * p.radius],
					[1, 2.5 * p.radius]
				],
				color: (p) => p.tint,
				alpha: [
					[0, 0],
					[0.4, 0.3],
					[1, 0]
				]
			}
		},
		// the gas, thick and low, rolling
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ground', radius: 0.95 * p.radius }),
				rate: (p) => 3.2 * p.density * p.radius * p.radius,
				lifetime: [3, 5],
				speed: [0.05, 0.25],
				direction: [
					[-0.4, 0.15, -0.4],
					[0.4, 0.45, 0.4]
				],
				size: [
					[0, 1, 1.4],
					[1, 2.2, 3]
				],
				color: (p) => [
					[0, shade(p.color, 0.8), shade(p.color, 0.6)],
					[0.5, p.color, shade(p.tint, 0.75)],
					[1, shade(p.color, 1.15), shade(p.color, 0.9)]
				],
				alpha: [
					[0, 0],
					[0.2, 0.55],
					[0.75, 0.45],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-0.25, 0.25],
				blend: 'alpha',
				lit: true,
				noise: 0.25,
				wind: 0.4,
				soft: 0.3,
				prewarm: 4
			}
		},
		// the gas rolling at its edge
		{
			offset: [0, 0.2, 0],
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ring', radius: 0.95 * p.radius }),
				rate: (p) => 1.4 * p.radius * p.density,
				lifetime: [2, 3.5],
				speed: [0.05, 0.2],
				size: [
					[0, 0.8, 1.1],
					[1, 1.6, 2]
				],
				color: (p) => p.color,
				alpha: [
					[0, 0],
					[0.25, 0.5],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-0.3, 0.3],
				blend: 'alpha',
				lit: true,
				noise: 0.3,
				prewarm: 3
			}
		},
		// a sickly glow inside it
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ground', radius: 0.85 * p.radius }),
				rate: (p) => 1.5 * p.density * p.radius * p.radius,
				lifetime: [2, 3.5],
				speed: [0.05, 0.2],
				size: [
					[0, 0.8],
					[1, 1.8]
				],
				color: (p) => p.tint,
				alpha: [
					[0, 0],
					[0.3, 0.22],
					[1, 0]
				],
				angle: [0, 6.28],
				noise: 0.4,
				prewarm: 3
			}
		},
		// fumes rising off it
		{
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'ground', radius: 0.8 * p.radius }),
				direction: [
					[-0.15, 1, -0.15],
					[0.15, 1, 0.15]
				],
				rate: (p) => 0.6 * p.radius * p.radius * p.density,
				lifetime: [2.5, 4],
				speed: (p) => [0.4 * p.height, 0.8 * p.height],
				size: (p) => [
					[0, 0.4 * p.height],
					[1, 1.8 * p.height]
				],
				color: (p) => shade(p.color, 1.25),
				alpha: [
					[0, 0],
					[0.25, 0.35],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				lit: true,
				wind: 0.8,
				noise: 0.5,
				prewarm: 3
			}
		},
		// bubbles welling up from the ground, swelling, and popping
		{
			when: (p) => p.bubbles > 0,
			particles: {
				texture: 'bubble',
				shape: (p) => ({ type: 'ground', radius: 0.9 * p.radius }),
				direction: [
					[-0.1, 1, -0.1],
					[0.1, 1, 0.1]
				],
				rate: (p) => (p.bubbles * p.radius * p.radius) / 9,
				lifetime: [1, 2.2],
				speed: [0.15, 0.45],
				size: [
					[0, 0.05, 0.1],
					[0.85, 0.22, 0.36],
					[1, 0.32, 0.44]
				],
				color: (p) => [
					[0, shade(p.tint, 0.9)],
					[1, shade(p.tint, 1.2)]
				],
				alpha: [
					[0, 0],
					[0.1, 0.9],
					[0.9, 0.9],
					[1, 0]
				],
				blend: 'alpha',
				gravity: -0.15,
				noise: 0.15,
				sub: pops.map((particles) => ({ on: 'death' as const, particles }))
			}
		},
		{
			when: (p) => p.light > 0,
			offset: [0, 0.6, 0],
			light: {
				color: (p) => p.tint,
				intensity: (p) => p.light,
				range: (p) => 3 + 2 * p.radius,
				flicker: { amount: 0.15, speed: 0.5 },
				fadeIn: 0.5,
				fade: 1
			}
		}
	]
}

const fireball: FxDef = {
	about:
		'A fireball: a white-hot heart in rolling flames, sparks and smoke left behind, a streak of fire, its light. Moved (a shot’s `fx`, `handle.move`) it trails; `impact` is what it lands with',
	tags: ['fire', 'projectile', 'trail', 'magic'],
	params: { size: 1, color: '#ffc24a', tint: '#ff4a0c', light: 1.8, smoke: true, streak: true, impact: 'explosion', impactSize: 0.6 },
	knobs: {
		size: SIZE,
		color: { label: 'Colour', about: 'The flames’ heart' },
		tint: { label: 'Tint', about: 'The flames’ edge and the streak' },
		light: LIGHT,
		smoke: { label: 'Smoke', about: 'Whether smoke is left behind' },
		streak: { label: 'Streak', about: 'Whether a streak of fire is left behind' },
		impact: { label: 'Impact', about: 'The effect it lands with, by name (a shot’s, the debug panel’s): none when left empty' },
		impactSize: { label: 'Impact size', about: 'How big what it lands with is', min: 0.1, max: 4, step: 0.1 }
	},
	parts: [
		// its heart, carried with it
		{
			particles: {
				...art('flare', 'flare'),
				rate: 24,
				lifetime: 0.15,
				speed: 0,
				local: true,
				size: (p) => [[0, 0.9 * p.size, 1.2 * p.size]],
				color: '#fff6d8',
				alpha: [
					[0, 1],
					[1, 0.5]
				]
			}
		},
		// flames rolling off it
		{
			particles: {
				...art('fire', 'puff'),
				shape: (p) => ({ type: 'sphere', radius: 0.25 * p.size }),
				rate: (p) => 90 * p.size,
				lifetime: [0.25, 0.55],
				speed: (p) => [0.2 * p.size, 0.8 * p.size],
				size: (p) => [
					[0, 0.75 * p.size, 0.95 * p.size],
					[1, 0.2 * p.size, 0.35 * p.size]
				],
				color: (p) => [
					[0, '#fff1c0'],
					[0.25, p.color],
					[0.7, p.tint],
					[1, '#20100800']
				],
				angle: [0, 6.28],
				rotation: [-2, 2],
				gravity: -1.5
			}
		},
		{
			particles: {
				...FLAME_ART,
				shape: (p) => ({ type: 'sphere', radius: 0.2 * p.size }),
				rate: (p) => 40 * p.size,
				lifetime: [0.3, 0.6],
				speed: (p) => [0.1 * p.size, 0.5 * p.size],
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 0.25 * p.size]
				],
				color: (p) => [
					[0, p.color],
					[0.6, p.tint],
					[1, shade(p.tint, 0.4, 0)]
				],
				alpha: [
					[0, 0.9],
					[1, 0]
				],
				blend: 'alpha',
				gravity: -1.2
			}
		},
		// sparks shed
		{
			particles: {
				...art('ember', 'spark'),
				shape: (p) => ({ type: 'sphere', radius: 0.2 * p.size }),
				rate: (p) => 30 * p.size,
				lifetime: [0.3, 0.7],
				speed: (p) => [0.5 * p.size, 2 * p.size],
				size: [[0, 0.05, 0.09]],
				stretch: [3, 5],
				billboard: 'stretched',
				color: (p) => [
					[0, '#fff8d0'],
					[1, shade(p.tint, 1, 0)]
				],
				gravity: 3
			}
		},
		{
			when: (p) => !!p.smoke,
			particles: {
				...SMOKE_ART,
				rate: (p) => 25 * p.size,
				lifetime: [0.8, 1.6],
				speed: [0.1, 0.4],
				direction: [
					[-1, 0.5, -1],
					[1, 1, 1]
				],
				size: (p) => [
					[0, 0.35 * p.size],
					[1, 1.4 * p.size]
				],
				color: '#59524c',
				alpha: [
					[0, 0],
					[0.2, 0.4],
					[1, 0]
				],
				angle: [0, 6.28],
				blend: 'alpha',
				lit: true,
				gravity: -0.6,
				wind: 0.5
			}
		},
		{
			when: (p) => !!p.streak,
			trail: { color: (p) => p.tint, width: (p) => 0.22 * p.size, time: 0.37, soft: true, blend: 'add' }
		},
		{
			when: (p) => p.light > 0,
			light: {
				color: (p) => p.color,
				intensity: (p) => p.light,
				range: (p) => 4.5 * p.size,
				flicker: { amount: 0.2, speed: 1.5 },
				fadeIn: 0.1,
				fade: 0.3
			}
		}
	]
}

const bloodSpray: FxDef = {
	about:
		'Blood sprayed from a hit or a death: drops long as they fly, finer ones, a few heavy globs, a red mist (the client’s blood, `GameView.units.blood`, plays it)',
	tags: ['blood', 'impact'],
	params: { amount: 14, color: '#730508', tint: '#400305', speed: 3.5, height: 1, size: 1, mist: true },
	knobs: {
		amount: { label: 'Drops', min: 0, max: 200, step: 1 },
		color: COLOR,
		tint: { label: 'Tint', about: 'Some drops’ colour: darker, drying' },
		speed: { label: 'Speed', about: 'How fast the fastest fly', min: 0, max: 12, step: 0.1 },
		height: { label: 'Height', about: 'How far over the ground it comes from', min: 0, max: 5, step: 0.1 },
		size: { label: 'Size', about: 'How big the drops are, 1 as made', min: 0.2, max: 4, step: 0.1 },
		mist: { label: 'Mist', about: 'Whether a red mist hangs where it was hit' }
	},
	parts: [
		// drops, long as they fly
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'drop',
				shape: { type: 'sphere', radius: 0.12 },
				bursts: (p) => [{ at: 0, count: p.amount }],
				lifetime: [0.4, 0.85],
				speed: (p) => [p.speed * 0.3, p.speed],
				size: (p) => [
					[0, 0.1 * p.size, 0.2 * p.size],
					[1, 0.06 * p.size, 0.12 * p.size]
				],
				stretch: [1.4, 2.6],
				billboard: 'stretched',
				color: (p) => [[0, shade(p.color, 1, 0.95), shade(p.tint, 1, 0.95)]],
				alpha: [
					[0, 1],
					[0.8, 1],
					[1, 0]
				],
				gravity: 12,
				blend: 'alpha',
				lit: true
			}
		},
		// a finer spray
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'dot',
				shape: { type: 'sphere', radius: 0.1 },
				bursts: (p) => [{ at: 0, count: Math.round(p.amount * 1.5) }],
				lifetime: [0.3, 0.6],
				speed: (p) => [p.speed * 0.5, p.speed * 1.3],
				size: (p) => [[0, 0.04 * p.size, 0.08 * p.size]],
				color: (p) => shade(p.tint, 1.2, 0.9),
				alpha: [
					[0, 1],
					[1, 0]
				],
				gravity: 10,
				blend: 'alpha',
				lit: true
			}
		},
		// a few heavy globs
		{
			offset: (p) => [0, p.height, 0],
			particles: {
				texture: 'drop',
				shape: { type: 'hemisphere', radius: 0.1 },
				bursts: (p) => [{ at: 0, count: Math.max(1, Math.round(p.amount / 7)) }],
				lifetime: [0.5, 0.9],
				speed: (p) => [p.speed * 0.6, p.speed * 1.1],
				size: (p) => [[0, 0.16 * p.size, 0.26 * p.size]],
				stretch: [1.2, 1.8],
				billboard: 'stretched',
				color: (p) => shade(p.color, 0.9, 0.98),
				alpha: [
					[0, 1],
					[0.85, 1],
					[1, 0]
				],
				gravity: 14,
				blend: 'alpha',
				lit: true
			}
		},
		{
			when: (p) => !!p.mist,
			offset: (p) => [0, p.height, 0],
			particles: {
				...SMOKE_ART,
				shape: { type: 'sphere', radius: 0.15 },
				bursts: [{ at: 0, count: 6 }],
				lifetime: [0.4, 0.8],
				speed: [0.3, 0.9],
				size: (p) => [
					[0, 0.3 * p.size],
					[1, 1 * p.size]
				],
				color: (p) => shade(p.color, 1.3),
				alpha: [
					[0, 0.6],
					[1, 0]
				],
				angle: [0, 6.28],
				drag: 0.6,
				blend: 'alpha',
				lit: true
			}
		}
	]
}

const bloodSplatter: FxDef = {
	about:
		'Blood splattered over the ground: splats of many shapes and sizes thrown about, a pool where it fell, drops landing, lying a while and drying away',
	tags: ['blood', 'decal'],
	params: { size: 1, count: 9, spread: 1.8, color: '#2c0103', seconds: 25, drops: true },
	knobs: {
		size: SIZE,
		count: { label: 'Splats', min: 0, max: 60, step: 1 },
		spread: { label: 'Spread', about: 'How far they are thrown, in cells', min: 0, max: 10, step: 0.1 },
		color: COLOR,
		seconds: { label: 'Seconds', about: 'How long they lie', min: 1, max: 300, step: 1 },
		drops: { label: 'Drops', about: 'Whether drops are seen landing' }
	},
	parts: [
		{ decal: { texture: 'splat', size: (p) => [1.1 * p.size, 1.5 * p.size], color: (p) => shade(p.color, 0.75, 0.95), time: (p) => p.seconds } },
		{
			decal: {
				texture: 'splat',
				count: (p) => p.count,
				spread: (p) => p.spread * p.size,
				size: (p) => [0.35 * p.size, 1.1 * p.size],
				color: (p) => shade(p.color, 1, 0.97),
				time: (p) => p.seconds
			}
		},
		{
			when: (p) => !!p.drops,
			offset: (p) => [0, 0.6 * p.size, 0],
			particles: {
				texture: 'drop',
				shape: { type: 'hemisphere', radius: 0.2 },
				bursts: [{ at: 0, count: 20 }],
				lifetime: [0.3, 0.5],
				speed: (p) => [1.5 * p.size, 3.5 * p.size],
				size: [[0, 0.06, 0.12]],
				stretch: [1.5, 2.5],
				billboard: 'stretched',
				color: (p) => shade(p.color, 1.2, 0.95),
				alpha: [
					[0, 1],
					[1, 0.6]
				],
				gravity: 14,
				blend: 'alpha',
				lit: true
			}
		}
	]
}

const bloodBurst: FxDef = {
	about: 'An explosion of blood: drops and jets flung every way, a red mist, gory chunks tumbling, and the ground splattered all over',
	tags: ['blood', 'impact', 'gore'],
	params: {
		size: 1,
		amount: 120,
		color: '#7a0609',
		tint: '#3e0204',
		speed: 6,
		height: 0.9,
		mist: true,
		chunks: true,
		splatter: true,
		shake: 0.1,
		sound: undefined
	},
	knobs: {
		size: SIZE,
		amount: { label: 'Drops', min: 0, max: 600, step: 1 },
		color: COLOR,
		tint: { label: 'Tint', about: 'The darker blood, and the mist’s end' },
		speed: { label: 'Speed', about: 'How fast the fastest fly', min: 0, max: 20, step: 0.1 },
		height: { label: 'Height', about: 'How far over the ground it bursts', min: 0, max: 5, step: 0.1 },
		mist: { label: 'Mist', about: 'Whether a cloud of red mist bursts too' },
		chunks: { label: 'Chunks', about: 'Whether gory chunks tumble out' },
		splatter: { label: 'Splatter', about: 'Whether the ground is splattered all over (`blood-splatter`)' },
		shake: { label: 'Shake', min: 0, max: 3, step: 0.05 },
		sound: SOUND
	},
	parts: [
		{
			offset: (p) => [0, p.height * p.size, 0],
			particles: {
				texture: 'drop',
				shape: (p) => ({ type: 'sphere', radius: 0.3 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(p.amount * Math.sqrt(p.size)) }],
				lifetime: [0.5, 1.1],
				speed: (p) => [0.3 * p.speed * p.size, p.speed * p.size],
				size: (p) => [
					[0, 0.08 * p.size, 0.2 * p.size],
					[1, 0.05 * p.size, 0.12 * p.size]
				],
				stretch: [1.5, 3],
				billboard: 'stretched',
				color: (p) => [[0, shade(p.color, 1, 0.95), shade(p.tint, 1, 0.95)]],
				alpha: [
					[0, 1],
					[0.85, 1],
					[1, 0]
				],
				gravity: 14,
				blend: 'alpha',
				lit: true
			}
		},
		// jets
		{
			offset: (p) => [0, p.height * p.size, 0],
			particles: {
				texture: 'streak',
				shape: (p) => ({ type: 'sphere', radius: 0.2 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(24 * Math.sqrt(p.size)) }],
				lifetime: [0.25, 0.45],
				speed: (p) => [0.8 * p.speed * p.size, 1.4 * p.speed * p.size],
				size: (p) => [[0, 0.06 * p.size, 0.1 * p.size]],
				stretch: [6, 10],
				billboard: 'stretched',
				color: (p) => shade(p.color, 1.1, 0.95),
				alpha: [
					[0, 1],
					[1, 0]
				],
				gravity: 8,
				blend: 'alpha',
				lit: true
			}
		},
		{
			when: (p) => !!p.mist,
			offset: (p) => [0, p.height * p.size, 0],
			particles: {
				...SMOKE_ART,
				shape: (p) => ({ type: 'sphere', radius: 0.5 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(14 * Math.sqrt(p.size)) }],
				lifetime: [0.6, 1.3],
				speed: (p) => [0.6 * p.size, 2.2 * p.size],
				size: (p) => [
					[0, 0.6 * p.size],
					[1, 2.2 * p.size]
				],
				color: (p) => [
					[0, shade(p.color, 1.3)],
					[1, p.tint]
				],
				alpha: [
					[0, 0.7],
					[1, 0]
				],
				angle: [0, 6.28],
				drag: 0.7,
				blend: 'alpha',
				lit: true
			}
		},
		{
			when: (p) => !!p.chunks,
			offset: (p) => [0, p.height * p.size, 0],
			particles: {
				texture: 'splat',
				shape: (p) => ({ type: 'hemisphere', radius: 0.3 * p.size }),
				bursts: (p) => [{ at: 0, count: Math.round(10 * Math.sqrt(p.size)) }],
				lifetime: [0.6, 1.1],
				speed: (p) => [0.3 * p.speed * p.size, 0.8 * p.speed * p.size],
				size: (p) => [[0, 0.14 * p.size, 0.26 * p.size]],
				angle: [0, 6.28],
				rotation: [-6, 6],
				color: (p) => shade(p.tint, 1.3, 1),
				gravity: 14,
				blend: 'alpha',
				lit: true
			}
		},
		{
			at: 0.25,
			when: (p) => !!p.splatter,
			fx: bloodSplatter,
			params: (p) => ({ size: p.size, count: 14, spread: 2.6, color: shade(p.color, 0.4, 1), drops: false })
		},
		{ shake: (p) => ({ strength: p.shake * p.size, time: 0.2 }), when: (p) => p.shake > 0 },
		{ sound: (p) => p.sound }
	]
}

/**
 * The client's ready-made effects by name (`presetFx`): each an `FxDef` with its knobs open and said (`knobs`)
 *
 * @beta
 */
export const PRESET_FX = {
	fire,
	torch,
	campfire,
	embers,
	'burning-ground': burningGround,
	'fire-trail': fireTrail,
	smoke,
	puff,
	chimney,
	'smoke-trail': smokeTrail,
	explosion,
	fireball,
	'impact-ring': impactRing,
	shockwave,
	'spark-burst': sparkBurst,
	dust,
	'dust-trail': dustTrail,
	leaves,
	'rubble-fall': rubbleFall,
	'ground-crack': groundCrack,
	glow,
	sparkle,
	aura,
	beam,
	portal,
	heal,
	essence,
	sunburst,
	lightning,
	frost,
	'poison-cloud': poisonCloud,
	'gas-cloud': gasCloud,
	splash,
	ripple,
	mist,
	'blood-spray': bloodSpray,
	'blood-burst': bloodBurst,
	'blood-splatter': bloodSplatter,
	'blood-pool': bloodPool
} as const satisfies Record<string, FxDef>

/**
 * The name of a ready-made effect (`PRESET_FX`)
 *
 * @beta
 */
export type PresetFxName = keyof typeof PRESET_FX

/**
 * Ready-made effects a game takes into its view's `fx` (`fx: { ...presetFx(['fire', 'smoke']) }`): those named, every
 * one when left out, each with its knobs given here over its own (`{ fire: { color: '#7fd0ff' } }`). The client plays
 * none a game did not take
 *
 * @public
 */
export function presetFx(
	names: readonly PresetFxName[] = Object.keys(PRESET_FX) as PresetFxName[],
	params: Partial<Record<PresetFxName, FxParams>> = {}
): Record<PresetFxName | string, FxDef> {
	const taken: Record<string, FxDef> = {}
	for (const name of names) {
		const preset: FxDef = PRESET_FX[name]
		const own = params[name]
		taken[name] = own ? { ...preset, params: { ...preset.params, ...own } } : preset
	}
	return taken
}

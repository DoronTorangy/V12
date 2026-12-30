import type { LightsQuality } from './lights'
import { type Antialias, ANTIALIAS, ANTIALIAS_LABELS, antialiasOf } from './antialias'
import type { OcclusionQuality, PictureQuality } from './picture'
import type { GameClientApi } from './clientApi'
import type { SettingDef } from './settings'

/*
 * How much the game asks of the device it is drawn on (S10): the knobs of what costs (shadows, anti-aliasing, the
 * render resolution, effects, debris, what lies on the ground), each a setting of its own and each in code, and
 * presets that set them all. The first run picks a preset from the device; a game that keeps missing its frame budget
 * says so, and offers a lower one. It never changes by itself unless the game asks for that.
 */

/**
 * A named set of every knob
 *
 * @beta
 */
export type QualityPreset = 'low' | 'medium' | 'high'

/**
 * How the glow is drawn: not at all, at a smaller part of the screen's pixels, or at its own
 *
 * @beta
 */
export type GlowQuality = 'off' | 'low' | 'high'

/**
 * The presets in order, from the lightest to the heaviest: what a quality picker lists
 *
 * @beta
 */
export const QUALITY_PRESETS: readonly QualityPreset[] = ['low', 'medium', 'high']

/**
 * How many of something, from none to as many as the game has
 *
 * @beta
 */
export type Amount = 'off' | 'low' | 'high'

/**
 * The knobs of what drawing the game costs
 *
 * @beta
 */
export interface QualityKnobs {
	/** The sun's shadows: none, or a map of 1024 in two parts, 2048 in two, 2048 in three */
	shadows: 'off' | 'low' | 'medium' | 'high'
	/**
	 * How edges are smoothed (`WorldPicture.antialias`): none, a pass after the picture (FXAA), the picture blended with
	 * the last frames' (TAA, medium's and high's: it smooths shading, foliage and the fades between levels of detail too),
	 * the GPU's four samples of each pixel (MSAA, a choice: the sharpest, and the dearest by far where there is much to draw)
	 */
	antialias: Antialias
	/** A part of the screen's own pixels drawn, from 0.25 to 1 (`client.renderScale`) */
	renderScale: number
	/** How many sparks, smoke and weather there are: a part of what the game's effects say */
	fx: 'low' | 'medium' | 'high'
	/** Pieces of what breaks apart, at most: none, 80, 240 */
	debris: Amount
	/** What lies on the ground (blood), how much and how long: none, a part, all the game says */
	decals: Amount
	/** Tall grass over the game's layers of cells (`GameView.ground.cellLayers`): none, a third of the tufts, all of them */
	foliage: Amount
	/** Lamps, torches and runes (`client.lights`): none, the nearest 32 in view and steady, all of them */
	lights: LightsQuality
	/** What is emissive glowing past its edges (`client.glow`): none, at a quarter of the screen's pixels, at half */
	glow: GlowQuality
	/** The picture finished after the scene (`client.picture`): tone, colours, bloom, as the game and the map say, or not */
	picture: PictureQuality
	/**
	 * Ambient occlusion where the game or the map asks for it (`MapPictureLook.occlusion`): none, at half the pixels, at
	 * all of them. Nothing is drawn where nothing asks
	 */
	occlusion: OcclusionQuality
	/**
	 * How far things are drawn at full before their lighter levels take over (`client.detail`): every level's distance at
	 * half (low), three quarters (medium), as the game says (high). Nothing where the game has no levels
	 */
	detail: 'low' | 'medium' | 'high'
}

/**
 * What each preset sets, before a game changes them (`GameView.world.quality.presets`). Edges are smoothed by the last
 * frames blended (TAA) on medium and high (PF5), by a cheap pass (FXAA) on low; MSAA is a choice of the player's or the game's.
 * Every one draws at the screen's own resolution: fewer pixels are the player's choice (the setting `renderScale`) or the game's
 *
 * @beta
 */
export const PRESETS: Readonly<Record<QualityPreset, QualityKnobs>> = {
	low: {
		shadows: 'off',
		antialias: 'fxaa',
		renderScale: 1,
		fx: 'low',
		debris: 'off',
		decals: 'low',
		foliage: 'low',
		lights: 'off',
		glow: 'off',
		picture: 'off',
		occlusion: 'off',
		detail: 'low'
	},
	medium: {
		shadows: 'medium',
		antialias: 'taa',
		renderScale: 1,
		fx: 'medium',
		debris: 'low',
		decals: 'low',
		foliage: 'high',
		lights: 'low',
		glow: 'low',
		picture: 'on',
		occlusion: 'low',
		detail: 'medium'
	},
	high: {
		shadows: 'high',
		antialias: 'taa',
		renderScale: 1,
		fx: 'high',
		debris: 'high',
		decals: 'high',
		foliage: 'high',
		lights: 'high',
		glow: 'high',
		picture: 'on',
		occlusion: 'high',
		detail: 'high'
	}
}

/**
 * What each knob's words are in numbers
 *
 * @beta
 */
export const SHADOW_MAPS: Readonly<Record<Exclude<QualityKnobs['shadows'], 'off'>, { size: number; cascades: number }>> = {
	low: { size: 1024, cascades: 2 },
	medium: { size: 2048, cascades: 2 },
	high: { size: 2048, cascades: 3 }
}
/**
 * How much of the effects' particles a quality's `fx` level draws, 0 to 1: low 0.35, medium 0.65, high 1
 *
 * @beta
 */
export const FX_AMOUNTS: Readonly<Record<QualityKnobs['fx'], number>> = { low: 0.35, medium: 0.65, high: 1 }
export const DEBRIS: Readonly<Record<Amount, number>> = { off: 0, low: 80, high: 240 }
export const DECALS: Readonly<Record<Amount, number>> = { off: 0, low: 0.4, high: 1 }
export const FOLIAGE: Readonly<Record<Amount, number>> = { off: 0, low: 0.34, high: 1 }
/** What every distance of a level of detail is times, by the quality's `detail` (`WorldDetail.quality`) */
export const DETAIL: Readonly<Record<QualityKnobs['detail'], number>> = { low: 0.5, medium: 0.75, high: 1 }

export const KNOBS = [
	'shadows',
	'antialias',
	'renderScale',
	'fx',
	'debris',
	'decals',
	'foliage',
	'lights',
	'glow',
	'picture',
	'occlusion',
	'detail'
] as const satisfies readonly (keyof QualityKnobs)[]

/**
 * What is known of the device the game runs on, as far as a page is told
 *
 * @beta
 */
export interface DeviceInfo {
	/** Who made the GPU and what it is, as the browser says (often vague, sometimes nothing) */
	gpu: string
	/** The processor's threads (`navigator.hardwareConcurrency`) */
	cores: number
	/** Gigabytes of memory, rounded down by the browser (`navigator.deviceMemory`: Chromium only) */
	memory?: number
	/** The screen's own pixels: what render resolution 1 draws, in full screen */
	pixels: number
	/** A phone or a tablet, as the browser says */
	mobile: boolean
	/** Drawn by the processor, with no GPU (SwiftShader, llvmpipe): the slowest there is */
	software: boolean
}

/**
 * The device, as the engine and the browser tell it
 *
 * @internal
 */
export function deviceInfo(engine?: { getInfo?(): { vendor: string; renderer: string } }): DeviceInfo {
	let gpu = ''
	try {
		const info = engine?.getInfo?.()
		gpu = [info?.vendor, info?.renderer].filter((part) => part && !part.startsWith('unknown')).join(' · ')
	} catch {
		// nothing said of it
	}
	const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } }
	const ratio = window.devicePixelRatio || 1
	return {
		gpu,
		cores: nav.hardwareConcurrency || 4,
		memory: nav.deviceMemory,
		pixels: Math.round((screen.width || window.innerWidth) * (screen.height || window.innerHeight) * ratio * ratio),
		mobile: nav.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(nav.userAgent),
		software: /swiftshader|llvmpipe|software|basic render/i.test(gpu)
	}
}

/** A GPU in the processor, shared with it: what most laptops have, and what draws least */
const INTEGRATED = /intel|uhd|iris|mali|adreno|powervr|videocore|radeon\(tm\) graphics|vega \d+ graphics/i

/**
 * The preset for a device, as a first guess: low with no GPU or on a phone, medium on a GPU in the processor or a
 * small machine, high otherwise. A guess only: the frame budget says later whether it was right
 *
 * @beta
 */
export function pickPreset(device: DeviceInfo): QualityPreset {
	if (device.software || device.mobile) return 'low'
	const integrated = INTEGRATED.test(device.gpu)
	if ((device.memory ?? 8) <= 4 || device.cores <= 4) return integrated ? 'low' : 'medium'
	if (integrated) return device.pixels > 5_000_000 ? 'low' : 'medium'
	return 'high'
}

/**
 * What a game says of the quality (`GameView.world.quality`)
 *
 * @beta
 */
export interface QualityLook {
	/** What it changes of each preset: a game with heavy effects asks less of them on low */
	presets?: Partial<Record<QualityPreset, Partial<QualityKnobs>>>
	/** The preset of the first run, from the device: `high` when left out (`pickPreset` is the client's guess from the device) */
	pick?: (device: DeviceInfo) => QualityPreset
	/**
	 * Frames a second the game means to keep: under it for half a minute, a lower preset is offered. 30 when left out; a
	 * little under the player's cap where that is lower (`maxFps`)
	 */
	budget?: number
	/** Goes to the lower preset by itself, rather than offering it. No when left out */
	adapt?: boolean
	/**
	 * Whether a first run measures the card, a two-second flight of the camera hidden behind the loading screen at the
	 * highest preset, and starts at the preset its median frame suits (`Quality.probe`). No when left out: a game starts
	 * at `pick`'s preset, the highest where it says nothing
	 */
	probe?: boolean
	/**
	 * Told the game keeps missing its budget, with the preset that may do better and why (`QualitySlowness`: the heaviest
	 * pass of the card's, where it could be timed). True when it is the game's to say: the client's offer (a toast, a line
	 * in the settings) is then not shown
	 */
	onSlow?: (suggested: QualityPreset, client: GameClientApi, slowness?: QualitySlowness) => boolean | void
	/** The GPU asked for, as the engine is made: `high-performance` when left out, `low-power` to spare a battery */
	power?: PowerPreference
	/**
	 * The most pixels a preset draws at its render resolution: on a screen of more (a laptop's at 2×), every preset's
	 * resolution is capped so that no more are drawn (`scaleCap`); a resolution the player sets by hand is not. No cap (0,
	 * `PIXELS_CAP`) when left out: every preset at its own resolution, the highest at the screen's own pixels. The editor's Look panel writes it to the game's `quality.json`
	 */
	pixels?: number
	/**
	 * The triangles a frame may draw at each preset, what the editor's Statistics panel measures the view of a map
	 * against: `TRIANGLE_BUDGETS` where left out
	 */
	triangles?: Partial<Record<QualityPreset, number>>
}

/**
 * The triangles a frame may draw at each preset where a game says nothing (`QualityLook.triangles`): what a device of
 * that preset draws at its frames a second, a guess the game's own measures do better than
 *
 * @beta
 */
export const TRIANGLE_BUDGETS: Readonly<Record<QualityPreset, number>> = { low: 300_000, medium: 1_000_000, high: 3_000_000 }

/**
 * The triangles a frame may draw at each preset: what the game says (`QualityLook.triangles`) over `TRIANGLE_BUDGETS`
 *
 * @beta
 */
export const triangleBudgets = (look?: QualityLook): Record<QualityPreset, number> => ({ ...TRIANGLE_BUDGETS, ...look?.triangles })

/**
 * The most pixels a preset draws at its render resolution where a game says nothing (`QualityLook.pixels`): no cap (0),
 * each preset at its own resolution, the highest at the screen's own pixels
 *
 * @internal
 */
export const PIXELS_CAP = 0

/**
 * The render resolution a screen of so many pixels is capped at, so that a preset draws no more than `pixels` of them
 * (`QualityLook.pixels`, `PIXELS_CAP` when left out): 1 where the screen has no more, or the cap is 0; else in steps of
 * 0.05, never under 0.25
 *
 * @beta
 */
export function scaleCap(pixels: number | undefined, screenPixels: number): number {
	const cap = pixels ?? PIXELS_CAP
	if (cap <= 0 || screenPixels <= cap) return 1
	return Math.max(0.25, Math.floor(Math.sqrt(cap / screenPixels) * 20) / 20)
}

/**
 * The caps of frames a second the settings offer (the setting `maxFps`, the editor's `EditorPrefs.maxFps`): 0 for none,
 * as many as the screen shows. In code any number is a cap (`client.maxFps`)
 *
 * @beta
 */
export const FRAME_CAPS = [0, 30, 60, 75, 90, 120, 144, 165, 240] as const

/**
 * What a cap of frames a second is called on a settings screen
 *
 * @beta
 */
export const frameCapLabel = (fps: number): string => (fps > 0 ? `${fps} a second` : 'No cap')

/** The GPU a page asks for: the fast one, or the one that spares a battery (WebGL's and WebGPU's `powerPreference`) */
export type PowerPreference = 'high-performance' | 'low-power'

/** What the quality acts on: the client's scene, as it made it */
export interface QualityParts {
	/** What tells the card it draws on */
	engine: { getInfo?(): { vendor: string; renderer: string } }
	/** Whether the sun casts shadows */
	sun: { shadowEnabled: boolean }
	/** The sun's shadows: the size of their maps and how many cascades */
	shadows: { mapSize: number; numCascades: number }
	/** Whether the engine was made with anti-aliasing */
	antialias: boolean
	/**
	 * The preset to start at where nothing was set: the device's guess on a first run, `high` (as it always was) for a
	 * player who kept settings before there were presets
	 */
	start?: QualityPreset
	/** Whether the player kept a quality of their own before (settings read from the store): no first-run probe then */
	kept?: boolean
	/**
	 * What times the card's passes (the debug tools' `PerfStats`, made after the quality): switched on from the first
	 * slow stretch until the offer, so that the offer names the heaviest pass (`QualitySlowness.pass`). None: the offer
	 * says the frames a second alone
	 */
	passes?: () => PassTimes | undefined
}

/**
 * What times the card's passes for the quality's offer (`PerfStats.timePasses`, `passesNow`)
 *
 * @beta
 */
export interface PassTimes {
	/** Starts or stops timing the card's passes */
	timePasses(on: boolean): void
	/** The card's time of a frame and its passes, heaviest first, while they are timed */
	passesNow(): { gpu: number; passes: { name: string; ms: number }[] } | undefined
}

/**
 * Why a lower preset is offered (`Quality.slowness`, `QualityLook.onSlow`): the frames a second over the last stretch
 * against the budget and, where the card's passes could be timed (WebGPU), its time of a frame and the heaviest pass
 *
 * @beta
 */
export interface QualitySlowness {
	/** Frames a second over the last stretch measured */
	fps: number
	/** The frames a second the game means to keep (`QualityLook.budget`, under the player's cap) */
	budget: number
	/** The card's time of a frame, in milliseconds */
	gpu?: number
	/** The pass that takes the most of it: `main` (the scene), `shadows (sun)`, a layer's or a target's name */
	pass?: { name: string; ms: number }
}

/**
 * Why the game is slow, in a few words for the player: the heaviest pass of the card's frame where it is known
 * ("shadows (sun) take 6.2 of the card's 15.1 ms a frame"), the frames a second otherwise
 *
 * @beta
 */
export function slownessWords(slowness: QualitySlowness): string {
	const { pass, gpu } = slowness
	if (pass && gpu)
		return `${pass.name === 'main' ? 'drawing the scene' : pass.name} takes ${pass.ms.toFixed(1)} of the card's ${gpu.toFixed(1)} ms a frame`
	return `${Math.round(slowness.fps)} frames a second, under ${Math.round(slowness.budget)}`
}

/** The knobs a first run starts with: the preset of the device's, or high where there is no quality yet */
const startOf = (client: GameClientApi): QualityKnobs => (client.quality ? client.quality.presets[client.quality.first] : PRESETS.high)

/**
 * The words a quality picker shows for each preset, and `custom` for knobs set apart from any preset
 *
 * @beta
 */
export const PRESET_LABELS: Record<QualityPreset | 'custom', string> = { low: 'Low', medium: 'Medium', high: 'High', custom: 'Your own' }
const AMOUNTS = [
	{ value: 'off', label: 'None' },
	{ value: 'low', label: 'Some' },
	{ value: 'high', label: 'All' }
]

/**
 * The settings of the quality: the preset, then each knob. Each knob's first value is the preset's the device was
 * guessed to want, and setting one apart from the preset makes it `custom`
 *
 * @internal
 */
export const QUALITY_SETTINGS: readonly SettingDef[] = [
	{
		// whether the card was measured on a first run (`Quality.probe`): kept so that it is once
		id: 'qualityProbed',
		label: 'Graphics measured',
		kind: 'toggle',
		hidden: true,
		default: false
	},
	{
		id: 'quality',
		label: 'Quality',
		hint: 'Sets everything below at once. Lower runs faster on a slower device',
		section: 'view',
		kind: 'choice',
		options: (['low', 'medium', 'high', 'custom'] as const).map((value) => ({ value, label: PRESET_LABELS[value] })),
		default: 'high',
		initial: (client) => client.quality?.first ?? 'high'
	},
	{
		id: 'shadows',
		label: 'Shadows',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'off', label: 'None' },
			{ value: 'low', label: 'Low' },
			{ value: 'medium', label: 'Medium' },
			{ value: 'high', label: 'High' }
		],
		default: 'high',
		initial: (client) => startOf(client).shadows,
		apply: (client, level) => {
			client.quality?.applyShadows(level as QualityKnobs['shadows'])
			client.quality?.knobChanged()
		}
	},
	{
		id: 'antialias',
		label: 'Smooth edges',
		hint: 'Anti-aliasing. FXAA: a cheap pass. TAA: the last frames blended, smooths shading and fading detail too. MSAA: the GPU samples each pixel four times, the sharpest and by far the dearest',
		section: 'view',
		kind: 'choice',
		options: ANTIALIAS.map((value) => ({ value, label: ANTIALIAS_LABELS[value] })),
		default: 'taa',
		initial: (client) => startOf(client).antialias,
		apply: (client, mode) => {
			client.quality?.applyAntialias(antialiasOf(mode))
			client.quality?.knobChanged()
		}
	},
	{
		id: 'renderScale',
		label: 'Render resolution',
		hint: 'Lower draws fewer pixels: faster, softer. The interface stays sharp',
		section: 'view',
		kind: 'number',
		min: 0.25,
		max: 1,
		step: 0.05,
		show: (value) => `${Math.round(value * 100)}%`,
		default: 1,
		initial: (client) => startOf(client).renderScale,
		apply: (client, value) => {
			client.renderScale = value
			client.quality?.knobChanged()
		}
	},
	{
		id: 'fx',
		label: 'Effects',
		hint: 'Sparks, smoke, rain and snow',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'low', label: 'Few' },
			{ value: 'medium', label: 'Some' },
			{ value: 'high', label: 'All' }
		],
		default: 'high',
		initial: (client) => startOf(client).fx,
		apply: (client, level) => {
			client.fxAmount = FX_AMOUNTS[level as QualityKnobs['fx']] ?? 1
			client.quality?.knobChanged()
		}
	},
	{
		id: 'debris',
		label: 'Debris',
		hint: 'The pieces of what breaks apart',
		section: 'view',
		kind: 'choice',
		options: AMOUNTS,
		default: 'high',
		initial: (client) => startOf(client).debris,
		apply: (client, amount) => {
			client.debrisMost = DEBRIS[amount as Amount] ?? DEBRIS.high
			client.quality?.knobChanged()
		}
	},
	{
		id: 'decals',
		label: 'Marks on the ground',
		hint: 'Blood, and how long it stays',
		section: 'view',
		kind: 'choice',
		options: AMOUNTS,
		default: 'high',
		initial: (client) => startOf(client).decals,
		apply: (client, amount) => {
			client.decalsAmount = DECALS[amount as Amount] ?? 1
			client.quality?.knobChanged()
		}
	},
	{
		id: 'foliage',
		label: 'Tall grass',
		hint: 'The grass of bushes: how much of it is drawn. The bushes hide all the same',
		section: 'view',
		kind: 'choice',
		options: AMOUNTS,
		default: 'high',
		initial: (client) => startOf(client).foliage,
		apply: (client, amount) => {
			client.cellLayers?.setDetail(FOLIAGE[amount as Amount] ?? 1)
			client.quality?.knobChanged()
		}
	},
	{
		id: 'lights',
		label: 'Lights',
		hint: 'Lamps, torches and what glows at night: the nearest few in view, or all of them',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'off', label: 'None' },
			{ value: 'low', label: 'Nearest' },
			{ value: 'high', label: 'All' }
		],
		default: 'high',
		initial: (client) => startOf(client).lights,
		apply: (client, level) => {
			client.lights.quality = level as LightsQuality
			client.quality?.knobChanged()
		}
	},
	{
		id: 'glow',
		label: 'Glow',
		hint: 'What shines, a lamp’s glass, a rune, magic, glowing past its edges',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'off', label: 'None' },
			{ value: 'low', label: 'Soft' },
			{ value: 'high', label: 'Sharp' }
		],
		default: 'high',
		initial: (client) => startOf(client).glow,
		apply: (client, level) => {
			client.glow.quality = level as GlowQuality
			client.quality?.knobChanged()
		}
	},
	{
		id: 'picture',
		label: 'Finished picture',
		hint: 'Tone, colours and bloom over the picture, as the game and the map say',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'off', label: 'Off' },
			{ value: 'on', label: 'On' }
		],
		default: 'on',
		initial: (client) => startOf(client).picture,
		apply: (client, level) => {
			client.picture.quality = level as PictureQuality
			client.quality?.knobChanged()
		}
	},
	{
		id: 'occlusion',
		label: 'Ambient occlusion',
		hint: 'Creases and the feet of what stands darker, where the game or the map asks for it',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'off', label: 'None' },
			{ value: 'low', label: 'Soft' },
			{ value: 'high', label: 'Sharp' }
		],
		default: 'high',
		initial: (client) => startOf(client).occlusion,
		apply: (client, level) => {
			client.picture.occlusion = level as OcclusionQuality
			client.quality?.knobChanged()
		}
	},
	{
		id: 'detail',
		label: 'Detail',
		hint: 'How far things are drawn at full before lighter versions of them take over, where the game has them',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'low', label: 'Near' },
			{ value: 'medium', label: 'Medium' },
			{ value: 'high', label: 'Far' }
		],
		default: 'high',
		initial: (client) => startOf(client).detail,
		apply: (client, level) => {
			client.detail.quality = DETAIL[level as QualityKnobs['detail']]
			client.detail.relevel()
			client.quality?.knobChanged()
		}
	}
]

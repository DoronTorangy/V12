import type { MapDetail, MapEnvironment } from '@v12-engine/engine'
import { CLOUD_LAYER } from '#editor/editor/clientValues'
import { PLAIN_PICTURE } from '#editor/editor/clientValues'
import { PICTURE_ZONE_BLEND } from '@v12-engine/client/common'
import { SHADOW_DEFAULTS } from '#editor/editor/clientValues'
import type { SeeThroughLook } from '@v12-engine/client'
import { SEE_THROUGH_DEFAULTS } from '#editor/editor/clientValues'
import type { DetailLook } from '@v12-engine/client'
import { CLOUD_VOLUME } from '#editor/editor/clientValues'
import type { WeatherLook } from '@v12-engine/client'
import { fitSetting } from '@v12-engine/client/common'
import type { SettingDef, SettingValue } from '@v12-engine/client'
import type { SettingsLike } from '@v12-engine/client'
import type { EditorClient } from './EditorClient'
import type { AreaKind } from './tools/types'
import { type PlacedItems, placedList } from './map/placedLists'
import type {
	MapCloudLayer,
	MapCloudPatch,
	MapGlow,
	MapMist,
	MapMistArea,
	MapPicture,
	MapPictureLook,
	MapPictureZone,
	MapSeeThrough,
	MapShadows,
	MapWeather,
	MapWeatherArea
} from '@v12-engine/client'
import type { Rgb } from '@v12-engine/client'

/*
 * The Look panel's controls as settings (X6): each a `SettingDef` (its name, its bounds, its tooltip), with how it
 * is read from and written into `MapEnvironment`. One place for a control, which the panel draws, the search lists
 * and the docs can be made from; a group to come (clouds, wind, weather) adds rows here, not components
 */

/**
 * A control of the Look panel: a setting, where it is, and what of the map's look it reads and writes
 *
 * @beta
 */
export interface LookSetting {
	/** The setting's definition: its id, name, bounds, default and tooltip */
	def: SettingDef
	/** The fold of the Look panel it is in */
	fold: string
	/** Shown only while this is so: the sliders of clouds while there are clouds */
	when?: (environment: MapEnvironment) => boolean
	/** Reads the setting's current value from the map's environment */
	read: (environment: MapEnvironment) => SettingValue
	/** What of the map's look changes for a value: given to `editor.setEnvironment` */
	write: (environment: MapEnvironment, value: SettingValue) => Partial<MapEnvironment>
	/** What the step is called in the history */
	name: string
}

/**
 * A colour as `#rrggbb`, and back to 0..1 each
 *
 * @beta
 */
export const toHex = (color: readonly number[]): string =>
	`#${color
		.map((c) =>
			Math.round(Math.min(Math.max(c, 0), 1) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`
/**
 * Reads a `#rrggbb` colour back into three numbers of 0..1, rounded to two decimals
 *
 * @beta
 */
export const fromHex = (value: string): Rgb => [1, 3, 5].map((i) => Math.round((parseInt(value.slice(i, i + 2), 16) / 255) * 100) / 100) as Rgb

/** What the sky is behind everything, and what mist is, when the map does not say (as the client has them) */
const SKY: Rgb = [0.02, 0.02, 0.03]
const MIST: Rgb = [0.62, 0.66, 0.72]
/** What a ground mist starts as */
const GROUND_MIST = { base: 0, top: 3, density: 0.5 }

const percent = (value: number) => `${Math.round(value * 100)}%`
const height = (value: number) => `${value}`

/** The colour the mist by distance has: its own, or the sky's, or the client's */
const fogColor = (environment: MapEnvironment): Rgb => environment.fog?.color ?? environment.sky ?? MIST
/** The colour the ground mist has: its own, or the mist's */
const groundColor = (environment: MapEnvironment): Rgb => environment.mist?.ground?.color ?? fogColor(environment)

/** The mist with a change to a part of it: none left is none */
function withMist(environment: MapEnvironment, change: Partial<MapMist>): Partial<MapEnvironment> {
	const mist: MapMist = { ...environment.mist, ...change }
	if (!mist.ground) delete mist.ground
	if (!mist.areas?.length) delete mist.areas
	return { mist: Object.keys(mist).length ? mist : undefined }
}

const withGround = (environment: MapEnvironment, change: Partial<MapMist['ground']>): Partial<MapEnvironment> =>
	withMist(environment, { ground: { ...GROUND_MIST, ...environment.mist?.ground, ...change } })

const SKY_AND_MIST = 'Sky and mist'
const WIND = 'Wind'
const degrees = (value: number) => `${Math.round(value)}°`
/** What a wind starts as */
const A_WIND = { around: 90, strength: 0.4 }
const withWind = (environment: MapEnvironment, change: Partial<NonNullable<MapEnvironment['wind']>>): Partial<MapEnvironment> => ({
	wind: { ...A_WIND, ...environment.wind, ...change }
})

/**
 * The controls of the Look panel that are settings: the sky, the clouds, the mist by distance and the ground mist
 *
 * @beta
 */
export const LOOK_SETTINGS: readonly LookSetting[] = [
	{
		def: { id: 'sky', label: 'Sky', hint: 'The colour behind everything, and of the sky with clouds', kind: 'color', default: toHex(SKY) },
		fold: SKY_AND_MIST,
		read: (environment) => toHex(environment.sky ?? SKY),
		write: (_, value) => ({ sky: fromHex(value as string) }),
		name: 'Change the sky'
	},
	{
		def: { id: 'clouds', label: 'Clouds', hint: 'A sky with clouds over the map, seen when the camera looks up', kind: 'toggle', default: false },
		fold: SKY_AND_MIST,
		read: (environment) => !!environment.clouds,
		write: (environment, value) => ({ clouds: value ? { cover: 0.5, ...environment.clouds } : undefined }),
		name: 'Change the clouds'
	},
	{
		def: {
			id: 'cloudCover',
			label: 'Cover',
			hint: 'How much of the sky they cover',
			kind: 'number',
			min: 0,
			max: 1,
			step: 0.05,
			show: percent,
			default: 0.5
		},
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.clouds,
		read: (environment) => environment.clouds?.cover ?? 0.5,
		write: (environment, value) => ({ clouds: { ...environment.clouds, cover: value as number } }),
		name: 'Change the clouds'
	},
	{
		def: { id: 'cloudSpeed', label: 'Drift', hint: 'How fast they drift', kind: 'number', min: 0, max: 5, step: 0.25, default: 1 },
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.clouds,
		read: (environment) => environment.clouds?.speed ?? 1,
		write: (environment, value) => ({ clouds: { ...environment.clouds, speed: value as number } }),
		name: 'Change the clouds'
	},
	{
		def: {
			id: 'fog',
			label: 'Mist by distance',
			hint: 'Mist that thickens with distance from the camera, the whole map alike',
			kind: 'toggle',
			default: false
		},
		fold: SKY_AND_MIST,
		read: (environment) => !!environment.fog,
		write: (environment, value) => ({ fog: value ? { start: 60, end: 160, ...environment.fog } : undefined }),
		name: 'Change the mist'
	},
	{
		def: {
			id: 'fogStart',
			label: 'Starts at',
			hint: 'How far from the camera the mist starts, in cells',
			kind: 'number',
			min: 0,
			max: 200,
			step: 5,
			default: 60
		},
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.fog,
		read: (environment) => environment.fog?.start ?? 60,
		write: (environment, value) => ({ fog: { end: 160, ...environment.fog, start: value as number } }),
		name: 'Change the mist'
	},
	{
		def: {
			id: 'fogEnd',
			label: 'Thick at',
			hint: 'How far from the camera nothing is seen through it, in cells',
			kind: 'number',
			min: 10,
			max: 400,
			step: 5,
			default: 160
		},
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.fog,
		read: (environment) => environment.fog?.end ?? 160,
		write: (environment, value) => ({ fog: { start: 60, ...environment.fog, end: value as number } }),
		name: 'Change the mist'
	},
	{
		def: { id: 'fogColor', label: 'Colour', hint: "The mist's colour: the sky's when not set", kind: 'color', default: toHex(MIST) },
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.fog,
		read: (environment) => toHex(fogColor(environment)),
		write: (environment, value) => ({ fog: { start: 60, end: 160, ...environment.fog, color: fromHex(value as string) } }),
		name: 'Change the mist'
	},
	{
		def: {
			id: 'groundMist',
			label: 'Ground mist',
			hint: 'Mist that lies on the ground below a height, thinning upwards: a valley full of it, the hills above it',
			kind: 'toggle',
			default: false
		},
		fold: SKY_AND_MIST,
		read: (environment) => !!environment.mist?.ground,
		write: (environment, value) => withMist(environment, { ground: value ? { ...GROUND_MIST, ...environment.mist?.ground } : undefined }),
		name: 'Change the ground mist'
	},
	{
		def: {
			id: 'groundMistBase',
			label: 'Lies at',
			hint: 'The height it is thickest at and below',
			kind: 'number',
			min: -4,
			max: 24,
			step: 0.25,
			show: height,
			default: 0
		},
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.mist?.ground,
		read: (environment) => environment.mist?.ground?.base ?? 0,
		write: (environment, value) => withGround(environment, { base: value as number }),
		name: 'Change the ground mist'
	},
	{
		def: {
			id: 'groundMistTop',
			label: 'Gone at',
			hint: 'The height it has thinned to nothing at',
			kind: 'number',
			min: -4,
			max: 24,
			step: 0.25,
			show: height,
			default: 3
		},
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.mist?.ground,
		read: (environment) => environment.mist?.ground?.top ?? 3,
		write: (environment, value) => withGround(environment, { top: value as number }),
		name: 'Change the ground mist'
	},
	{
		def: {
			id: 'groundMistDensity',
			label: 'Thickness',
			hint: 'How much of what is behind a cell of it, at its thickest, is hidden',
			kind: 'number',
			min: 0.05,
			max: 1,
			step: 0.05,
			show: percent,
			default: 0.5
		},
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.mist?.ground,
		read: (environment) => environment.mist?.ground?.density ?? 0.5,
		write: (environment, value) => withGround(environment, { density: value as number }),
		name: 'Change the ground mist'
	},
	{
		def: { id: 'groundMistColor', label: 'Colour', hint: "The ground mist's colour: the mist's when not set", kind: 'color', default: toHex(MIST) },
		fold: SKY_AND_MIST,
		when: (environment) => !!environment.mist?.ground,
		read: (environment) => toHex(groundColor(environment)),
		write: (environment, value) => withGround(environment, { color: fromHex(value as string) }),
		name: 'Change the ground mist'
	}
]

/**
 * The controls of the wind (`MapWind`): the grass, the weather and mist in places move with it
 *
 * @beta
 */
export const WIND_SETTINGS: readonly LookSetting[] = [
	{
		def: {
			id: 'wind',
			label: 'Wind',
			hint: 'A wind over the map: the grass sways with it, rain slants, snow and mist drift',
			kind: 'toggle',
			default: false
		},
		fold: WIND,
		read: (environment) => !!environment.wind,
		write: (environment, value) => ({ wind: value ? { ...A_WIND, ...environment.wind } : undefined }),
		name: 'Change the wind'
	},
	{
		def: {
			id: 'windAround',
			label: 'Blows towards',
			hint: 'Degrees around from north, clockwise seen from above: 90 is east',
			kind: 'number',
			min: 0,
			max: 360,
			step: 5,
			show: degrees,
			default: A_WIND.around
		},
		fold: WIND,
		when: (environment) => !!environment.wind,
		read: (environment) => environment.wind?.around ?? A_WIND.around,
		write: (environment, value) => withWind(environment, { around: value as number }),
		name: 'Change the wind'
	},
	{
		def: {
			id: 'windStrength',
			label: 'Strength',
			hint: 'Still at 0, a gale at 100%',
			kind: 'number',
			min: 0,
			max: 1,
			step: 0.05,
			show: percent,
			default: A_WIND.strength
		},
		fold: WIND,
		when: (environment) => !!environment.wind,
		read: (environment) => environment.wind?.strength ?? A_WIND.strength,
		write: (environment, value) => withWind(environment, { strength: value as number }),
		name: 'Change the wind'
	},
	{
		def: {
			id: 'windGusts',
			label: 'Gusts',
			hint: 'How much it comes and goes: steady at 0',
			kind: 'number',
			min: 0,
			max: 1,
			step: 0.05,
			show: percent,
			default: 0.3
		},
		fold: WIND,
		when: (environment) => !!environment.wind,
		read: (environment) => environment.wind?.gusts ?? 0.3,
		write: (environment, value) => withWind(environment, { gusts: value as number }),
		name: 'Change the wind'
	}
]

/**
 * What the Look panel's settings are read against, past the map: what each kind of weather looks like, the sounds there are
 *
 * @beta
 */
export interface LookContext {
	/** The game's picture (`GameView.world.picture`): what the map's is over, shown where the map says nothing */
	picture?: MapPicture
	/** A kind of weather's look, the client's or the game's: what the map's weather is when it says nothing */
	weatherLook?: (kind: string) => WeatherLook | undefined
	/** The sounds there are to pick, by name */
	sounds?: () => readonly string[]
	/** What the game says of shadows (`GameView.world.shadows`, `WorldShadows.look`): what the map's is over */
	shadows?: MapShadows
	/** What the game says of seeing through (`GameView.world.seeThrough`, `WorldSeeThrough.look`): what the map's is over */
	seeThrough?: SeeThroughLook
	/** What the game says of detail by distance (`GameView.world.detail`, `WorldDetail.look`): what the map's is over */
	detail?: DetailLook
}

const WEATHER = 'Weather'
const times = (value: number) => `×${value.toFixed(2)}`

/**
 * The controls of the weather (`MapWeather`), each over its kind's look (`WeatherLook`): how much, which way (its own,
 * or the wind's), colour, how much it shows, size, speed, splashes and sound. Shown while there is weather
 *
 * @beta
 */
export function weatherSettings(context: LookContext = {}): LookSetting[] {
	const look = (environment: MapEnvironment): WeatherLook | undefined => {
		// the game's look of the kind, as the game draws it: none of the client's own (C16)
		const kind = environment.weather?.kind
		return kind ? context.weatherLook?.(kind) : undefined
	}
	const weather = (environment: MapEnvironment) => environment.weather
	const write = (environment: MapEnvironment, change: Partial<MapWeather>): Partial<MapEnvironment> => {
		const now = environment.weather
		if (!now) return {}
		const next = { ...now, ...change }
		return { weather: Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined)) as unknown as MapWeather }
	}
	const when = (environment: MapEnvironment) => !!environment.weather
	/** Whether the kind is one drawn as particles (the client's, or a look of the game's): not a part of the game's own */
	const particles = (environment: MapEnvironment) => !!environment.weather && !!look(environment)
	const name = 'Change the weather'
	const rgb = (environment: MapEnvironment): number[] => weather(environment)?.color ?? look(environment)?.color.slice(0, 3) ?? [1, 1, 1]
	return [
		{
			def: { id: 'weatherAmount', label: 'How much', kind: 'number', min: 0.05, max: 1, step: 0.05, show: percent, default: 0.5 },
			fold: WEATHER,
			when,
			read: (environment) => weather(environment)?.amount ?? 0.5,
			write: (environment, value) => write(environment, { amount: value as number }),
			name
		},
		{
			def: { id: 'weatherOwnWay', label: 'Its own way', hint: 'Falls the way it says, not with the wind', kind: 'toggle', default: false },
			fold: WEATHER,
			when: particles,
			read: (environment) => !!weather(environment)?.direction,
			write: (environment, value) =>
				write(environment, {
					direction: value ? { around: environment.wind?.around ?? look(environment)?.direction?.around ?? 90, tilt: 15 } : undefined
				}),
			name
		},
		{
			def: {
				id: 'weatherAround',
				label: 'Slants towards',
				hint: 'Degrees around from north, clockwise: 90 is east',
				kind: 'number',
				min: 0,
				max: 360,
				step: 5,
				show: degrees,
				default: 90
			},
			fold: WEATHER,
			when: (environment) => !!weather(environment)?.direction,
			read: (environment) => weather(environment)?.direction?.around ?? 90,
			write: (environment, value) => write(environment, { direction: { tilt: 15, ...weather(environment)?.direction, around: value as number } }),
			name
		},
		{
			def: {
				id: 'weatherTilt',
				label: 'Slant',
				hint: 'Degrees from straight down',
				kind: 'number',
				min: 0,
				max: 60,
				step: 1,
				show: degrees,
				default: 15
			},
			fold: WEATHER,
			when: (environment) => !!weather(environment)?.direction,
			read: (environment) => weather(environment)?.direction?.tilt ?? 15,
			write: (environment, value) => write(environment, { direction: { around: 90, ...weather(environment)?.direction, tilt: value as number } }),
			name
		},
		{
			def: { id: 'weatherColor', label: 'Colour', hint: "Its colour: its kind's when not set", kind: 'color', default: '#ffffff' },
			fold: WEATHER,
			when: particles,
			read: (environment) => toHex(rgb(environment)),
			write: (environment, value) => write(environment, { color: fromHex(value as string) }),
			name
		},
		{
			def: {
				id: 'weatherOpacity',
				label: 'Shows',
				hint: 'How much each drop or flake shows',
				kind: 'number',
				min: 0.05,
				max: 1,
				step: 0.05,
				show: percent,
				default: 0.5
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.opacity ?? look(environment)?.color[3] ?? 0.5,
			write: (environment, value) => write(environment, { opacity: value as number }),
			name
		},
		{
			def: {
				id: 'weatherSize',
				label: 'Size',
				hint: "How big each is, times its kind's",
				kind: 'number',
				min: 0.25,
				max: 4,
				step: 0.05,
				show: times,
				default: 1
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.size ?? 1,
			write: (environment, value) => write(environment, { size: value as number }),
			name
		},
		{
			def: {
				id: 'weatherSpeed',
				label: 'Speed',
				hint: "How fast it falls, times its kind's",
				kind: 'number',
				min: 0.25,
				max: 3,
				step: 0.05,
				show: times,
				default: 1
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.speed ?? 1,
			write: (environment, value) => write(environment, { speed: value as number }),
			name
		},
		{
			def: {
				id: 'weatherSplashes',
				label: 'Splashes',
				hint: 'Small splashes where it meets the ground. At medium quality and up',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: 0
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.splashes ?? look(environment)?.splashes ?? 0,
			write: (environment, value) => write(environment, { splashes: value as number }),
			name
		},
		{
			def: {
				id: 'weatherSwing',
				label: 'Swing',
				hint: 'How much each flutters side to side as it falls',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: 0
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.swing ?? look(environment)?.swing ?? 0,
			write: (environment, value) => write(environment, { swing: value as number }),
			name
		},
		{
			def: {
				id: 'weatherSettle',
				label: 'Settles',
				hint: 'How white it leaves the ground, the more the more falls',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: 0
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.settle ?? look(environment)?.settle ?? 0,
			write: (environment, value) => write(environment, { settle: value as number }),
			name
		},
		{
			def: {
				id: 'weatherSound',
				label: 'Sound',
				hint: 'A sound that loops while it falls, louder the more falls',
				kind: 'choice',
				options: [{ value: '', label: 'None' }, ...(context.sounds?.() ?? []).map((sound) => ({ value: sound, label: sound }))],
				default: ''
			},
			fold: WEATHER,
			when: particles,
			read: (environment) => weather(environment)?.sound ?? look(environment)?.sound ?? '',
			write: (environment, value) => write(environment, { sound: value as string }),
			name
		},
		{
			def: {
				id: 'weatherVolume',
				label: 'Volume',
				hint: 'How loud its sound is when the most falls',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: 0.6
			},
			fold: WEATHER,
			when: (environment) => particles(environment) && !!(weather(environment)?.sound ?? look(environment)?.sound),
			read: (environment) => weather(environment)?.volume ?? look(environment)?.volume ?? 0.6,
			write: (environment, value) => write(environment, { volume: value as number }),
			name
		}
	]
}

/** The controls of a place of the weather (`MapWeatherArea`): how much of it falls there */
function weatherAreaFields(of: AreaOf<MapWeatherArea>): LookSetting[] {
	const { area, write, id } = of
	return [
		{
			def: {
				id: id('amount'),
				label: 'How much',
				hint: "Of the weather's amount, what falls here",
				kind: 'number',
				min: 0.05,
				max: 1,
				step: 0.05,
				show: percent,
				default: 1
			},
			fold: WEATHER,
			when: (environment) => !!area(environment),
			read: (environment) => area(environment)?.amount ?? 1,
			write: (environment, value) => write(environment, { amount: value as number }),
			name: 'Change where it falls'
		}
	]
}

const CLOUD_FOLD = 'Cloud layer'
const cells = (value: number) => `${value}`

/** The layer with a change to it: as the client's defaults where it says nothing */
const withLayer = (environment: MapEnvironment, change: Partial<MapCloudLayer>): Partial<MapEnvironment> => {
	const next: MapCloudLayer = { ...environment.cloudLayer, ...change }
	for (const key of Object.keys(next) as (keyof MapCloudLayer)[]) if (next[key] === undefined) delete next[key]
	return { cloudLayer: next }
}

/**
 * The controls of the cloud layer (`MapCloudLayer`): its height, size, cover, look, shadows, drift and swing
 *
 * @beta
 */
export const CLOUD_LAYER_SETTINGS: readonly LookSetting[] = (() => {
	const layer = (environment: MapEnvironment) => environment.cloudLayer
	const when = (environment: MapEnvironment) => !!layer(environment)
	const name = 'Change the cloud layer'
	const number = (
		id: string,
		label: string,
		hint: string,
		bounds: [number, number, number],
		read: (layer: MapCloudLayer) => number,
		write: (value: number, layer: MapCloudLayer) => Partial<MapCloudLayer>,
		show?: (value: number) => string,
		shown: (environment: MapEnvironment) => boolean = when
	): LookSetting => ({
		def: { id, label, hint, kind: 'number', min: bounds[0], max: bounds[1], step: bounds[2], show, default: read({}) },
		fold: CLOUD_FOLD,
		when: shown,
		read: (environment) => read(layer(environment) ?? {}),
		write: (environment, value) => withLayer(environment, write(value as number, layer(environment) ?? {})),
		name
	})
	return [
		{
			def: {
				id: 'cloudLayer',
				label: 'Cloud layer',
				hint: 'Clouds that float over the map, drift, and cast shadows on what is under them',
				kind: 'toggle',
				default: false
			},
			fold: CLOUD_FOLD,
			read: (environment) => !!layer(environment),
			write: (environment, value) => ({ cloudLayer: value ? { shadows: 0.4, ...layer(environment) } : undefined }),
			name
		},
		number(
			'cloudLayerHeight',
			'Floats at',
			'How high over the ground, in cells: the camera sees it while above it',
			[4, 60, 1],
			(l) => l.height ?? CLOUD_LAYER.height,
			(height) => ({ height }),
			cells
		),
		number(
			'cloudLayerScale',
			'Cloud size',
			'How big a cloud is, in cells',
			[4, 80, 1],
			(l) => l.scale ?? CLOUD_LAYER.scale,
			(scale) => ({ scale }),
			cells
		),
		number(
			'cloudLayerCover',
			'Cover',
			'How much of it is cloud',
			[0, 1, 0.05],
			(l) => l.cover ?? CLOUD_LAYER.cover,
			(cover) => ({ cover }),
			percent
		),
		number(
			'cloudLayerOpacity',
			'Shows',
			'How much the clouds show',
			[0.05, 1, 0.05],
			(l) => l.opacity ?? CLOUD_LAYER.opacity,
			(opacity) => ({ opacity }),
			percent
		),
		number(
			'cloudLayerShadows',
			'Shadows',
			'How dark their shadows are on what is under them. At medium quality and up',
			[0, 1, 0.05],
			(l) => l.shadows ?? 0,
			(shadows) => ({ shadows }),
			percent
		),
		{
			def: {
				id: 'cloudLayerVolumetric',
				label: 'Volumetric',
				hint: 'Clouds with sides and tops, lit by the sun, that the camera looks into: at high quality, the flat layer with the same clouds otherwise',
				kind: 'toggle',
				default: false
			},
			fold: CLOUD_FOLD,
			when,
			read: (environment) => !!layer(environment)?.volumetric,
			write: (environment, value) => withLayer(environment, { volumetric: value ? true : undefined }),
			name
		},
		number(
			'cloudLayerThickness',
			'Thickness',
			'How tall the clouds are, in cells, from where the layer floats up',
			[1, 20, 0.5],
			(l) => l.thickness ?? CLOUD_VOLUME.thickness,
			(thickness) => ({ thickness }),
			cells,
			(e) => !!layer(e)?.volumetric
		),
		{
			def: { id: 'cloudLayerColor', label: 'Colour', hint: 'Their colour', kind: 'color', default: '#ffffff' },
			fold: CLOUD_FOLD,
			when,
			read: (environment) => toHex(layer(environment)?.color ?? [1, 1, 1]),
			write: (environment, value) => withLayer(environment, { color: fromHex(value as string) }),
			name
		},
		{
			def: { id: 'cloudLayerOwnDrift', label: 'Its own drift', hint: 'Drifts the way it says, not with the wind', kind: 'toggle', default: false },
			fold: CLOUD_FOLD,
			when,
			read: (environment) => !!layer(environment)?.drift,
			write: (environment, value) => withLayer(environment, { drift: value ? { x: 1, z: 0 } : undefined }),
			name
		},
		number(
			'cloudLayerDriftX',
			'Drift east',
			'Cells a second along x: west below 0',
			[-6, 6, 0.1],
			(l) => l.drift?.x ?? 1,
			(x, l) => ({ drift: { z: 0, ...l.drift, x } }),
			undefined,
			(e) => !!layer(e)?.drift
		),
		number(
			'cloudLayerDriftZ',
			'Drift south',
			'Cells a second along z: north below 0',
			[-6, 6, 0.1],
			(l) => l.drift?.z ?? 0,
			(z, l) => ({ drift: { x: 0, ...l.drift, z } }),
			undefined,
			(e) => !!layer(e)?.drift
		),
		number(
			'cloudLayerSwing',
			'Swing',
			'A slow back and forth on top of the drift, in cells: none at 0',
			[0, 30, 0.5],
			(l) => l.swing?.amount ?? 0,
			(amount, l) => ({ swing: amount > 0 ? { seconds: 30, ...l.swing, amount } : undefined }),
			cells
		),
		number(
			'cloudLayerSwingSeconds',
			'Swing takes',
			'Seconds for one back and forth',
			[2, 180, 1],
			(l) => l.swing?.seconds ?? 30,
			(seconds, l) => ({ swing: { amount: 5, ...l.swing, seconds } }),
			(value) => `${value} s`,
			(e) => !!layer(e)?.swing
		)
	]
})()

/** The controls of a patch of the cloud layer (`MapCloudPatch`): its cover and soft edge */
function cloudPatchFields(of: AreaOf<MapCloudPatch>): LookSetting[] {
	const { area: patch, write, id } = of
	const when = (environment: MapEnvironment) => !!patch(environment)
	const name = 'Change a patch of clouds'
	return [
		{
			def: {
				id: id('cover'),
				label: 'Cover',
				hint: 'How much of it is cloud here',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: 0.5
			},
			fold: CLOUD_FOLD,
			when,
			read: (environment) => patch(environment)?.cover ?? environment.cloudLayer?.cover ?? CLOUD_LAYER.cover,
			write: (environment, value) => write(environment, { cover: value as number }),
			name
		},
		{
			def: {
				id: id('softness'),
				label: 'Soft edge',
				hint: 'How far its edge fades, in cells',
				kind: 'number',
				min: 0,
				max: 24,
				step: 0.5,
				default: CLOUD_LAYER.softness
			},
			fold: CLOUD_FOLD,
			when,
			read: (environment) => patch(environment)?.softness ?? CLOUD_LAYER.softness,
			write: (environment, value) => write(environment, { softness: value as number }),
			name
		}
	]
}

/** A place of the look as its controls reach it: read from a look, a change to it as a change of the look, its controls' ids */
interface AreaOf<T> {
	area(environment: MapEnvironment): T | undefined
	write(environment: MapEnvironment, change: Partial<T>): Partial<MapEnvironment>
	id(field: string): string
}

/**
 * The controls of a place of the mist, the weather or the cloud layer, by its kind and id (`AreaKind`): an area of
 * mist's heights, thickness, colour, soft edge and drift; how much of the weather falls in a place; a patch of
 * clouds' cover and soft edge. Each control's id is `<kind>.<id>.<field>`
 *
 * @beta
 */
export function areaSettings(kind: AreaKind, id: number, context: LookContext = {}): LookSetting[] {
	const list = placedList(kind)
	const area = (environment: MapEnvironment) => list.read({ environment }).find((each) => each.id === id)
	const of: AreaOf<PlacedItems[AreaKind]> = {
		area,
		write: (environment, change) => {
			const found = area(environment)
			if (!found) return {}
			const next = Object.fromEntries(Object.entries({ ...found, ...change }).filter(([, value]) => value !== undefined))
			const written = { environment: structuredClone(environment) }
			list.write(written, list.read(written).map((each) => (each.id === id ? next : each)) as never)
			return { [list.part]: written.environment?.[list.part] }
		},
		id: (field) => `${kind}.${id}.${field}`
	}
	if (kind === 'mistAreas') return mistAreaFields(of as AreaOf<MapMistArea>)
	if (kind === 'weatherAreas') return weatherAreaFields(of as AreaOf<MapWeatherArea>)
	if (kind === 'pictureZones') return pictureZoneFields(of as AreaOf<MapPictureZone>, context)
	return cloudPatchFields(of as AreaOf<MapCloudPatch>)
}

/**
 * What an area of mist starts as, where it does not say
 *
 * @beta
 */
export const MIST_AREA = { base: 0, top: 3, density: 0.5, softness: 1 }

/** The controls of an area of mist (`MapMistArea`): its heights, thickness, colour, soft edge and drift */
function mistAreaFields(of: AreaOf<MapMistArea>): LookSetting[] {
	const { area, write, id } = of
	const name = 'Change mist in a place'
	const when = (environment: MapEnvironment) => !!area(environment)
	return [
		{
			def: {
				id: id('base'),
				label: 'Lies at',
				hint: 'The height it starts at',
				kind: 'number',
				min: -4,
				max: 24,
				step: 0.25,
				show: height,
				default: MIST_AREA.base
			},
			fold: SKY_AND_MIST,
			when,
			read: (environment) => area(environment)?.base ?? MIST_AREA.base,
			write: (environment, value) => write(environment, { base: value as number }),
			name
		},
		{
			def: {
				id: id('top'),
				label: 'Gone at',
				hint: 'The height it reaches up to',
				kind: 'number',
				min: -4,
				max: 24,
				step: 0.25,
				show: height,
				default: MIST_AREA.top
			},
			fold: SKY_AND_MIST,
			when,
			read: (environment) => area(environment)?.top ?? MIST_AREA.top,
			write: (environment, value) => write(environment, { top: value as number }),
			name
		},
		{
			def: {
				id: id('density'),
				label: 'Thickness',
				hint: 'How much of what is behind a cell of it is hidden',
				kind: 'number',
				min: 0.05,
				max: 1,
				step: 0.05,
				show: percent,
				default: MIST_AREA.density
			},
			fold: SKY_AND_MIST,
			when,
			read: (environment) => area(environment)?.density ?? MIST_AREA.density,
			write: (environment, value) => write(environment, { density: value as number }),
			name
		},
		{
			def: {
				id: id('color'),
				label: 'Colour',
				hint: "Its colour: the ground mist's, or the mist's, when not set",
				kind: 'color',
				default: toHex(MIST)
			},
			fold: SKY_AND_MIST,
			when,
			read: (environment) => toHex(area(environment)?.color ?? groundColor(environment)),
			write: (environment, value) => write(environment, { color: fromHex(value as string) }),
			name
		},
		{
			def: {
				id: id('softness'),
				label: 'Soft edge',
				hint: 'How far its edge fades, in cells. 0 for a sharp one',
				kind: 'number',
				min: 0,
				max: 6,
				step: 0.25,
				default: MIST_AREA.softness
			},
			fold: SKY_AND_MIST,
			when,
			read: (environment) => area(environment)?.softness ?? MIST_AREA.softness,
			write: (environment, value) => write(environment, { softness: value as number }),
			name
		},
		{
			def: { id: id('drift'), label: 'Drifts', hint: 'Wisps that drift across it: still and even without', kind: 'toggle', default: false },
			fold: SKY_AND_MIST,
			when,
			read: (environment) => !!area(environment)?.drift,
			write: (environment, value) => write(environment, { drift: value ? { x: 0.5, z: 0.2 } : undefined }),
			name
		},
		{
			def: {
				id: id('driftX'),
				label: 'Drift east',
				hint: 'Cells a second along x: west below 0',
				kind: 'number',
				min: -3,
				max: 3,
				step: 0.1,
				default: 0.5
			},
			fold: SKY_AND_MIST,
			when: (environment) => !!area(environment)?.drift,
			read: (environment) => area(environment)?.drift?.x ?? 0,
			write: (environment, value) => write(environment, { drift: { z: 0, ...area(environment)?.drift, x: value as number } }),
			name
		},
		{
			def: {
				id: id('driftZ'),
				label: 'Drift south',
				hint: 'Cells a second along z: north below 0',
				kind: 'number',
				min: -3,
				max: 3,
				step: 0.1,
				default: 0.2
			},
			fold: SKY_AND_MIST,
			when: (environment) => !!area(environment)?.drift,
			read: (environment) => area(environment)?.drift?.z ?? 0,
			write: (environment, value) => write(environment, { drift: { x: 0, ...area(environment)?.drift, z: value as number } }),
			name
		}
	]
}

const GLOW = 'Glow'
/** The map's glow with a change: what is as by default left out, none left none */
function withGlow(environment: MapEnvironment, key: 'strength' | 'night' | 'spread', value: number): Partial<MapEnvironment> {
	const glow: MapGlow = { ...environment.glow, [key]: value }
	if (glow[key] === 1 && key !== 'night') delete glow[key]
	return { glow: Object.keys(glow).length ? glow : undefined }
}

/**
 * The Look panel's Glow: how what is emissive glows past its edges on this map (`MapEnvironment.glow`)
 *
 * @beta
 */
export const GLOW_SETTINGS: readonly LookSetting[] = [
	{
		def: {
			id: 'glowStrength',
			label: 'Glow by day',
			hint: 'How brightly what shines (a lamp’s glass, a rune, magic) glows past its edges by day: 100% as the game says',
			kind: 'number',
			min: 0,
			max: 3,
			step: 0.05,
			show: percent,
			default: 1
		},
		fold: GLOW,
		read: (environment) => environment.glow?.strength ?? 1,
		write: (environment, value) => withGlow(environment, 'strength', value as number),
		name: 'Change the glow'
	},
	{
		def: {
			id: 'glowNight',
			label: 'Glow at night',
			hint: 'How brightly it glows once the lights are fully on: as by day unless set',
			kind: 'number',
			min: 0,
			max: 3,
			step: 0.05,
			show: percent,
			default: 1
		},
		fold: GLOW,
		read: (environment) => environment.glow?.night ?? environment.glow?.strength ?? 1,
		write: (environment, value) => withGlow(environment, 'night', value as number),
		name: 'Change the glow'
	},
	{
		def: {
			id: 'glowSpread',
			label: 'Spread',
			hint: 'How far the glow reaches past its edges: 100% as the game says, 200% twice as far',
			kind: 'number',
			min: 0.1,
			max: 4,
			step: 0.05,
			show: percent,
			default: 1
		},
		fold: GLOW,
		read: (environment) => environment.glow?.spread ?? 1,
		write: (environment, value) => withGlow(environment, 'spread', value as number),
		name: 'Change the glow'
	}
]

const SHADOWS = 'Shadows'
/** The map's shadows with a change: none left none */
function withShadowsChange(environment: MapEnvironment, change: MapShadows): Partial<MapEnvironment> {
	const shadows: MapShadows = { ...environment.shadows, ...change }
	return { shadows: Object.keys(shadows).length ? shadows : undefined }
}
/** What decides a part of the shadows now: the map's, over the game's, over the client's */
const shadowRead = <K extends keyof MapShadows>(environment: MapEnvironment, context: LookContext, key: K): Required<MapShadows>[K] =>
	(environment.shadows?.[key] ?? context.shadows?.[key] ?? SHADOW_DEFAULTS[key]) as Required<MapShadows>[K]
/**
 * The Look panel's Shadows: which things cast the sun's shadow on this map (`MapEnvironment.shadows`)
 *
 * @beta
 */
export const shadowSettings = (context: LookContext = {}): LookSetting[] => [
	{
		def: {
			id: 'shadowsCull',
			label: 'Small things near only',
			hint: 'Small things far from the camera cast no shadow: a map seen from far draws fast. Off draws every shadow',
			kind: 'toggle',
			default: true
		},
		fold: SHADOWS,
		read: (environment) => shadowRead(environment, context, 'cull'),
		write: (environment, value) => withShadowsChange(environment, { cull: value as boolean }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsSmall',
			label: 'Small',
			hint: 'How big a thing is at most to be small: the longest side of what it is drawn in',
			kind: 'number',
			min: 0,
			max: 12,
			step: 0.25,
			show: cells,
			default: SHADOW_DEFAULTS.small
		},
		fold: SHADOWS,
		when: (environment) => shadowRead(environment, context, 'cull'),
		read: (environment) => shadowRead(environment, context, 'small'),
		write: (environment, value) => withShadowsChange(environment, { small: value as number }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsNear',
			label: 'Near',
			hint: 'How far from the camera a small thing still casts its shadow',
			kind: 'number',
			min: 10,
			max: 300,
			step: 5,
			show: cells,
			default: SHADOW_DEFAULTS.near
		},
		fold: SHADOWS,
		when: (environment) => shadowRead(environment, context, 'cull'),
		read: (environment) => shadowRead(environment, context, 'near'),
		write: (environment, value) => withShadowsChange(environment, { near: value as number }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsSmallFade',
			label: 'Small things stop over',
			hint: 'Over how many cells before Near small things stop casting, one by one: 0 all at Near',
			kind: 'number',
			min: 0,
			max: 100,
			step: 1,
			show: cells,
			default: SHADOW_DEFAULTS.smallFade
		},
		fold: SHADOWS,
		read: (environment) => shadowRead(environment, context, 'smallFade'),
		write: (environment, value) => withShadowsChange(environment, { smallFade: value as number }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsUnitsCascades',
			label: 'Units into parts',
			hint: 'How many parts of the shadows a unit is drawn into at most, of those its shadow falls in: 1 draws less and cuts one across a seam, 0 no limit',
			kind: 'number',
			min: 0,
			max: 4,
			step: 1,
			default: SHADOW_DEFAULTS.unitsCascades
		},
		fold: SHADOWS,
		read: (environment) => shadowRead(environment, context, 'unitsCascades'),
		write: (environment, value) => withShadowsChange(environment, { unitsCascades: value as number }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsDistance',
			label: 'Distance',
			hint: 'How far from the camera the shadows are drawn: 0 as far as the camera sees ground',
			kind: 'number',
			min: 0,
			max: 400,
			step: 5,
			show: cells,
			default: SHADOW_DEFAULTS.distance
		},
		fold: SHADOWS,
		read: (environment) => shadowRead(environment, context, 'distance'),
		write: (environment, value) => withShadowsChange(environment, { distance: value as number }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsCascades',
			label: 'Parts at most',
			hint: 'How many parts the shadows are split into at most: fewer draws faster, each part blurrier. 0 as the quality says',
			kind: 'number',
			min: 0,
			max: 4,
			step: 1,
			default: SHADOW_DEFAULTS.cascades
		},
		fold: SHADOWS,
		read: (environment) => shadowRead(environment, context, 'cascades'),
		write: (environment, value) => withShadowsChange(environment, { cascades: value as number }),
		name: 'Change the shadows'
	},
	{
		def: {
			id: 'shadowsFade',
			label: 'Fade',
			hint: 'Over how many cells before their far edge the shadows ease to none: 0 they cut in a line',
			kind: 'number',
			min: 0,
			max: 60,
			step: 1,
			show: cells,
			default: SHADOW_DEFAULTS.fade
		},
		fold: SHADOWS,
		read: (environment) => shadowRead(environment, context, 'fade'),
		write: (environment, value) => withShadowsChange(environment, { fade: value as number }),
		name: 'Change the shadows'
	}
]

const SEE_THROUGH = 'See through'
/** The map's see-through with a change: none left none */
function withSeeThroughChange(environment: MapEnvironment, change: MapSeeThrough): Partial<MapEnvironment> {
	const seeThrough: MapSeeThrough = { ...environment.seeThrough, ...change }
	return { seeThrough: Object.keys(seeThrough).length ? seeThrough : undefined }
}
/** What decides a part of the see-through now: the map's, over the game's, over the client's (off when neither says) */
function seeThroughRead<K extends keyof MapSeeThrough>(environment: MapEnvironment, context: LookContext, key: K): unknown {
	const own = environment.seeThrough?.[key] ?? context.seeThrough?.[key as keyof SeeThroughLook]
	if (own !== undefined) return own
	if (key === 'on') return environment.seeThrough !== undefined || context.seeThrough !== undefined
	return SEE_THROUGH_DEFAULTS[key as Exclude<K, 'on'>]
}
const seeThroughOn = (context: LookContext) => (environment: MapEnvironment) => seeThroughRead(environment, context, 'on') === true
/**
 * The Look panel's See through: trees and scenery seen through where they hide units on this map
 * (`MapEnvironment.seeThrough`), over the game's (`GameView.world.seeThrough`)
 *
 * @beta
 */
export const seeThroughSettings = (context: LookContext = {}): LookSetting[] => {
	const on = seeThroughOn(context)
	const toggle = (key: 'trees' | 'doodads' | 'buildings', label: string, hint: string): LookSetting => ({
		def: { id: `seeThrough${label}`, label, hint, kind: 'toggle', default: SEE_THROUGH_DEFAULTS[key] },
		fold: SEE_THROUGH,
		when: on,
		read: (environment) => seeThroughRead(environment, context, key) as boolean,
		write: (environment, value) => withSeeThroughChange(environment, { [key]: value as boolean }),
		name: 'Change what is seen through'
	})
	const amount = (
		key: 'near' | 'pointer' | 'silhouettes',
		label: string,
		hint: string,
		max: number,
		step: number,
		show: (value: number) => string,
		cut: boolean
	): LookSetting => ({
		def: { id: `seeThrough${label}`, label, hint, kind: 'number', min: 0, max, step, show, default: SEE_THROUGH_DEFAULTS[key] },
		fold: SEE_THROUGH,
		when: (environment) => on(environment) && (!cut || seeThroughRead(environment, context, 'style') === 'cutout'),
		read: (environment) => seeThroughRead(environment, context, key) as number,
		write: (environment, value) => withSeeThroughChange(environment, { [key]: value as number }),
		name: 'Change what is seen through'
	})
	return [
		{
			def: {
				id: 'seeThroughOn',
				label: 'See through',
				hint: 'Trees and scenery that stand between the camera and a unit are faded, so no unit is lost behind them. Seen in Play here and in the game',
				kind: 'toggle',
				default: false
			},
			fold: SEE_THROUGH,
			read: (environment) => seeThroughRead(environment, context, 'on') as boolean,
			write: (environment, value) => withSeeThroughChange(environment, { on: value as boolean }),
			name: 'Change what is seen through'
		},
		{
			def: {
				id: 'seeThroughWho',
				label: 'For',
				hint: "Whose units things are seen through for: the player's own, those selected, the player's and allies', every unit seen",
				kind: 'choice',
				options: [
					{ value: 'own', label: 'Own units' },
					{ value: 'selected', label: 'Selected units' },
					{ value: 'allies', label: "Own and allies'" },
					{ value: 'all', label: 'Every unit' }
				],
				default: SEE_THROUGH_DEFAULTS.who
			},
			fold: SEE_THROUGH,
			when: on,
			read: (environment) => {
				const who = seeThroughRead(environment, context, 'who')
				return typeof who === 'string' ? who : 'own'
			},
			write: (environment, value) => withSeeThroughChange(environment, { who: value as MapSeeThrough['who'] }),
			name: 'Change what is seen through'
		},
		{
			def: {
				id: 'seeThroughStyle',
				label: 'How',
				hint: 'Faded: all of what is in the way. Cut out: a round hole through it around each unit. None: the game shows it its own way',
				kind: 'choice',
				options: [
					{ value: 'fade', label: 'Faded' },
					{ value: 'cutout', label: 'Cut out' },
					{ value: 'none', label: 'None' }
				],
				default: SEE_THROUGH_DEFAULTS.style
			},
			fold: SEE_THROUGH,
			when: on,
			read: (environment) => seeThroughRead(environment, context, 'style') as string,
			write: (environment, value) => withSeeThroughChange(environment, { style: value as MapSeeThrough['style'] }),
			name: 'Change what is seen through'
		},
		{
			def: {
				id: 'seeThroughOpacity',
				label: 'Left',
				hint: 'How much of what is in the way is still drawn: 0% none of it, 100% all of it',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: SEE_THROUGH_DEFAULTS.opacity
			},
			fold: SEE_THROUGH,
			when: on,
			read: (environment) => seeThroughRead(environment, context, 'opacity') as number,
			write: (environment, value) => withSeeThroughChange(environment, { opacity: value as number }),
			name: 'Change what is seen through'
		},
		{
			def: {
				id: 'seeThroughFade',
				label: 'Fade',
				hint: 'Seconds it takes to fade out, and back in once nothing is behind it',
				kind: 'number',
				min: 0,
				max: 2,
				step: 0.05,
				show: (value) => `${value.toFixed(2)} s`,
				default: SEE_THROUGH_DEFAULTS.fade
			},
			fold: SEE_THROUGH,
			when: on,
			read: (environment) => seeThroughRead(environment, context, 'fade') as number,
			write: (environment, value) => withSeeThroughChange(environment, { fade: value as number }),
			name: 'Change what is seen through'
		},
		{
			def: {
				id: 'seeThroughRadius',
				label: 'Hole',
				hint: 'How far around a unit the hole is cut, in cells',
				kind: 'number',
				min: 0.5,
				max: 6,
				step: 0.1,
				show: cells,
				default: SEE_THROUGH_DEFAULTS.radius
			},
			fold: SEE_THROUGH,
			when: (environment) => on(environment) && seeThroughRead(environment, context, 'style') === 'cutout',
			read: (environment) => seeThroughRead(environment, context, 'radius') as number,
			write: (environment, value) => withSeeThroughChange(environment, { radius: value as number }),
			name: 'Change what is seen through'
		},
		amount('pointer', 'Pointer', 'A hole round the ground under the pointer too, this far around it, in cells: 0 for none', 6, 0.1, cells, true),
		amount('near', 'Near', 'What stands this near the camera is not drawn: a share of the way to the ground it looks at', 1, 0.05, percent, true),
		amount('silhouettes', 'Shapes', "Where a unit is still hidden, its shape is drawn in its owner's colour, this strong", 1, 0.05, percent, false),
		toggle('trees', 'Trees', 'Trees, mines and the other resources drawn as copies are seen through'),
		toggle('doodads', 'Scenery', "The map's scenery (doodads) is seen through"),
		toggle('buildings', 'Buildings', 'Buildings are seen through')
	]
}

const DETAIL = 'Detail'
/** The map's detail with a change: none left none */
function withDetailChange(environment: MapEnvironment, change: Partial<MapDetail>): Partial<MapEnvironment> {
	const detail: MapDetail = { ...environment.detail, ...change }
	for (const key of Object.keys(detail) as (keyof MapDetail)[]) if (detail[key] === undefined) delete detail[key]
	return { detail: Object.keys(detail).length ? detail : undefined }
}
/**
 * The levels made by `npm run lod` for every model that has them: lighter from 40 cells, lighter still from 80
 *
 * @beta
 */
export const MADE_LEVELS: NonNullable<MapDetail['levels']> = [{}, { ratio: 0.4, from: 40 }, { ratio: 0.15, from: 80 }]
/**
 * The Look panel's Detail: how much detail things are drawn with by their distance on this map (`MapEnvironment.detail`)
 *
 * @beta
 */
export const detailSettings = (context: LookContext = {}): LookSetting[] => [
	{
		def: {
			id: 'detailLevels',
			label: 'Levels',
			hint: 'What every model with no levels of its own is drawn with from far: as the game says, the lighter files made of it (40% from 40 cells, 15% from 80), or at full always',
			kind: 'choice',
			options: [
				{ value: 'game', label: 'As the game says' },
				{ value: 'made', label: 'Lighter files' },
				{ value: 'full', label: 'At full' }
			],
			default: 'game'
		},
		fold: DETAIL,
		read: (environment) => {
			const levels = environment.detail?.levels
			if (!levels) return 'game'
			return levels.length <= 1 ? 'full' : 'made'
		},
		write: (environment, value) => withDetailChange(environment, { levels: value === 'made' ? MADE_LEVELS : value === 'full' ? [{}] : undefined }),
		name: 'Change the levels of detail'
	},
	{
		def: {
			id: 'detailScale',
			label: 'Distances',
			hint: 'Every distance a level starts from, times this: under ×1 lighter sooner (a forest map), over later',
			kind: 'number',
			min: 0.25,
			max: 3,
			step: 0.05,
			show: times,
			default: 1
		},
		fold: DETAIL,
		read: (environment) => environment.detail?.scale ?? context.detail?.scale ?? 1,
		write: (environment, value) =>
			withDetailChange(environment, { scale: value === 1 && context.detail?.scale === undefined ? undefined : (value as number) }),
		name: 'Change the levels of detail'
	},
	{
		def: {
			id: 'detailCull',
			label: 'Nothing past',
			hint: 'Scenery, trees and mines farther from the camera than this are not drawn at all, nor cast a shadow: 0 for no limit',
			kind: 'number',
			min: 0,
			max: 1000,
			step: 10,
			show: (value) => (value ? cells(value) : 'No limit'),
			default: 0
		},
		fold: DETAIL,
		read: (environment) => environment.detail?.cull ?? context.detail?.cull ?? 0,
		write: (environment, value) => withDetailChange(environment, { cull: (value as number) || undefined }),
		name: 'Change the levels of detail'
	},
	{
		def: {
			id: 'detailPreload',
			label: 'Ready ahead',
			hint: 'How far past the edges of the view what is there is drawn already, so trees and units are ready before the camera brings them in: a little more drawn off the screen',
			kind: 'number',
			min: 0,
			max: 100,
			step: 2,
			show: (value) => (value ? cells(value) : 'In view only'),
			default: 0
		},
		fold: DETAIL,
		read: (environment) => environment.detail?.preload ?? context.detail?.preload ?? 0,
		write: (environment, value) =>
			withDetailChange(environment, {
				preload: value === (context.detail?.preload ?? 0) && environment.detail?.preload === undefined ? undefined : (value as number)
			}),
		name: 'Change the levels of detail'
	},
	{
		def: {
			id: 'detailShadowBias',
			label: 'Shadow levels',
			hint: 'How many levels lighter than it is drawn a thing casts its shadow: nobody sees a leaf’s shadow',
			kind: 'number',
			min: 0,
			max: 3,
			step: 1,
			show: (value) => (value ? `${value} level${value === 1 ? '' : 's'}` : 'As drawn'),
			default: 0
		},
		fold: DETAIL,
		read: (environment) => environment.detail?.shadowBias ?? context.detail?.shadowBias ?? 0,
		write: (environment, value) => withDetailChange(environment, { shadowBias: value as number }),
		name: 'Change the levels of detail'
	}
]

const PICTURE = 'Picture'
type PicturePart = 'day' | 'night'
type PictureKey = Exclude<keyof MapPictureLook, never>

/**
 * Where the picture's controls read and write: the map's own picture (`MapEnvironment.picture`), over the game's; or a
 * zone's look (`MapPictureZone.look`), over the map's
 *
 * @beta
 */
export interface PictureTarget {
	/** A control's id, by its part and field */
	id(part: PicturePart, key: string): string
	/** What the history calls a change of it */
	name(part: PicturePart): string
	/** Whether its controls apply: for a zone, while it is there */
	when?(environment: MapEnvironment): boolean
	/** The picture as it says now: the map's, the zone's */
	read(environment: MapEnvironment): MapPicture | undefined
	/**
	 * What shows where it says nothing, by day or at night (none at night for as by day): the game's under the map's (the
	 * game's night over the map's day), the map's under a zone's (the zone's day over the map's night)
	 */
	under(environment: MapEnvironment, part: PicturePart, key: PictureKey): unknown
	/** The look with the picture written (none for nothing left of it) */
	write(environment: MapEnvironment, picture: MapPicture | undefined): Partial<MapEnvironment>
}

/** The map's own picture, over the game's */
const mapPicture = (context: LookContext): PictureTarget => ({
	id: (part, key) => (part === 'day' ? `picture.${key}` : `pictureNight.${key}`),
	name: (part) => (part === 'day' ? 'Change the picture' : 'Change the picture at night'),
	read: (environment) => environment.picture,
	under: (_, part, key) => {
		const game = context.picture ?? {}
		return part === 'day' ? (game[key] ?? PLAIN_PICTURE[key as keyof typeof PLAIN_PICTURE]) : game.night?.[key]
	},
	write: (_, picture) => ({ picture })
})

/** What a part of a picture says: its own, else what is under it; at night its own at night, else what is under it at night, else as by day */
const pictureRead = (environment: MapEnvironment, target: PictureTarget, part: PicturePart, key: PictureKey): unknown => {
	const own = target.read(environment) ?? {}
	const day = own[key] ?? target.under(environment, 'day', key)
	return part === 'day' ? day : (own.night?.[key] ?? target.under(environment, 'night', key) ?? day)
}

/** The picture with a part of it changed: what is left of nothing is none */
function withPictureChange(
	environment: MapEnvironment,
	target: PictureTarget,
	part: PicturePart,
	key: PictureKey,
	value: unknown
): Partial<MapEnvironment> {
	const picture: MapPicture = { ...target.read(environment) }
	if (part === 'day') Object.assign(picture, { [key]: value })
	else picture.night = { ...picture.night, [key]: value }
	if (value === undefined || value === '') {
		if (part === 'day') delete picture[key]
		else delete picture.night![key]
	}
	return target.write(environment, Object.keys(picture).length ? picture : undefined)
}

const times2 = (value: number) => `×${value.toFixed(2)}`

/**
 * The picture's settings of one part: by day, or at night (shown while the picture has a night look of its own). The
 * map's own picture's (`MapEnvironment.picture`) when no `target` is given, or a zone's look's (`areaSettings`)
 *
 * @beta
 */
export function pictureSettings(part: PicturePart, context: LookContext = {}, target: PictureTarget = mapPicture(context)): LookSetting[] {
	const id = (key: string) => target.id(part, key)
	const name = target.name(part)
	const applies = target.when?.bind(target)
	const when = part === 'night' ? (environment: MapEnvironment) => (applies?.(environment) ?? true) && !!target.read(environment)?.night : applies
	const number = (
		key: PictureKey,
		label: string,
		hint: string,
		min: number,
		max: number,
		step: number,
		show: (value: number) => string
	): LookSetting => ({
		def: { id: id(key), label, hint, kind: 'number', min, max, step, show, default: PLAIN_PICTURE[key as keyof typeof PLAIN_PICTURE] as number },
		fold: PICTURE,
		when,
		read: (environment) => pictureRead(environment, target, part, key) as number,
		write: (environment, value) => withPictureChange(environment, target, part, key, value),
		name
	})
	const color = (key: 'tint' | 'vignetteColor', label: string, hint: string): LookSetting => ({
		def: { id: id(key), label, hint, kind: 'color', default: toHex(PLAIN_PICTURE[key]) },
		fold: PICTURE,
		when,
		read: (environment) => toHex(pictureRead(environment, target, part, key) as Rgb),
		write: (environment, value) => withPictureChange(environment, target, part, key, fromHex(value as string)),
		name
	})
	return [
		{
			def: {
				id: id('tone'),
				label: 'Tone',
				hint: 'How bright colours come to what a screen shows: cut off as drawn, a film’s (ACES, soft highlights), or neutral',
				kind: 'choice',
				options: [
					{ value: 'none', label: 'As drawn' },
					{ value: 'standard', label: 'Standard' },
					{ value: 'aces', label: 'Film (ACES)' },
					{ value: 'neutral', label: 'Neutral' }
				],
				default: 'none'
			},
			fold: PICTURE,
			when,
			read: (environment) => pictureRead(environment, target, part, 'tone') as string,
			write: (environment, value) => withPictureChange(environment, target, part, 'tone', value),
			name
		},
		number('exposure', 'Exposure', 'How much light the picture takes in: ×1 as drawn', 0, 4, 0.05, times2),
		number('contrast', 'Contrast', 'More apart, or flatter: ×1 as drawn', 0, 3, 0.05, times2),
		number('saturation', 'Colour', 'How strong the colours are: 0% grey, 100% as drawn', 0, 3, 0.05, percent),
		color('tint', 'Tint', 'The colour the whole picture leans to'),
		number('tintAmount', 'Tint amount', 'How much it leans to the tint', 0, 1, 0.01, percent),
		{
			def: {
				id: id('grade'),
				label: 'Grade',
				hint: 'A look-up table of colours, by its path in textures/ (.3dl, or a picture of one): empty for none',
				kind: 'text',
				default: ''
			},
			fold: PICTURE,
			when,
			read: (environment) => (pictureRead(environment, target, part, 'grade') as string | undefined) ?? '',
			write: (environment, value) => withPictureChange(environment, target, part, 'grade', (value as string).trim() || undefined),
			name
		},
		number('gradeAmount', 'Grade amount', 'How much of the grade', 0, 1, 0.01, percent),
		number('bloom', 'Bloom', 'What is bright bleeding light around it: 0 none', 0, 3, 0.05, percent),
		number('bloomThreshold', 'Bloom from', 'How bright a part must be to bloom', 0, 1, 0.01, percent),
		number('bloomSpread', 'Bloom spread', 'How far the bloom reaches', 0.1, 4, 0.05, percent),
		number('vignette', 'Vignette', 'The edges of the picture darker: 0 none', 0, 3, 0.05, percent),
		color('vignetteColor', 'Vignette colour', 'What the edges go to'),
		number('sharpen', 'Sharpen', 'The edges of things crisper: 0 none', 0, 2, 0.05, percent),
		number('occlusion', 'Occlusion', 'Creases and the feet of what stands darker (where the graphics draw it): 0 none', 0, 3, 0.05, percent),
		number('occlusionRadius', 'Occlusion reach', 'How far around each point it looks, in cells', 0.1, 10, 0.1, (value) => value.toFixed(1))
	]
}

/** Whether a picture has a look of its own at night: a toggle, which makes or takes away the night's look */
const pictureNight = (target: PictureTarget, id: string): LookSetting => ({
	def: {
		id,
		label: 'Its own at night',
		hint: 'A look of its own once the lights are fully on, blended in as they come up',
		kind: 'toggle',
		default: false
	},
	fold: PICTURE,
	when: target.when?.bind(target),
	read: (environment) => !!target.read(environment)?.night,
	write: (environment, value) => {
		const picture: MapPicture = { ...target.read(environment) }
		if (value) picture.night = { ...picture.night }
		else delete picture.night
		return target.write(environment, Object.keys(picture).length ? picture : undefined)
	},
	name: target.name('night')
})

/**
 * Whether the map's picture has a look of its own at night: a toggle, which makes or takes away the night's look
 *
 * @beta
 */
export const PICTURE_NIGHT: LookSetting = pictureNight(mapPicture({}), 'pictureNight')

/** Where a picture zone's own mist starts and ends when it is turned on where the map has none */
const ZONE_FOG = { start: 10, end: 60 }

/**
 * The controls of a zone of the picture (`MapPictureZone`): how far in it blends, its own mist and lean of the light,
 * and its look by day and at night with the picture's own controls (what it says nothing of shows as the map has it)
 */
function pictureZoneFields(of: AreaOf<MapPictureZone>, context: LookContext): LookSetting[] {
	const { area: zone, write, id } = of
	const when = (environment: MapEnvironment) => !!zone(environment)
	const name = 'Change a picture zone'
	const map = mapPicture(context)
	const look: PictureTarget = {
		id: (part, key) => id(`${part === 'day' ? 'picture' : 'pictureNight'}.${key}`),
		name: (part) => (part === 'day' ? name : 'Change a picture zone at night'),
		when,
		read: (environment) => zone(environment)?.look,
		under: (environment, part, key) =>
			part === 'night' && zone(environment)?.look?.[key] !== undefined ? undefined : pictureRead(environment, map, part, key),
		write: (environment, picture) => write(environment, { look: picture })
	}
	const fogOn = (environment: MapEnvironment) => !!zone(environment)?.fog
	const fog = (environment: MapEnvironment) => ({ ...ZONE_FOG, ...environment.fog, ...zone(environment)?.fog })
	const leans = (environment: MapEnvironment) => !!zone(environment)?.light
	return [
		{
			def: {
				id: id('blend'),
				label: 'Blends in over',
				hint: 'How far in from its edge its look is all there, in cells: 0 for at once',
				kind: 'number',
				min: 0,
				max: 64,
				step: 1,
				show: (value) => `${value} cells`,
				default: PICTURE_ZONE_BLEND
			},
			fold: PICTURE,
			when,
			read: (environment) => zone(environment)?.blend ?? PICTURE_ZONE_BLEND,
			write: (environment, value) => write(environment, { blend: value as number }),
			name
		},
		{
			def: { id: id('fog'), label: 'Its own mist', hint: 'Mist by distance of its own in it, over the map’s', kind: 'toggle', default: false },
			fold: PICTURE,
			when,
			read: fogOn,
			write: (environment, value) => write(environment, { fog: value ? fog(environment) : undefined }),
			name
		},
		{
			def: {
				id: id('fogStart'),
				label: 'Mist from',
				hint: 'How far from the camera its mist starts, in cells',
				kind: 'number',
				min: 0,
				max: 300,
				step: 1,
				default: ZONE_FOG.start
			},
			fold: PICTURE,
			when: fogOn,
			read: (environment) => fog(environment).start,
			write: (environment, value) => write(environment, { fog: { ...zone(environment)?.fog, start: value as number } }),
			name
		},
		{
			def: {
				id: id('fogEnd'),
				label: 'Nothing seen at',
				hint: 'How far from the camera nothing is seen through its mist, in cells',
				kind: 'number',
				min: 1,
				max: 600,
				step: 1,
				default: ZONE_FOG.end
			},
			fold: PICTURE,
			when: fogOn,
			read: (environment) => fog(environment).end,
			write: (environment, value) => write(environment, { fog: { ...zone(environment)?.fog, end: value as number } }),
			name
		},
		{
			def: {
				id: id('fogColor'),
				label: 'Mist colour',
				hint: "Its mist's colour: the map's mist's when not set",
				kind: 'color',
				default: toHex(MIST)
			},
			fold: PICTURE,
			when: fogOn,
			read: (environment) => toHex(fog(environment).color ?? fogColor(environment)),
			write: (environment, value) => write(environment, { fog: { ...zone(environment)?.fog, color: fromHex(value as string) } }),
			name
		},
		{
			def: {
				id: id('light'),
				label: 'Light leans',
				hint: 'The sun and the light from all around leaning to a colour in it',
				kind: 'toggle',
				default: false
			},
			fold: PICTURE,
			when,
			read: leans,
			write: (environment, value) => write(environment, { light: value ? { tint: [1, 0.9, 0.75], amount: 0.5 } : undefined }),
			name
		},
		{
			def: { id: id('lightTint'), label: 'Light colour', hint: 'The colour the light leans to', kind: 'color', default: '#ffffff' },
			fold: PICTURE,
			when: leans,
			read: (environment) => toHex(zone(environment)?.light?.tint ?? [1, 1, 1]),
			write: (environment, value) => write(environment, { light: { amount: 1, ...zone(environment)?.light, tint: fromHex(value as string) } }),
			name
		},
		{
			def: {
				id: id('lightAmount'),
				label: 'Light leans by',
				hint: 'How far the light leans to its colour',
				kind: 'number',
				min: 0,
				max: 1,
				step: 0.05,
				show: percent,
				default: 1
			},
			fold: PICTURE,
			when: leans,
			read: (environment) => zone(environment)?.light?.amount ?? 1,
			write: (environment, value) => write(environment, { light: { tint: [1, 1, 1], ...zone(environment)?.light, amount: value as number } }),
			name
		},
		...pictureSettings('day', context, look),
		pictureNight(look, id('pictureNight')),
		...pictureSettings('night', context, look)
	]
}

/**
 * The words a fold of the Look panel is found by: the labels and hints of its settings
 *
 * @beta
 */
export const lookSettingWords = (fold: string): string =>
	[
		...LOOK_SETTINGS,
		...WIND_SETTINGS,
		...GLOW_SETTINGS,
		...shadowSettings(),
		...seeThroughSettings(),
		...detailSettings(),
		...pictureSettings('day'),
		PICTURE_NIGHT,
		...CLOUD_LAYER_SETTINGS,
		...weatherSettings()
	]
		.filter((setting) => setting.fold === fold)
		.map((setting) => `${setting.def.label} ${setting.def.hint ?? ''}`.toLowerCase())
		.join(' ')

/**
 * What the Look panel’s store reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type LookStoreHost = Pick<EditorClient, 'edit'>

/**
 * The Look panel's settings as a store the rows read and write (`SettingsLike`): reads the map's look as it is
 * (reactive, as the map changes: `changes.of('map')`), writes each change as a step of the history
 *
 * @beta
 */
export class LookStore implements SettingsLike {
	constructor(
		private readonly client: LookStoreHost,
		/** The map's look as it is now: a signal */
		private readonly environment: () => MapEnvironment,
		/** What the settings are read against: the kinds' looks, the sounds there are */
		private readonly context: LookContext = {}
	) {}

	/** Every setting there is for the map's look as it is, whether it applies now or not */
	private all(): LookSetting[] {
		const environment = this.environment()
		const areas = environment.mist?.areas ?? []
		const places = environment.weather?.areas ?? []
		return [
			...LOOK_SETTINGS,
			...WIND_SETTINGS,
			...GLOW_SETTINGS,
			...shadowSettings(this.context),
			...seeThroughSettings(this.context),
			...detailSettings(this.context),
			...pictureSettings('day', this.context),
			PICTURE_NIGHT,
			...pictureSettings('night', this.context),
			...CLOUD_LAYER_SETTINGS,
			...(environment.cloudLayer?.patches ?? []).flatMap((patch) => areaSettings('cloudPatches', patch.id)),
			...weatherSettings(this.context),
			...areas.flatMap((area) => areaSettings('mistAreas', area.id)),
			...places.flatMap((place) => areaSettings('weatherAreas', place.id)),
			...(environment.pictureZones ?? []).flatMap((zone) => areaSettings('pictureZones', zone.id, this.context))
		]
	}

	/** Every control there is now: those that apply, the areas' too */
	readonly settings = (): LookSetting[] => {
		const environment = this.environment()
		return this.all().filter((setting) => setting.when?.(environment) ?? true)
	}

	/** The settings of a fold of the Look panel that apply now, but those of an area (`mistArea.0.density`) */
	readonly listIn = (fold: string): SettingDef[] =>
		this.settings()
			.filter((setting) => setting.fold === fold && !setting.def.id.includes('.'))
			.map((setting) => setting.def)

	/** The same as plain definitions, for what lists settings */
	readonly list = (): SettingDef[] => this.settings().map((setting) => setting.def)

	private find(id: string): LookSetting | undefined {
		return this.all().find((setting) => setting.def.id === id)
	}

	/** The value of the setting with that id; throws when the Look panel has no such setting */
	get<V extends SettingValue = SettingValue>(id: string): V {
		const setting = this.find(id)
		if (!setting) throw new Error(`The Look panel has no setting "${id}"`)
		return setting.read(this.environment()) as V
	}

	/** Sets the setting with that id to the value, fitted to its bounds, as one step of the history */
	set(id: string, value: SettingValue): void {
		const setting = this.find(id)
		if (!setting) return
		const fitted = fitSetting(setting.def, value)
		this.client.edit((editor) => editor.look.setEnvironment(setting.write(this.environment(), fitted), setting.name))
	}

	/** Puts a setting back to its default, or every setting that applies when no id is given */
	reset(id?: string): void {
		for (const setting of id ? [this.find(id)].filter(Boolean) : this.settings()) this.set(setting!.def.id, setting!.def.default)
	}

	/** Whether a section lists a look: whatever is not `hidden` (no game is running for a `shown` to ask) */
	shown(def: SettingDef): boolean {
		return !def.hidden
	}
}

import type { GameMap, MapEnvironment } from '@v12-engine/engine'
import type {
	MapCloudPatch,
	MapDecal,
	MapFx,
	MapEmitter,
	MapLightSource,
	MapMistArea,
	MapPictureZone,
	MapWaterfall,
	MapWeather,
	MapWeatherArea
} from '@v12-engine/client'

/*
 * What stands on the map but is kept in its look (`MapEnvironment`), as lists of things with ids (design review D7):
 * the lights, the effects, the decals, the sounds that keep playing, the picture's zones, and the places of the mist, the weather and the cloud layer.
 * Where each list is in the look, read and written, said once: the collections read them (`MapCollection.list`), the
 * history writes back what it puts back (D4), the look's area writes a change (`LookArea.add/set/remove`).
 */

/**
 * The lists of things the map's look keeps (`MapEnvironment`), by their collection
 *
 * @beta
 */
export interface PlacedItems {
	/** The lights of the map's look */
	lights: MapLightSource
	/** The effects of the map's look */
	fx: MapFx
	/** The decals of the map's look */
	decals: MapDecal
	/** The sound emitters of the map's look */
	sounds: MapEmitter
	/** The waterfalls of the map's look */
	waterfalls: MapWaterfall
	/** The mist areas of the map's look */
	mistAreas: MapMistArea
	/** The weather areas of the map's look */
	weatherAreas: MapWeatherArea
	/** The cloud patches of the map's look */
	cloudPatches: MapCloudPatch
	/** The picture's zones of the map's look */
	pictureZones: MapPictureZone
}

/**
 * The lists of things that are a part of the map's look themselves (`MapEnvironment.lights`, `effects`, `decals`,
 * `sounds`, `pictureZones`), not within a part of it (the mist's places)
 *
 * @beta
 */
export type LookList = 'lights' | 'fx' | 'decals' | 'sounds' | 'waterfalls' | 'pictureZones'

/**
 * A list of things the map's look keeps, by its collection (`PlacedItems`)
 *
 * @beta
 */
export type PlacedKind = keyof PlacedItems

/**
 * Where a list of the look is kept: the part of the look it is in (`MapEnvironment`), how it is read, and how a new
 * one is written (the look made anew, and nothing kept with nothing in it)
 *
 * @internal
 */
export interface PlacedList<T> {
	/** The part of the look the list is in: written whole, as the part, where a change makes or takes away more than the list */
	part: keyof MapEnvironment
	/** Reads the list of items out of the map's environment */
	read(map: Pick<GameMap, 'environment'>): readonly T[]
	/** Writes the list of items into the map's environment, keeping nothing where the list is empty */
	write(map: Pick<GameMap, 'environment'>, items: readonly T[]): void
}

/**
 * A part of the map's look written: the look made anew (whoever drew the one before compares), and none kept with
 * nothing in it
 *
 * @internal
 */
export function writeLookField(map: Pick<GameMap, 'environment'>, part: keyof MapEnvironment, value: unknown): void {
	const environment: Record<string, unknown> = { ...map.environment }
	if (value === undefined) delete environment[part]
	else environment[part] = value
	if (Object.keys(environment).length) map.environment = environment as MapEnvironment
	else delete map.environment
}

/** A list that is a part of the look itself: the lights, the effects, the decals, the sounds */
const ownPart = <K extends LookList>(part: K): PlacedList<PlacedItems[K]> => ({
	part,
	read: (map) => (map.environment?.[part] ?? []) as unknown as readonly PlacedItems[K][],
	write: (map, items) => writeLookField(map, part, items.length ? items : undefined)
})

/** The weather where none was said yet: rain, half of it */
const NO_WEATHER: MapWeather = { kind: 'rain', amount: 0.5 }

const LISTS: { [K in PlacedKind]: PlacedList<PlacedItems[K]> } = {
	lights: ownPart('lights'),
	fx: ownPart('fx'),
	decals: ownPart('decals'),
	sounds: ownPart('sounds'),
	waterfalls: ownPart('waterfalls'),
	pictureZones: ownPart('pictureZones'),
	// the mist's places: no mist left is none
	mistAreas: {
		part: 'mist',
		read: (map) => map.environment?.mist?.areas ?? [],
		write: (map, items) => {
			const { areas: _, ...mist } = map.environment?.mist ?? {}
			const next = items.length ? { ...mist, areas: [...items] } : mist
			writeLookField(map, 'mist', Object.keys(next).length ? next : undefined)
		}
	},
	// the weather's places: the weather stays with none, falling all over the map, and one is rain where there was none
	weatherAreas: {
		part: 'weather',
		read: (map) => map.environment?.weather?.areas ?? [],
		write: (map, items) => {
			const weather = map.environment?.weather
			if (!weather && !items.length) return
			const { areas: _, ...rest } = weather ?? NO_WEATHER
			writeLookField(map, 'weather', items.length ? { ...rest, areas: [...items] } : rest)
		}
	},
	// the cloud layer's patches: a layer with none is all over the map, and one is made where there was none
	cloudPatches: {
		part: 'cloudLayer',
		read: (map) => map.environment?.cloudLayer?.patches ?? [],
		write: (map, items) => {
			const layer = map.environment?.cloudLayer
			if (!layer && !items.length) return
			const { patches: _, ...rest } = layer ?? {}
			writeLookField(map, 'cloudLayer', items.length ? { ...rest, patches: [...items] } : rest)
		}
	}
}

/**
 * Where a list of the look is kept, by its collection: its part of the look, read and written
 *
 * @internal
 */
export const placedList = <K extends PlacedKind>(kind: K): PlacedList<PlacedItems[K]> => LISTS[kind] as PlacedList<PlacedItems[K]>

/**
 * The lists the map's look keeps, in their order
 *
 * @internal
 */
export const PLACED_KINDS = Object.keys(LISTS) as readonly PlacedKind[]

/**
 * Whether a collection is one of the lists the map's look keeps
 *
 * @internal
 */
export const isPlacedKind = (kind: string): kind is PlacedKind => Object.hasOwn(LISTS, kind)

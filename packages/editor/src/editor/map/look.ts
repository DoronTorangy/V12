import { type AreaShape, clamp, inShape, type MapDay, type MapEnvironment, type MapTile, MAX_TILES, shapeBounds, type Vec2 } from '@v12-engine/engine'
import { CLIFF_LOOKS_LAYER, LOOK_FIELDS, withEnvironment } from '@v12-engine/client/common'
import { mapLayer } from '#editor/editor/history'
import type { MapDocument } from './document'
import type { CollectionWriter, Namer } from './types'
import { type LookList, type PlacedItems, type PlacedKind, placedList } from './placedLists'
import type { LookField } from '#editor/editor/history'
import { fitShape } from './helpers'
import type { GroundArea } from './ground'
import type {
	MapCliff,
	MapCliffLook,
	MapCloudLayer,
	MapCloudPatch,
	MapDecal,
	MapFx,
	MapGroundMist,
	MapLightSource,
	MapMist,
	MapMistArea,
	MapWeatherArea,
	MapWind
} from '@v12-engine/client'

/** The colours the looks of the walls of cliffs are shown in, as they are painted (`cliffLookColor`) */
const CLIFF_LOOK_COLORS: readonly (readonly [number, number, number])[] = [
	[0.95, 0.55, 0.15],
	[0.2, 0.65, 0.95],
	[0.85, 0.25, 0.6],
	[0.35, 0.85, 0.35],
	[0.95, 0.85, 0.2],
	[0.6, 0.4, 0.95],
	[0.2, 0.9, 0.8],
	[0.95, 0.35, 0.3]
]

/**
 * The colour a look of the walls of cliffs (`MapCliffLook`, by its id) is shown in where it is painted, while its brush
 * is picked, and by its name in the Look panel
 *
 * @beta
 */
export function cliffLookColor(id: number): readonly [number, number, number] {
	return CLIFF_LOOK_COLORS[(Math.max(id, 1) - 1) % CLIFF_LOOK_COLORS.length]
}

/**
 * How the map looks and sounds: its environment, grounds of its own, sounds, lights, effects, decals, wind, clouds, weather, mist and day
 *
 * @beta
 */
export class LookArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument,
		private readonly ground: GroundArea
	) {}

	/**
	 * Changes what the map looks like beyond its ground (`MapEnvironment`): its water, and later its light and sky.
	 * Each part is replaced as given; `undefined` puts a part back to the client's
	 */
	setEnvironment(change: Partial<MapEnvironment>, name = 'Change the look of the map'): void {
		this.doc.run(name, () => {
			for (const part of Object.keys(change) as (keyof MapEnvironment)[]) {
				if (part === 'lights' || part === 'fx' || part === 'decals' || part === 'sounds' || part === 'waterfalls' || part === 'pictureZones')
					this.touchPlaced(part, change[part])
				else this.doc.history.look(part)
			}
			const environment = { ...this.doc.map.environment, ...structuredClone(change) }
			for (const key of Object.keys(environment) as (keyof MapEnvironment)[]) if (environment[key] === undefined) delete environment[key]
			if (Object.keys(environment).length) this.doc.map.environment = environment
			else delete this.doc.map.environment
			this.doc.changed()
		})
	}

	/**
	 * The lights or the effects about to be the ones given, for the history: each that is not the very one the map has
	 * by its id (one changed, one added), and each the map has that is not among them (one taken away). Kept thing by
	 * thing, so that a light moved is that light alone in the step
	 */
	private touchPlaced(part: LookList, next: readonly { id: number }[] | undefined): void {
		const now: readonly { id: number }[] = this.doc.map.environment?.[part] ?? []
		const was = new Map(now.map((item) => [item.id, item]))
		const kept = new Set<number>()
		for (const item of next ?? []) {
			kept.add(item.id)
			if (was.get(item.id) !== item) this.doc.history.touch(part, item.id, was.get(item.id))
		}
		for (const item of now) if (!kept.has(item.id)) this.doc.history.touch(part, item.id, item)
	}

	// ---- grounds of the map's own

	/** The map's own tiles (`MapTile`), to paint with past the game's */
	get ownTiles(): readonly MapTile[] {
		return this.doc.map.environment?.tiles ?? []
	}

	/**
	 * A ground of the map's own to paint with (`MapTile`): its id made from its name, none of the game's or the map's.
	 * One step of the history. Null where the map holds as many tiles as it can
	 */
	addTile(tile: Omit<MapTile, 'id'>): MapTile | null {
		const { map } = this.doc
		const taken = new Set([...this.doc.registry.tileIds, ...map.tileset, ...this.ownTiles.map((each) => each.id)])
		const base = `map-${
			tile.name
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '') || 'ground'
		}`
		let id = base
		for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
		if (map.tileset.length >= MAX_TILES) return null
		const made: MapTile = { id, ...structuredClone(tile) }
		this.doc.run(`New ground: ${tile.name}`, () => {
			this.doc.history.look('tiles')
			// the paint's index for it: kept, as an index of the paint is, should the tile go and come back
			map.tileset.push(id)
			map.environment = { ...map.environment, tiles: [...this.ownTiles, made] }
			this.doc.changed()
		})
		return made
	}

	/** Changes a ground of the map's own: its name, picture, colour, size or turn (undefined: as when nothing is said). One step of the history */
	setTile(id: string, change: Partial<Omit<MapTile, 'id'>>): void {
		if (!this.ownTiles.some((tile) => tile.id === id)) return
		this.doc.run('Change a ground', () => {
			this.doc.history.look('tiles')
			this.doc.map.environment = {
				...this.doc.map.environment,
				tiles: this.ownTiles.map((tile) => {
					if (tile.id !== id) return tile
					// what is given as undefined goes back to as it is when nothing is said
					const changed: MapTile = { ...tile, ...structuredClone(change), id }
					for (const key of Object.keys(change) as (keyof MapTile)[]) if (change[key as keyof typeof change] === undefined) delete changed[key]
					return changed
				})
			}
			this.doc.changed()
		})
	}

	/** Takes a ground of the map's own away, and its paint with it: the ground is as unpainted there. One step of the history */
	removeTile(id: string): void {
		const tile = this.ownTiles.find((each) => each.id === id)
		if (!tile) return
		this.doc.run(`Remove the ground ${tile.name}`, () => {
			this.doc.history.look('tiles')
			const index = this.doc.map.tileset.indexOf(id) + 1
			if (index > 0) this.ground.replaceTile(index, 0)
			const tiles = this.ownTiles.filter((each) => each.id !== id)
			const environment: MapEnvironment = { ...this.doc.map.environment, tiles }
			if (!tiles.length) delete environment.tiles
			if (Object.keys(environment).length) this.doc.map.environment = environment
			else delete this.doc.map.environment
			this.doc.changed()
		})
	}

	// ---- what stands on the map in its look: lights, effects, decals, sounds, the places of the mist, the weather and the clouds

	/** The things of a list of the look (`PlacedKind`), as the map keeps them */
	items<K extends PlacedKind>(kind: K): readonly PlacedItems[K][] {
		return placedList(kind).read(this.doc.map)
	}

	/** One of a list of the look, by its id */
	item<K extends PlacedKind>(kind: K, id: number): PlacedItems[K] | undefined {
		return this.items(kind).find((item) => item.id === id)
	}

	/**
	 * Puts one more of a list of the look down (`PlacedKind`): fitted on the map as its kind is (a place on it, a shape
	 * fitted, a reach and a loudness in range), with an id past the highest. One step of the history; given back with its id
	 */
	add<K extends PlacedKind>(kind: K, item: Omit<PlacedItems[K], 'id'>, name?: string): PlacedItems[K] {
		const list = this.items(kind)
		const id = Math.max(0, ...list.map((each) => each.id)) + 1
		const made = this.fitted(kind, { ...structuredClone(item), id } as PlacedItems[K])
		this.write(kind, [id], [...list, made], name ?? PLACED_WORDS[kind].add(made as never))
		return made
	}

	/** Changes one of a list of the look, by its id: what is given as undefined goes back to as it is when nothing is said */
	set<K extends PlacedKind>(kind: K, id: number, change: Partial<Omit<PlacedItems[K], 'id'>>, name?: string): void {
		const list = this.items(kind)
		const at = list.findIndex((item) => item.id === id)
		if (at < 0) return
		const next = [...list]
		next[at] = this.fitted(kind, { ...list[at], ...structuredClone(change), id } as PlacedItems[K])
		this.write(kind, [id], next, name ?? PLACED_WORDS[kind].set)
	}

	/** Takes some of a list of the look away, by their ids, as one step */
	remove(kind: PlacedKind, ids: Iterable<number>, name?: string): void {
		const gone = new Set(ids)
		const list = this.items(kind)
		const taken = list.filter((item) => gone.has(item.id))
		if (!taken.length) return
		this.write(
			kind,
			taken.map((item) => item.id),
			list.filter((item) => !gone.has(item.id)),
			name ?? PLACED_WORDS[kind].remove(taken.length)
		)
	}

	/** One of a list of the look as the map keeps it: on the map, in range, and nothing said as nothing kept */
	private fitted<K extends PlacedKind>(kind: K, item: PlacedItems[K]): PlacedItems[K] {
		const { width, depth } = this.doc.map
		const fit: Record<string, unknown> = { ...item }
		for (const key of Object.keys(fit)) if (fit[key] === undefined) delete fit[key]
		if ('shape' in item) {
			if (!('region' in item.shape)) fit.shape = fitShape(this.doc.map, item.shape)
			return fit as unknown as PlacedItems[K]
		}
		const at = item as unknown as Vec2
		fit.x = clamp(at.x, 0, width)
		fit.z = clamp(at.z, 0, depth)
		if (kind === 'lights') {
			if (fit.range !== undefined) fit.range = Math.max(fit.range as number, 0.1)
			if (fit.intensity !== undefined) fit.intensity = Math.max(fit.intensity as number, 0)
		} else if (kind === 'fx') {
			if (fit.scale !== undefined) fit.scale = Math.max(fit.scale as number, 0.05)
		} else if (kind === 'decals') {
			if (fit.size !== undefined) fit.size = Math.max(fit.size as number, 0.05)
			if (fit.fade !== undefined) fit.fade = clamp(fit.fade as number, 0, 1)
			if (!fit.fade) delete fit.fade
			if (!fit.facing) delete fit.facing
		} else if (kind === 'sounds') {
			fit.reach = Math.max(fit.reach as number, 0.5)
			fit.volume = clamp(fit.volume as number, 0, 1)
		} else if (kind === 'waterfalls') {
			fit.facing = Number.isFinite(fit.facing) ? fit.facing : 0
			if (fit.width !== undefined) fit.width = Math.max(fit.width as number, 0.25)
			if (fit.drop !== undefined) fit.drop = Math.max(fit.drop as number, 0)
		}
		return fit as unknown as PlacedItems[K]
	}

	/**
	 * A list of the look written as one step: the things it changes, added or takes away kept one by one for the history
	 * (D4), and the part of the look it is in kept whole where there was none of it yet (a first place of the weather
	 * makes the weather)
	 */
	private write<K extends PlacedKind>(kind: K, ids: readonly number[], next: readonly PlacedItems[K][], name: string): void {
		const list = placedList(kind)
		this.doc.run(name, () => {
			if (list.part !== kind && this.doc.map.environment?.[list.part] === undefined) this.doc.history.look(list.part as LookField)
			for (const id of ids) this.doc.history.touch(kind, id, this.item(kind, id))
			list.write(this.doc.map, next)
			this.doc.changed()
		})
	}

	/** The map's lights (`MapEnvironment.lights`) */
	get lights(): readonly MapLightSource[] {
		return this.items('lights')
	}

	/** Puts a light down at a place of the map (`MapLightSource`), over the ground: a lamp, a rune. Gives it back with its id */
	addLight(at: Vec2, options: Partial<Omit<MapLightSource, 'id' | 'x' | 'z'>> = {}): MapLightSource {
		return this.add('lights', { ...options, x: at.x, z: at.z })
	}

	/** Changes a light of the map, by its id: where it is, its colour, reach, when it is on... */
	setLight(id: number, change: Partial<Omit<MapLightSource, 'id'>>, name?: string): void {
		this.set('lights', id, change, name)
	}

	/** Takes lights of the map away, by their ids, as one step */
	removeLights(ids: Iterable<number>): void {
		this.remove('lights', ids)
	}

	/** The map's effects (`MapEnvironment.fx`) */
	get fx(): readonly MapFx[] {
		return this.items('fx')
	}

	/** Puts an effect down at a place of the map (`MapFx`): a campfire, a chimney's smoke. Gives it back with its id */
	addFx(at: Vec2, options: Partial<Omit<MapFx, 'id' | 'x' | 'z'>> & { fx: string }): MapFx {
		return this.add('fx', { ...options, x: at.x, z: at.z })
	}

	/** Changes an effect of the map, by its id: where it is, what it plays, its knobs, when it plays... */
	setFx(id: number, change: Partial<Omit<MapFx, 'id'>>, name?: string): void {
		this.set('fx', id, change, name)
	}

	/** Takes effects of the map away, by their ids, as one step */
	removeFx(ids: Iterable<number>): void {
		this.remove('fx', ids)
	}

	/** The map's decals (`MapEnvironment.decals`): marks laid on the ground */
	get decals(): readonly MapDecal[] {
		return this.items('decals')
	}

	/** Lays a decal on the ground at a place of the map (`MapDecal`): a scorch, a rune. Gives it back with its id */
	addDecal(at: Vec2, options: Partial<Omit<MapDecal, 'id' | 'x' | 'z'>> & { look: string }): MapDecal {
		return this.add('decals', { ...options, x: at.x, z: at.z })
	}

	/** Changes a decal of the map, by its id: where it is, what it is, its turn, size, tint, fade... */
	setDecal(id: number, change: Partial<Omit<MapDecal, 'id'>>, name?: string): void {
		this.set('decals', id, change, name)
	}

	/** Takes decals of the map away, by their ids, as one step */
	removeDecals(ids: Iterable<number>): void {
		this.remove('decals', ids)
	}

	// ---- the wind

	/** Changes the wind (`MapWind`), field by field; `undefined` stills it */
	setWind(change: Partial<MapWind> | undefined, name = 'Change the wind'): void {
		const wind = change && { around: 90, strength: 0.4, ...this.doc.map.environment?.wind, ...change }
		this.setEnvironment({ wind }, change ? name : 'No wind')
	}

	// ---- the cliffs

	/**
	 * Changes the faces of the map's cliffs (`MapCliff`), field by field (`undefined` takes a field away): all of them
	 * over the game's rock, or with `tile` the walls of the cliffs whose top is painted with it (`MapCliff.tiles`).
	 * `undefined` for the change puts them back to the game's: all but those of their own tiles, or that tile's
	 */
	setCliff(change: Partial<Omit<MapCliff, 'tiles'>> | undefined, tile?: string, name = 'Change the cliffs'): void {
		const { tiles = {}, ...all } = this.doc.map.environment?.cliff ?? {}
		const pruned = <T extends object>(value: T): T | undefined => {
			const kept = Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T
			return Object.keys(kept).length ? kept : undefined
		}
		const ownTiles = { ...tiles }
		let general: Omit<MapCliff, 'tiles'> | undefined = all
		if (tile === undefined) general = change && pruned({ ...all, ...change })
		else {
			const wall = change && pruned({ ...tiles[tile], ...change })
			if (wall) ownTiles[tile] = wall
			else delete ownTiles[tile]
		}
		const cliff = pruned({ ...general, tiles: Object.keys(ownTiles).length ? ownTiles : undefined })
		this.setEnvironment({ cliff }, name)
	}

	// ---- looks of the walls of cliffs, painted where they are

	/** The map's looks of the walls of cliffs painted on them (`MapCliff.looks`) */
	get cliffLooks(): readonly MapCliffLook[] {
		return this.doc.map.environment?.cliff?.looks ?? []
	}

	/**
	 * A new look of the walls of cliffs (`MapCliffLook`), strata where `look` says no shape, named by how many there are:
	 * its id, to paint it with (`paintCliffLook`, or the editor's brush: `EditorClient.paintCliffLook`). An id no look
	 * had and no cell holds; 0 when the map has 255 already
	 */
	addCliffLook(look: Partial<Omit<MapCliffLook, 'id'>> = {}, name = 'Add a look of the cliffs'): number {
		const taken = new Set(this.cliffLooks.map((each) => each.id))
		for (const value of this.doc.map.cells?.[CLIFF_LOOKS_LAYER] ?? []) taken.add(value)
		let id = 1
		while (taken.has(id) && id <= 255) id++
		if (id > 255) return 0
		const made: MapCliffLook = { ...look, id, name: look.name ?? `Look ${this.cliffLooks.length + 1}`, shape: look.shape ?? { style: 'strata' } }
		this.setCliff({ looks: [...this.cliffLooks, made] }, undefined, name)
		return id
	}

	/** Changes a look of the walls of cliffs (`MapCliffLook`), field by field: its name, its shape. One step */
	setCliffLook(id: number, change: Partial<Omit<MapCliffLook, 'id'>>, name = 'Change a look of the cliffs'): void {
		if (!this.cliffLooks.some((each) => each.id === id)) return
		this.setCliff({ looks: this.cliffLooks.map((each) => (each.id === id ? { ...each, ...change, id } : each)) }, undefined, name)
	}

	/** Takes a look of the walls of cliffs away, and its paint off the cells it was on: one step */
	removeCliffLook(id: number, name = 'Take a look of the cliffs away'): void {
		this.doc.run(name, () => {
			const layer = this.doc.map.cells?.[CLIFF_LOOKS_LAYER]
			if (layer?.includes(id)) {
				this.doc.history.layer(`cells:${CLIFF_LOOKS_LAYER}`)
				for (let c = 0; c < layer.length; c++) if (layer[c] === id) layer[c] = 0
				this.doc.groundChanged()
			}
			const looks = this.cliffLooks.filter((each) => each.id !== id)
			this.setCliff({ looks: looks.length ? looks : undefined }, undefined, name)
		})
	}

	/**
	 * Paints a look of the walls of cliffs on the cells whose middles are in `area` (`MapCliff.looks`, by its id), or
	 * takes the looks off them with 0, as the brush does: one step. How many cells it painted
	 */
	paintCliffLook(id: number, area: AreaShape, name = 'Paint a look of the cliffs'): number {
		const { map } = this.doc
		const bounds = shapeBounds(area)
		const x0 = clamp(Math.floor(bounds.x0), 0, map.width)
		const z0 = clamp(Math.floor(bounds.z0), 0, map.depth)
		const x1 = clamp(Math.ceil(bounds.x1), 0, map.width)
		const z1 = clamp(Math.ceil(bounds.z1), 0, map.depth)
		let count = 0
		this.doc.run(name, () => {
			this.doc.history.layer(`cells:${CLIFF_LOOKS_LAYER}`)
			const layer = mapLayer(map, `cells:${CLIFF_LOOKS_LAYER}`)
			const value = clamp(Math.round(id), 0, 255)
			for (let z = z0; z < z1; z++)
				for (let x = x0; x < x1; x++) {
					const c = z * map.width + x
					if (layer[c] === value || !inShape(area, { x: x + 0.5, z: z + 0.5 })) continue
					layer[c] = value
					count++
				}
			if (count) this.doc.groundChanged({ x: x0, z: z0, width: x1 - x0, depth: z1 - z0 })
		})
		return count
	}

	// ---- named environments

	/** Puts a named look on the map (`GameView.world.environments`): every part of its look at once, one step; the map's sounds, grounds and cliffs kept */
	applyEnvironment(preset: MapEnvironment, name = 'Put a look on the map'): void {
		const next = withEnvironment(this.doc.map.environment, preset)
		const change: Partial<MapEnvironment> = {}
		for (const part of LOOK_FIELDS) Object.assign(change, { [part]: next[part] })
		this.setEnvironment(change, name)
	}

	// ---- the cloud layer

	/** Changes the cloud layer (`MapCloudLayer`), field by field; `undefined` takes it away */
	setCloudLayer(change: Partial<MapCloudLayer> | undefined, name = 'Change the cloud layer'): void {
		if (!change) {
			this.setEnvironment({ cloudLayer: undefined }, 'No cloud layer')
			return
		}
		const layer: MapCloudLayer = { ...this.doc.map.environment?.cloudLayer, ...change }
		for (const key of Object.keys(layer) as (keyof MapCloudLayer)[]) if (layer[key] === undefined) delete layer[key]
		this.setEnvironment({ cloudLayer: layer }, name)
	}

	/** The patches of the cloud layer: none is all over the map */
	get cloudPatches(): readonly MapCloudPatch[] {
		return this.doc.map.environment?.cloudLayer?.patches ?? []
	}

	// ---- weather in places

	/** The places the weather falls in (`MapWeather.areas`): none is all over the map */
	get weatherAreas(): readonly MapWeatherArea[] {
		return this.items('weatherAreas')
	}

	// ---- mist with a place

	/** Mist that lies on the ground and in places (`MapMist`), as the map has it */
	get mist(): MapMist | undefined {
		return this.doc.map.environment?.mist
	}

	/** The areas of mist, in their order (`MapMist.areas`) */
	get mistAreas(): readonly MapMistArea[] {
		return this.doc.map.environment?.mist?.areas ?? []
	}

	/** Changes the mist, part by part: the ground mist or the areas as given, `undefined` taking one away. No mist left is none */
	setMist(change: Partial<MapMist>, name = 'Change the mist'): void {
		const mist: MapMist = { ...this.mist, ...change }
		if (!mist.ground) delete mist.ground
		if (!mist.areas?.length) delete mist.areas
		this.setEnvironment({ mist: Object.keys(mist).length ? mist : undefined }, name)
	}

	/** Changes the mist that lies on the ground, field by field; `undefined` takes it away */
	setGroundMist(change: Partial<MapGroundMist> | undefined, name = 'Change the ground mist'): void {
		if (!change) {
			this.setMist({ ground: undefined }, 'No ground mist')
			return
		}
		const ground: MapGroundMist = { base: 0, top: 3, density: 0.5, ...this.mist?.ground, ...change }
		this.setMist({ ground }, name)
	}

	/** Changes the hour the map starts at and whether it moves (`MapDay`); an empty day is the game's */
	setDay(day: MapDay, name = 'Change the time of day'): void {
		this.doc.run(name, () => {
			this.doc.history.field('day')
			const kept = Object.fromEntries(Object.entries(day).filter(([, value]) => value !== undefined && value !== false))
			if (Object.keys(kept).length) this.doc.map.day = kept
			else delete this.doc.map.day
			this.doc.changed()
		})
	}

	/** How what stands on the map in its look is written (`CollectionWriter`): the lights, effects, decals, sounds and the places of mist, weather and clouds */
	writer(kind: PlacedKind, named: Namer): CollectionWriter {
		return {
			add: (item, place) => {
				const { id: _, ...copied } = named(item as PlacedItems[PlacedKind])
				// a place of its own moves to where the copy goes; one over a region stays over it
				const moved =
					'shape' in copied ? ('region' in copied.shape ? copied : { ...copied, shape: place(copied.shape) }) : place(copied as typeof copied & Vec2)
				return this.add(kind, moved as never).id
			},
			set: (id, change) => this.set(kind, id, change),
			remove: (ids) => this.remove(kind, ids)
		}
	}
}

/** What the history calls a step of each list of the look, by default */
const PLACED_WORDS: { [K in PlacedKind]: { add(item: PlacedItems[K]): string; set: string; remove(count: number): string } } = {
	lights: {
		add: (light) => (light.name ? `Put down the light ${light.name}` : 'Put down a light'),
		set: 'Change a light',
		remove: (count) => (count === 1 ? 'Take a light away' : `Take ${count} lights away`)
	},
	fx: {
		add: (effect) => (effect.name ? `Put down the effect ${effect.name}` : `Put down ${effect.fx}`),
		set: 'Change an effect',
		remove: (count) => (count === 1 ? 'Take an effect away' : `Take ${count} effects away`)
	},
	decals: {
		add: (decal) => (decal.name ? `Lay the decal ${decal.name}` : `Lay ${decal.look}`),
		set: 'Change a decal',
		remove: (count) => (count === 1 ? 'Take a decal away' : `Take ${count} decals away`)
	},
	sounds: {
		add: (sound) => `Put down ${sound.sound}`,
		set: 'Change a sound',
		remove: (count) => (count === 1 ? 'Take a sound away' : `Take ${count} sounds away`)
	},
	waterfalls: {
		add: (fall) => (fall.name ? `Put down the waterfall ${fall.name}` : 'Put down a waterfall'),
		set: 'Change a waterfall',
		remove: (count) => (count === 1 ? 'Take a waterfall away' : `Take ${count} waterfalls away`)
	},
	mistAreas: {
		add: () => 'Lay mist in a place',
		set: 'Change mist in a place',
		remove: (count) => (count === 1 ? 'Take mist away' : `Take ${count} places of mist away`)
	},
	weatherAreas: {
		add: () => 'Have it fall in a place',
		set: 'Change where it falls',
		remove: (count) => (count === 1 ? 'Take a place of the weather away' : `Take ${count} places of the weather away`)
	},
	cloudPatches: {
		add: () => 'Lay a patch of clouds',
		set: 'Change a patch of clouds',
		remove: (count) => (count === 1 ? 'Take a patch of clouds away' : `Take ${count} patches of clouds away`)
	},
	pictureZones: {
		add: (zone) => (zone.name ? `Mark out the picture zone ${zone.name}` : 'Mark out a picture zone'),
		set: 'Change a picture zone',
		remove: (count) => (count === 1 ? 'Take a picture zone away' : `Take ${count} picture zones away`)
	}
}

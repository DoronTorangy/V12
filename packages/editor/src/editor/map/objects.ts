import {
	clamp,
	footprintCell,
	footprintOf,
	type MapCamp,
	type MapObject,
	type PlayerId,
	type Registry,
	type UnitTypeDef,
	type Vec2,
	WATER_DEEP,
	WATER_NONE,
	hasPack,
	HEROES,
	MAP_CREEPS,
	MAP_NEUTRAL
} from '@v12-engine/engine'
import type { MapDocument } from './document'
import { assignFields } from './helpers'
import type { CollectionWriter, Namer } from './types'
import type { ObjectPose, ObjectProperties, ObjectProperty } from './types'
import { fine, FULL_TURN, some } from './helpers'

/** What each property is called in the history */
const PROPERTY_NAMES: Record<ObjectProperty, string> = {
	health: 'health',
	mana: 'mana',
	level: 'level',
	abilities: 'abilities',
	items: 'items',
	amount: 'amount',
	underConstruction: 'construction',
	lifetime: 'lifetime',
	orders: 'first orders'
}

/**
 * Which properties mean something for a type: a tree has no mana, a footman no level; a hero's level and abilities
 * only in a game with the heroes pack (`heroesPack`), where a hero's type makes a hero
 */
const APPLIES: Record<ObjectProperty, (def: UnitTypeDef, heroes: boolean) => boolean> = {
	health: (def) => def.kind !== 'resource',
	mana: (def) => (def.stats.mana ?? 0) > 0,
	level: (def, heroes) => heroes && !!def.hero,
	abilities: (def, heroes) => heroes && !!def.hero?.learns.length,
	items: (def) => !!def.inventory,
	amount: (def) => !!def.resource,
	underConstruction: (def) => def.kind === 'building',
	lifetime: (def) => def.kind === 'unit',
	// what moves has orders of its own as the game begins (campaign plan MS2)
	orders: (def) => def.kind === 'unit' && (def.stats.moveSpeed ?? 0) > 0
}

/**
 * A property as the map keeps it, or nothing when it is what the type starts with anyway: full health, level 1, no
 * items. What is the default is not written down, so that it follows the game when the game changes
 */
function kept<K extends ObjectProperty>(registry: Registry, def: UnitTypeDef, key: K, value: ObjectProperties[K]): ObjectProperties[K] {
	const nothing = undefined as ObjectProperties[K]
	if (value === undefined) return nothing
	switch (key) {
		case 'health':
		case 'mana': {
			const part = fine(clamp(value as number, key === 'health' ? 0.01 : 0, 1))
			// mana does not start full, so full is something to say
			return (key === 'health' && part === 1 ? undefined : part) as ObjectProperties[K]
		}
		case 'level': {
			const level = clamp(Math.floor(value as number), 1, def.hero?.maxLevel ?? registry.settings.heroes.maxHeroLevel)
			return (level > 1 ? level : undefined) as ObjectProperties[K]
		}
		case 'abilities': {
			const learns = new Set(def.hero?.learns)
			const levels = Object.entries(value as Record<string, number>).filter(([id, level]) => learns.has(id) && level >= 1)
			return (levels.length ? Object.fromEntries(levels.map(([id, level]) => [id, Math.floor(level)])) : undefined) as ObjectProperties[K]
		}
		case 'items': {
			const items = (value as string[]).slice(0, def.inventory ?? 0)
			return (items.length ? items : undefined) as ObjectProperties[K]
		}
		case 'amount': {
			const amount = Math.max(Math.floor(value as number), 0)
			return (amount === def.resource?.amount ? undefined : amount) as ObjectProperties[K]
		}
		case 'underConstruction':
			return (value ? true : undefined) as ObjectProperties[K]
		case 'lifetime':
			return ((value as number) > 0 ? fine(value as number) : undefined) as ObjectProperties[K]
		case 'orders': {
			// an order with nowhere to go but its own post is kept as it is: a hold; a guard where it stands
			const orders = (value as NonNullable<MapObject['orders']>).map((order) => ({
				kind: order.kind,
				...(order.path && { path: order.path }),
				...(!order.path && order.point && { point: { x: fine(order.point.x), z: fine(order.point.z) } })
			}))
			return (orders.length ? orders : undefined) as ObjectProperties[K]
		}
	}
	return nothing
}

/**
 * What stands on the map: objects and camps, where they may go, whose they are, and what they start as
 *
 * @beta
 */
export class ObjectsArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument) {}

	// ---- objects

	/** Where something of a type ends up when put down at a point: structures sit on whole cells */
	snap(type: string, point: Vec2): Vec2 {
		const def = this.doc.registry.unit(type)
		if (def.kind === 'unit') return { x: clamp(point.x, 0.5, this.doc.map.width - 0.5), z: clamp(point.z, 0.5, this.doc.map.depth - 0.5) }
		const fp = footprintOf(def)
		const cell = footprintCell(point.x, point.z, fp.w, fp.d)
		return { x: cell.x + fp.w / 2, z: cell.z + fp.d / 2 }
	}

	/**
	 * The spots something of a type can stand at along each axis: the first, the last, and how far apart they are.
	 * Structures sit on whole cells, so theirs are a cell apart and start half their size in; units stand anywhere.
	 * A number input that steps through these never lands between two spots, where `snap` would put it back
	 */
	spots(type: string): { step: number; x: [number, number]; z: [number, number] } {
		const { width, depth } = this.doc.map
		const def = this.doc.registry.units.has(type) ? this.doc.registry.unit(type) : undefined
		if (!def || def.kind === 'unit') return { step: 0.5, x: [0.5, width - 0.5], z: [0.5, depth - 0.5] }
		const fp = footprintOf(def)
		return { step: 1, x: [fp.w / 2, width - fp.w / 2], z: [fp.d / 2, depth - fp.d / 2] }
	}

	/** Structure occupying each cell, 0 where there is none, and the document's `blockingVersion` it was made at */
	private occupancy: Int32Array | null = null
	private occupancyAt = -1

	private occupied(): Int32Array {
		if (this.occupancy && this.occupancyAt === this.doc.blockingVersion) return this.occupancy
		const { map } = this.doc
		const cells = new Int32Array(map.width * map.depth)
		for (const object of map.objects) this.stamp(cells, object)
		this.occupancyAt = this.doc.blockingVersion
		return (this.occupancy = cells)
	}

	/** Marks the cells an object blocks as its own, where it blocks any (a building, a tree, a mine) */
	private stamp(cells: Int32Array, object: MapObject): void {
		const { map } = this.doc
		const def = this.doc.registry.units.has(object.type) ? this.doc.registry.unit(object.type) : undefined
		if (!def || def.kind === 'unit') return
		const fp = footprintOf(def)
		const cell = footprintCell(object.x, object.z, fp.w, fp.d)
		for (let z = cell.z; z < cell.z + fp.d; z++) {
			for (let x = cell.x; x < cell.x + fp.w; x++) {
				if (x >= 0 && z >= 0 && x < map.width && z < map.depth) cells[z * map.width + x] = object.id
			}
		}
	}

	/** Why something of a type cannot go at a point, or null when it can. `ignore` are objects that are being moved */
	whyNot(type: string, point: Vec2, ignore?: ReadonlySet<number>): string | null {
		const { map, terrain } = this.doc
		if (!this.doc.registry.units.has(type)) return 'Unknown type'
		const def = this.doc.registry.unit(type)
		const at = this.snap(type, point)
		if (def.kind === 'unit') {
			if (def.flying) return null
			return terrain.waterAt(at.x, at.z) === WATER_DEEP ? 'Deep water' : null
		}
		const fp = footprintOf(def)
		const cell = footprintCell(at.x, at.z, fp.w, fp.d)
		if (cell.x < 0 || cell.z < 0 || cell.x + fp.w > map.width || cell.z + fp.d > map.depth) return 'Off the map'
		const occupancy = this.occupied()
		for (let z = cell.z; z < cell.z + fp.d; z++) {
			for (let x = cell.x; x < cell.x + fp.w; x++) {
				const c = z * map.width + x
				if (map.water[c] !== WATER_NONE) return 'On water'
				const other = occupancy[c]
				if (other && !ignore?.has(other)) return 'Something is in the way'
			}
		}
		return null
	}

	/** Puts something on the map. Null when it does not fit there */
	place(type: string, owner: PlayerId, point: Vec2, facing = 0, looks: { look?: string; scale?: number } = {}): MapObject | null {
		if (this.whyNot(type, point)) return null
		const at = this.snap(type, point)
		const object: MapObject = { id: this.doc.ids.next('objects'), type, owner, x: at.x, z: at.z, facing, scale: looks.scale ?? 1 }
		if (looks.look) object.look = looks.look
		return this.doc.run(`Place ${this.doc.registry.unit(type).name}`, () => {
			this.doc.history.touch('objects', object.id, undefined)
			this.doc.map.objects.push(object)
			// what it blocks marked in where things block, not all of that worked out again (OD1: 14k trees, each put down)
			const cells = this.occupancyAt === this.doc.blockingVersion ? this.occupancy : null
			this.doc.changed('blocking-kept')
			if (cells) this.stamp(cells, object)
			return object
		})
	}

	/** The object with that id, or `undefined` when the map has none */
	object(id: number): MapObject | undefined {
		// by an index of the objects by id, made again when the list is another or longer (OD1: a find among 14k trees
		// for each object of each step of a drag)
		const { objects } = this.doc.map
		if (this.byId?.list !== objects || this.byId.length !== objects.length) {
			this.byId = { list: objects, length: objects.length, ids: new Map(objects.map((object) => [object.id, object])) }
		}
		const found = this.byId.ids.get(id)
		return found?.id === id ? found : undefined
	}

	/** The objects by id, and the list they are of as it was then (`object`) */
	private byId?: { list: MapObject[]; length: number; ids: Map<number, MapObject> }

	/** Moves objects to new spots, all of them or none when one does not fit */
	moveObjects(moves: { id: number; x: number; z: number }[]): boolean {
		// (nothing to move, as a drag of scenery alone has: nothing changed)
		if (!moves.length) return true
		const ignore = new Set(moves.map((move) => move.id))
		const placed: { object: MapObject; at: Vec2 }[] = []
		for (const move of moves) {
			const object = this.object(move.id)
			if (!object) continue
			if (this.whyNot(object.type, move, ignore)) return false
			placed.push({ object, at: this.snap(object.type, move) })
		}
		// the moved ones must not end up on top of each other either
		const structures = placed.filter(({ object }) => this.doc.registry.unit(object.type).kind !== 'unit')
		for (let i = 0; i < structures.length; i++) {
			for (let j = i + 1; j < structures.length; j++) {
				if (this.overlap(structures[i].object.type, structures[i].at, structures[j].object.type, structures[j].at)) return false
			}
		}
		this.doc.run(`Move ${some(placed.length, 'object')}`, () => {
			for (const { object, at } of placed) {
				this.doc.history.touch('objects', object.id, object)
				object.x = at.x
				object.z = at.z
			}
			// units block no cells: where things block is as it was unless a building or a tree moved
			this.doc.changed(structures.length ? undefined : 'blocking-kept')
		})
		return true
	}

	private overlap(a: string, pa: Vec2, b: string, pb: Vec2): boolean {
		const fa = footprintOf(this.doc.registry.unit(a))
		const fb = footprintOf(this.doc.registry.unit(b))
		return Math.abs(pa.x - pb.x) * 2 < fa.w + fb.w && Math.abs(pa.z - pb.z) * 2 < fa.d + fb.d
	}

	/** Turns and resizes objects */
	transform(ids: Iterable<number>, change: { facing?: number; turn?: number; scale?: number }): void {
		const objects = this.objectsOf(ids)
		const what = change.scale !== undefined && change.facing === undefined && change.turn === undefined ? 'Resize' : 'Turn'
		this.doc.run(`${what} ${some(objects.length, 'object')}`, () => {
			for (const object of objects) this.reshape(object, change)
			this.doc.changed()
		})
	}

	/**
	 * Turns objects around a point, or makes them bigger or smaller around it: each turns or grows by as much, and
	 * they keep their places to each other. `from` is how they were before, so that a drag can ask again and again
	 * as it goes, without what is lost in rounding adding up. When they do not all fit where that puts them, they
	 * turn or grow where they stand. One alone turns where it stands, unless it is `withOthers`: selected with what
	 * is not an object, which turns around the same point
	 */
	transformAround(from: readonly ObjectPose[], pivot: Vec2, change: { turn?: number; scale?: number }, withOthers = false): void {
		const turn = change.turn ?? 0
		const factor = change.scale ?? 1
		const cos = Math.cos(turn)
		const sin = Math.sin(turn)
		const what = change.scale !== undefined && change.turn === undefined ? 'Resize' : 'Turn'
		this.doc.run(`${what} ${some(from.length, 'object')}`, () => {
			// one alone is its own middle; with others (regions, points, paths) it goes round theirs too
			if (from.length > 1 || withOthers) {
				this.moveObjects(
					from.map((pose) => {
						const dx = (pose.x - pivot.x) * factor
						const dz = (pose.z - pivot.z) * factor
						// the way a facing turns: 90 degrees takes what was ahead (+z) to the right (+x)
						return { id: pose.id, x: fine(pivot.x + dx * cos + dz * sin), z: fine(pivot.z - dx * sin + dz * cos) }
					})
				)
			}
			for (const pose of from) {
				const object = this.object(pose.id)
				if (!object) continue
				this.reshape(object, {
					...(change.turn !== undefined && { facing: (((pose.facing + turn) % FULL_TURN) + FULL_TURN) % FULL_TURN }),
					...(change.scale !== undefined && { scale: fine(pose.scale * factor) })
				})
			}
			this.doc.changed()
		})
	}

	private reshape(object: MapObject, change: { facing?: number; turn?: number; scale?: number }): void {
		this.doc.history.touch('objects', object.id, object)
		if (change.facing !== undefined) object.facing = change.facing
		if (change.turn !== undefined) object.facing = (((object.facing + change.turn) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
		if (change.scale !== undefined) object.scale = clamp(change.scale, 0.25, 4)
	}

	/** The objects of these ids that are on the map */
	objectsOf(ids: Iterable<number>): MapObject[] {
		const wanted = new Set(ids)
		return this.doc.map.objects.filter((object) => wanted.has(object.id))
	}

	/** Sets the owner of the objects with those ids, as one step of the history */
	setOwner(ids: Iterable<number>, owner: PlayerId): void {
		const objects = this.objectsOf(ids)
		this.doc.run(`Give ${some(objects.length, 'object')} away`, () => {
			for (const object of objects) {
				this.doc.history.touch('objects', object.id, object)
				object.owner = owner
			}
			this.doc.changed()
		})
	}

	/** Removes the objects with those ids, as one step of the history */
	removeObjects(ids: Iterable<number>): void {
		const gone = this.objectsOf(ids)
		if (!gone.length) return
		this.doc.run(`Delete ${some(gone.length, 'object')}`, () => {
			for (const object of gone) this.doc.history.touch('objects', object.id, object)
			const ids = new Set(gone.map((object) => object.id))
			this.doc.map.objects = this.doc.map.objects.filter((object) => !ids.has(object.id))
			this.doc.changed()
		})
	}

	// ---- camps

	/** Adds a camp of creeps of the given unit types at a point; gives the camp back, or `null` when it could not be made */
	addCamp(point: Vec2, units: string[]): MapCamp | null {
		if (!units.length || this.doc.terrain.waterAt(point.x, point.z) === WATER_DEEP) return null
		const camp: MapCamp = { id: this.doc.ids.next('camps'), x: point.x, z: point.z, units: [...units] }
		return this.doc.run('Place a camp', () => {
			this.doc.history.touch('camps', camp.id, undefined)
			this.doc.map.camps.push(camp)
			this.doc.changed()
			return camp
		})
	}

	/** The camp with that id, or `undefined` when the map has none */
	camp(id: number): MapCamp | undefined {
		return this.doc.map.camps.find((camp) => camp.id === id)
	}

	/** Moves a camp to a point, as one step of the history */
	moveCamp(id: number, point: Vec2): void {
		const camp = this.camp(id)
		if (!camp || this.doc.terrain.waterAt(point.x, point.z) === WATER_DEEP) return
		this.doc.run('Move a camp', () => {
			this.doc.history.touch('camps', camp.id, camp)
			camp.x = clamp(point.x, 1, this.doc.map.width - 1)
			camp.z = clamp(point.z, 1, this.doc.map.depth - 1)
			this.doc.changed()
		})
	}

	/** Sets the unit types of a camp, as one step of the history */
	setCampUnits(id: number, units: string[]): void {
		const camp = this.camp(id)
		if (!camp || !units.length) return
		this.doc.run('Change a camp', () => {
			this.doc.history.touch('camps', camp.id, camp)
			camp.units = [...units]
			this.doc.changed()
		})
	}

	/** Removes the camps with those ids, as one step of the history */
	removeCamps(ids: Iterable<number>): void {
		const wanted = new Set(ids)
		const gone = this.doc.map.camps.filter((camp) => wanted.has(camp.id))
		if (!gone.length) return
		this.doc.run(`Delete ${some(gone.length, 'camp')}`, () => {
			for (const camp of gone) this.doc.history.touch('camps', camp.id, camp)
			this.doc.map.camps = this.doc.map.camps.filter((camp) => !wanted.has(camp.id))
			this.doc.changed()
		})
	}

	// ---- what a placed thing starts as

	/** Whether the game has heroes (the heroes pack, `heroesPack`): a hero's level and abilities are then set on the map */
	private get heroes(): boolean {
		return hasPack(this.doc.registry.module, HEROES)
	}

	/** The properties that mean something for a type, in the order the inspector shows them. None for a type the game does not have */
	properties(type: string): ObjectProperty[] {
		if (!this.doc.registry.units.has(type)) return []
		const def = this.doc.registry.unit(type)
		return (Object.keys(APPLIES) as ObjectProperty[]).filter((key) => APPLIES[key](def, this.heroes))
	}

	/**
	 * Sets what objects start as: hurt, at a level, with items. Each property goes to the objects it means something
	 * for, made to fit (a level within the hero's, health between nothing and all), and one that is what the type
	 * starts with anyway is not kept. `undefined` puts a property back to that
	 */
	setProperties(ids: Iterable<number>, change: { [K in ObjectProperty]?: ObjectProperties[K] }): void {
		const objects = this.objectsOf(ids).filter((object) => this.doc.registry.units.has(object.type))
		const keys = Object.keys(change) as ObjectProperty[]
		const what = keys.length === 1 ? `the ${PROPERTY_NAMES[keys[0]]}` : 'what'
		this.doc.run(`Set ${what} of ${some(objects.length, 'object')}${keys.length === 1 ? '' : ' start as'}`, () => {
			for (const object of objects) {
				const def = this.doc.registry.unit(object.type)
				for (const key of keys) {
					if (!APPLIES[key](def, this.heroes)) continue
					this.doc.history.touch('objects', object.id, object)
					const value = kept(this.doc.registry, def, key, change[key])
					if (value === undefined) delete object[key]
					else Object.assign(object, { [key]: value })
				}
			}
			this.doc.changed()
		})
	}

	/**
	 * Objects made another type (Replace with, FB4): each keeps its place (snapped as the type stands), its owner, its
	 * facing, its name, its size and the game's fields; the look of its old type goes, and what it started as stays
	 * where the new type has it (a hero's level, a building's site), made to fit. One step to undo. An object whose new
	 * footprint does not fit where it stands (something in the way, water, off the map) is left as it was, and said
	 *
	 * @beta
	 */
	replaceType(ids: Iterable<number>, to: string): { replaced: number[]; refused: { id: number; why: string }[] } {
		const objects = this.objectsOf(ids).filter((object) => object.type !== to)
		const result = { replaced: [] as number[], refused: [] as { id: number; why: string }[] }
		if (!this.doc.registry.units.has(to)) {
			for (const object of objects) result.refused.push({ id: object.id, why: `Unknown type ${to}` })
			return result
		}
		const def = this.doc.registry.unit(to)
		// the ones replaced stand aside for each other: their old footprints are not in the way
		const ignore = new Set(objects.map((object) => object.id))
		const fits = objects.filter((object) => {
			const why = this.whyNot(to, object, ignore)
			if (why) result.refused.push({ id: object.id, why })
			return !why
		})
		if (!fits.length) return result
		this.doc.run(`Replace ${some(fits.length, 'object')} with ${def.name}`, () => {
			for (const object of fits) {
				this.doc.history.touch('objects', object.id, object)
				const at = this.snap(to, object)
				object.type = to
				object.x = at.x
				object.z = at.z
				delete object.look
				for (const key of Object.keys(APPLIES) as ObjectProperty[]) {
					if (object[key] === undefined) continue
					const value = APPLIES[key](def, this.heroes) ? kept(this.doc.registry, def, key, object[key] as never) : undefined
					if (value === undefined) delete object[key]
					else Object.assign(object, { [key]: value })
				}
				result.replaced.push(object.id)
			}
			this.doc.changed()
		})
		return result
	}

	/** Which random group objects are drawn from, and which table they drop from: `undefined` for none (see `MapObject.random`) */
	setChances(ids: Iterable<number>, change: Partial<Pick<MapObject, 'random' | 'drops'>>): void {
		const objects = this.objectsOf(ids)
		if (!objects.length) return
		this.doc.run(change.drops !== undefined || 'drops' in change ? 'Set what drops' : 'Set what it is drawn from', () => {
			for (const object of objects) {
				this.doc.history.touch('objects', object.id, object)
				for (const key of ['random', 'drops'] as const) {
					if (!(key in change)) continue
					const value = change[key]
					if (value) object[key] = value
					else delete object[key]
				}
			}
			this.doc.changed()
		})
	}

	/** How objects and camps are written (`CollectionWriter`): put down as copies, changed, taken away */
	writer(kind: 'objects' | 'camps', named: Namer): CollectionWriter {
		switch (kind) {
			case 'objects':
				return {
					add: (item, place) => {
						const copied = item as MapObject
						if (!this.doc.registry.units.has(copied.type)) return undefined
						const owners = new Set<PlayerId>([MAP_NEUTRAL, MAP_CREEPS, ...this.doc.map.players.map((player) => player.id)])
						const placed = this.place(copied.type, owners.has(copied.owner) ? copied.owner : MAP_NEUTRAL, place(copied), copied.facing)
						if (!placed) return undefined
						const { id: _, x: __, z: ___, type: ____, owner: _____, ...rest } = named(copied)
						this.doc.history.touch('objects', placed.id, placed)
						Object.assign(placed, structuredClone(rest))
						return placed.id
					},
					set: (id, change) => {
						const { x, z, ...rest } = change as Partial<MapObject>
						const was = this.object(id)
						if (was && (x !== undefined || z !== undefined)) this.moveObjects([{ id, x: x ?? was.x, z: z ?? was.z }])
						const object = this.object(id)
						if (!object || !Object.keys(rest).length) return
						this.doc.history.touch('objects', id, object)
						assignFields(object, rest)
					},
					remove: (ids) => this.removeObjects(ids)
				}
			case 'camps':
				return {
					add: (item, place) => {
						const copied = item as MapCamp
						const camp = this.addCamp(place(copied), copied.units)
						if (!camp) return undefined
						const { id: _, x: __, z: ___, units: ____, ...rest } = named(copied)
						this.doc.history.touch('camps', camp.id, camp)
						Object.assign(camp, structuredClone(rest))
						return camp.id
					},
					set: (id, change) => {
						const { x, z, ...rest } = change as Partial<MapCamp>
						const was = this.camp(id)
						if (was && (x !== undefined || z !== undefined)) this.moveCamp(id, { x: x ?? was.x, z: z ?? was.z })
						const camp = this.camp(id)
						if (!camp || !Object.keys(rest).length) return
						this.doc.history.touch('camps', id, camp)
						assignFields(camp, rest)
					},
					remove: (ids) => this.removeCamps(ids)
				}
		}
	}
}

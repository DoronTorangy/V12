import { type MapThing, mapThings, plainData, type Vec2 } from '@v12-engine/engine'
import type { MapDocument } from './document'
import type { NamesArea } from './names'
import type { CollectionWriter, Namer } from './types'
import { kindPlural, type MapKind } from './types'
import { fine, FULL_TURN, onMap, some } from './helpers'
import { kindCollection } from './collections'

/**
 * Things of kinds of the game's own (S33): what a game's editor puts down for its rules to read, where the engine's own
 * kinds do not say it (a spawner, a waypoint, ground kept clear). Kept in the map's data under the kind's name
 * (`GameMap.data[kind]`, a list of `MapThing`): a place, a way it faces, a name, and the game's own fields. Every change
 * is a step of the history, as every change to the map is
 *
 * @beta
 */
export class ThingsArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument,
		private readonly names: NamesArea
	) {
		// another map's things are numbered from its own
		doc.whenOpened(() => this.nextThingIds.clear())
	}

	/** The next id of each kind, from when one of it was first made here */
	private readonly nextThingIds = new Map<string, number>()

	// ---- things of the game's own kinds

	/** What a kind is called: as the game said it (`kinds`), or by its id */
	kindOf(kind: string): MapKind {
		return this.doc.kinds.find((each) => each.id === kind) ?? { id: kind, name: kind }
	}

	/** What a thing is called in the history: its name, or "a clearing" */
	private thingName(kind: string, thing: Pick<MapThing, 'name'>): string {
		return thing.name ?? `a ${this.kindOf(kind).name.toLowerCase()}`
	}

	/** The things of a kind on the map, as the map keeps them. None for a kind it has nothing of */
	of(kind: string): MapThing[] {
		return mapThings(this.doc.map, kind)
	}

	/** The thing of that kind with that id, or `undefined` when there is none */
	thing(kind: string, id: number): MapThing | undefined {
		return this.of(kind).find((thing) => thing.id === id)
	}

	/** Everything kept under a kind's name, what is no thing among it: none of it is lost by a change to the rest */
	private kept(kind: string): unknown[] {
		const kept = this.doc.map.data[kind]
		return Array.isArray(kept) ? kept : []
	}

	private nextThingId(kind: string): number {
		// past the highest there is, from apart as every id made here is (two branches of a map merge)
		const next =
			this.nextThingIds.get(kind) ??
			this.of(kind).reduce((max, thing) => Math.max(max, thing.id), 0) + 1 + (this.doc.idSpread && this.doc.rng.int(0, this.doc.idSpread))
		this.nextThingIds.set(kind, next + 1)
		return next
	}

	/** A thing as the map keeps it: on the map, to a hundredth, facing within a turn, its fields plain data, nothing empty kept */
	private fitThing(kind: string, thing: MapThing): MapThing {
		const fitted: MapThing = { id: thing.id, ...onMap(this.doc.map, thing) }
		if (thing.facing) fitted.facing = fine(((thing.facing % FULL_TURN) + FULL_TURN) % FULL_TURN)
		if (thing.name !== undefined) fitted.name = thing.name
		if (thing.data && Object.keys(thing.data).length)
			fitted.data = plainData(thing.data, `data.${kind}`, 'Map', 'keep numbers, text, lists and plain objects with a thing') as Record<
				string,
				unknown
			>
		return fitted
	}

	/**
	 * Puts a thing of a kind down: at a place, facing a way, with a name and the game's fields of it when it has some.
	 * Null when the name it is given cannot be had
	 */
	addThing(kind: string, at: Vec2, init: Partial<Omit<MapThing, 'id' | 'x' | 'z'>> = {}): MapThing | null {
		const id = this.nextThingId(kind)
		if (init.name !== undefined && this.names.whyNotName({ thing: id, kind }, init.name)) return null
		const thing = this.fitThing(kind, { id, x: at.x, z: at.z, ...structuredClone(init) })
		return this.doc.run(`Put down ${this.thingName(kind, thing)}`, () => {
			this.doc.history.touch(kindCollection(kind), id, undefined)
			this.doc.map.data[kind] = [...this.kept(kind), thing]
			this.doc.changed()
			return thing
		})
	}

	/**
	 * Changes a thing: where it is, the way it faces, the game's fields of it (all of them, as given). Its name is
	 * `setName`'s to change, as every name is. `name` says what was done, in the history
	 */
	setThing(kind: string, id: number, change: Partial<Pick<MapThing, 'x' | 'z' | 'facing' | 'data'>>, name?: string): void {
		const thing = this.thing(kind, id)
		if (!thing) return
		const turned = change.facing !== undefined && change.x === undefined && change.z === undefined && change.data === undefined
		const what = change.data !== undefined ? 'Change' : turned ? 'Turn' : 'Move'
		this.doc.run(name ?? `${what} ${this.thingName(kind, thing)}`, () => {
			this.doc.history.touch(kindCollection(kind), id, thing)
			const next = this.fitThing(kind, { ...thing, ...structuredClone(change) })
			this.doc.map.data[kind] = this.kept(kind).map((other) => (other === thing ? next : other))
			this.doc.changed()
		})
	}

	/**
	 * Sets a field of the game's own on things of a kind (`MapThing.data`), as one step: `undefined` takes it out, so
	 * that it is at its default again
	 */
	setThingData(kind: string, ids: Iterable<number>, key: string, value: unknown, name?: string): void {
		const wanted = new Set(ids)
		const things = this.of(kind).filter((thing) => wanted.has(thing.id))
		if (!things.length) return
		const called = things.length === 1 ? this.thingName(kind, things[0]) : some(things.length, 'thing')
		this.doc.run(name ?? `Set the ${key} of ${called}`, () => {
			for (const thing of things) {
				const { [key]: _, ...rest } = thing.data ?? {}
				this.setThing(kind, thing.id, { data: value === undefined ? rest : { ...rest, [key]: value } })
			}
		})
	}

	/** Removes the things of a kind with those ids, as one step of the history */
	removeThings(kind: string, ids: Iterable<number>): void {
		const wanted = new Set(ids)
		const gone = new Set(this.of(kind).filter((thing) => wanted.has(thing.id)))
		if (!gone.size) return
		const [first] = gone
		const called = gone.size === 1 ? this.thingName(kind, first) : `${gone.size} ${kindPlural(this.kindOf(kind)).toLowerCase()}`
		this.doc.run(`Delete ${called}`, () => {
			for (const thing of gone) this.doc.history.touch(kindCollection(kind), thing.id, thing)
			const left = this.kept(kind).filter((thing) => !gone.has(thing as MapThing))
			// a kind with nothing left of it leaves nothing in the file
			if (left.length) this.doc.map.data[kind] = left
			else delete this.doc.map.data[kind]
			this.doc.changed()
		})
	}

	/** How the things of a kind of the game's are written (`CollectionWriter`) */
	writer(of: string, named: Namer): CollectionWriter {
		return {
			add: (item, place) => {
				const copied = item as MapThing
				const { id: _, x: __, z: ___, ...rest } = named(copied)
				return this.addThing(of, place(copied), rest)?.id
			},
			set: (id, change) => this.setThing(of, id, change),
			remove: (ids) => this.removeThings(of, ids)
		}
	}
}

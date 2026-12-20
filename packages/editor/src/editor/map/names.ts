import {
	type AreaRef,
	clamp,
	fieldOptions,
	type MapCamp,
	type MapDetailLevel,
	type MapDoodad,
	type MapFieldDef,
	type MapPath,
	type MapPoint,
	type MapRegion,
	type MapThing,
	type MapObject,
	plainData,
	type Registry
} from '@v12-engine/engine'
import type { MapDocument } from './document'
import type { Named } from './types'
import { byCollectionEntries, type CollectionId, idOf, kindOf, type MapCollection, named, sameTarget, type SelectionIds } from './collections'
import type { CollectionWriter } from './types'
import { countedAll, fine, levelNamesRegion, MAX_NAME, REGION_AREA_KINDS } from './helpers'
import type { MapFx, MapLightSource } from '@v12-engine/client'

/** What a field of the game's is set to, made to fit its kind. `refusal` says why it cannot be that */
function fitted(registry: Registry, field: MapFieldDef, value: unknown): { value?: unknown; refusal?: string } {
	switch (field.kind) {
		case 'number': {
			const number = Number(value)
			if (!Number.isFinite(number)) return { refusal: `${field.name} is a number` }
			return { value: clamp(number, field.min ?? -Infinity, field.max ?? Infinity) }
		}
		case 'text':
			return { value: String(value) }
		case 'toggle':
			return { value: !!value }
		case 'choice':
			return fieldOptions(registry, field).some((option) => option.value === value)
				? { value }
				: { refusal: `${field.name} cannot be "${String(value)}"` }
		case 'unit':
			return typeof value === 'string' && registry.units.has(value) ? { value } : { refusal: `${field.name} is a unit type of the game` }
		case 'player': {
			const player = Number(value)
			return Number.isInteger(player) && player >= 0 ? { value: player } : { refusal: `${field.name} is a player` }
		}
		// a thing of the map by its id: whether it is there is the map's checks' to say (a field may name what comes later)
		case 'region':
		case 'point':
		case 'path': {
			const id = Number(value)
			return Number.isInteger(id) && id > 0 ? { value: id } : { refusal: `${field.name} is a ${field.kind} of the map` }
		}
		case 'color': {
			const rgb = Array.isArray(value) ? value.map(Number) : []
			return rgb.length === 3 && rgb.every(Number.isFinite)
				? { value: rgb.map((channel) => clamp(Math.round(channel * 1000) / 1000, 0, 1)) }
				: { refusal: `${field.name} is a colour` }
		}
		case 'list': {
			const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : undefined
			return items ? { value: items.map((item) => String(item).trim()).filter(Boolean) } : { refusal: `${field.name} is a list of words` }
		}
		case 'vector': {
			const at = value as { x?: unknown; z?: unknown } | null
			const x = Number(at?.x)
			const z = Number(at?.z)
			return Number.isFinite(x) && Number.isFinite(z) ? { value: { x: fine(x), z: fine(z) } } : { refusal: `${field.name} is a place: x and z` }
		}
	}
}

/**
 * Detail levels with a region's new name where they named it (over it, `!` not over it, loaded as the camera comes over
 * it): copies. Nothing where none of them named it
 */
function renamedLevels(levels: readonly MapDetailLevel[] | undefined, was: string, now: string): MapDetailLevel[] | undefined {
	const names = (level: MapDetailLevel) => levelNamesRegion(level, was)
	if (!levels?.some(names)) return undefined
	return levels.map((level) => {
		if (!names(level)) return level
		const next = { ...level }
		if (level.region === was) next.region = now
		else if (level.region === `!${was}`) next.region = `!${now}`
		if (typeof level.load === 'object' && level.load.region === was) next.load = { region: now }
		return next
	})
}

/**
 * What things are called, one name each across the map, and the game's own fields on them
 *
 * @beta
 */
export class NamesArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument,
		private readonly writerOf: (kind: CollectionId) => CollectionWriter
	) {}

	// ---- names

	/** What has each name on the map, of every kind (`collections`). No two things have the same, whatever they are */
	all(): Map<string, Named> {
		const names = new Map<string, Named>()
		for (const collection of this.doc.collections.all())
			for (const item of collection.list(this.doc.map)) {
				const name = collection.nameOf(item)
				if (name) names.set(name, named(collection.id, item.id))
			}
		return names
	}

	private holder(target: Named): MapObject | MapCamp | MapRegion | MapPoint | MapPath | MapDoodad | MapThing | MapLightSource | MapFx | undefined {
		return this.doc.collections.item(this.doc.map, target) as ReturnType<NamesArea['holder']>
	}

	/** Why something cannot be given a name, or null when it can */
	whyNotName(target: Named, name: string): string | null {
		if (!name) return 'A name has at least one letter'
		if (name !== name.trim()) return 'A name has no spaces around it'
		if (name.length > MAX_NAME) return `A name is at most ${MAX_NAME} letters`
		const holder = this.all().get(name)
		if (holder && !sameTarget(holder, target)) return `"${name}" is the name of something else on the map`
		// a region becomes an area of the world, and the game's own areas are there already
		if (kindOf(target) === 'regions' && this.doc.registry.module?.areas?.some((area) => area.id === name))
			return `"${name}" is an area of the game's own`
		return null
	}

	/**
	 * Names something on the map, for the rules to find it by (`world.named('gate')`), or takes its name away with
	 * none. Returns why it cannot have that name, or null when it has it now
	 */
	setName(target: Named, name: string | undefined): string | null {
		const holder = this.holder(target)
		if (!holder) return 'It is not on the map'
		// what a region, a point or a path is to the rules is its name
		if (name === undefined && this.doc.collections.of(target).alwaysNamed) return 'It has a name: it is what the rules know it by'
		const refusal = name === undefined ? null : this.whyNotName(target, name)
		if (refusal) return refusal
		const kind = kindOf(target)
		const id = idOf(target)
		// a light, an effect and a decal are in the map's look: named as their kind writes them
		if (kind === 'lights' || kind === 'fx' || kind === 'decals') {
			const what = kind === 'lights' ? 'a light' : kind === 'fx' ? 'an effect' : 'a decal'
			this.doc.run(name === undefined ? `Take the name of ${what} away` : `Name it ${name}`, () => this.writerOf(kind).set(id, { name }))
			return null
		}
		const was = holder.name
		this.doc.run(name === undefined ? `Take the name of ${holder.name ?? 'it'} away` : `Name it ${name}`, () => {
			this.doc.history.touch(kind, id, holder)
			if (name === undefined) delete (holder as MapObject | MapCamp | MapDoodad | MapThing).name
			else holder.name = name
			if (was !== undefined && name !== undefined && was !== name) {
				if (kind === 'paths') this.followPath(was, name)
				if (kind === 'regions') this.followRegion(was, name)
			}
			this.doc.changed()
		})
		return null
	}

	/**
	 * A path renamed: the first orders of the units that follow it (`MapObjectOrder.path`) name it by its new name, as
	 * the players whose view starts at a camera follow the camera's (`MarkersArea.setCamera`). An order along a path the
	 * map has not is left out as the game begins, with no word of it: the units would have stood still. Inside `run`
	 */
	private followPath(was: string, now: string): void {
		for (const object of this.doc.map.objects) {
			if (!object.orders?.some((order) => order.path === was)) continue
			this.doc.history.touch('objects', object.id, object)
			object.orders = object.orders.map((order) => (order.path === was ? { ...order, path: now } : order))
		}
	}

	/**
	 * A region renamed: what names it on the map follows it. The look's places over it (`{ region }`: the mist's, the
	 * weather's, the cloud layer's, the picture's zones), and the detail levels that change over it or load as the
	 * camera comes over it (`MapDetailLevel.region`, `!name` too, and `load.region`): a doodad's own, and the map's by
	 * model. Inside `run`
	 */
	private followRegion(was: string, now: string): void {
		for (const kind of REGION_AREA_KINDS) {
			const list = this.doc.collections.get(kind).list(this.doc.map) as readonly { id: number; shape: AreaRef }[]
			for (const area of list) if ('region' in area.shape && area.shape.region === was) this.writerOf(kind).set(area.id, { shape: { region: now } })
		}
		for (const doodad of this.doc.map.doodads) {
			const levels = renamedLevels(doodad.detail?.levels, was, now)
			if (!levels) continue
			this.doc.history.touch('doodads', doodad.id, doodad)
			doodad.detail = { ...doodad.detail, levels }
		}
		const detail = this.doc.map.environment?.detail
		if (!detail) return
		const levels = renamedLevels(detail.levels, was, now)
		const models = detail.models && Object.entries(detail.models).map(([model, of]) => [model, renamedLevels(of, was, now)] as const)
		if (!levels && !models?.some(([, of]) => of)) return
		this.doc.history.look('detail')
		this.doc.map.environment = {
			...this.doc.map.environment,
			detail: {
				...detail,
				...(levels && { levels }),
				...(models && { models: Object.fromEntries(models.map(([model, of]) => [model, of ?? detail.models![model]])) })
			}
		}
	}

	/** A name like this one that nothing has: the name itself, or `gate-2`, `gate-3` and so on. For copies */
	freeName(like: string): string {
		const names = this.all()
		if (!names.has(like)) return like
		// a copy of gate-2 is gate-3, not gate-2-2
		const numbered = /^(.*)-(\d+)$/.exec(like)
		const stem = numbered ? numbered[1] : like
		for (let n = numbered ? Number(numbered[2]) + 1 : 2; ; n++) if (!names.has(`${stem}-${n}`)) return `${stem}-${n}`
	}

	/**
	 * The game's own fields for a thing on the map (see `defineMapField`): a placed object's by its type, a camp's, a
	 * region's (`MapCollection.fields`). Points and paths have none of the game's: the rules read them whole,
	 * `world.map.path('road')`
	 */
	fields(target: Named): readonly MapFieldDef[] {
		const collection = this.doc.collections.of(target)
		const item = this.doc.collections.item(this.doc.map, target)
		return item && collection.fields ? collection.fields(item) : []
	}

	/**
	 * Sets a field of the game's own on what is said, of the kinds that have fields (`MapCollection.fields`): on those
	 * it is a field of. `undefined` puts it back to its default, which is not kept. Returns why it cannot be that, or
	 * null when it is set
	 */
	setField(targets: SelectionIds, id: string, value: unknown): string | null {
		// each kind's things it is a field of, and the field as the first of them has it: the editor's own kinds first
		const chosen: {
			collection: MapCollection<{ id: number; data?: Record<string, unknown> }>
			items: { id: number; data?: Record<string, unknown> }[]
		}[] = []
		let field: MapFieldDef | undefined
		for (const [kind, ids] of byCollectionEntries(targets)) {
			const collection = this.doc.collections.get(kind) as MapCollection<{ id: number; data?: Record<string, unknown> }>
			if (!collection.fields) continue
			const wanted = new Set(ids)
			const items = collection.list(this.doc.map).filter((item) => wanted.has(item.id) && collection.fields!(item).some((each) => each.id === id))
			if (!items.length) continue
			chosen.push({ collection, items })
			field ??= collection.fields(items[0]).find((each) => each.id === id)
		}
		if (!field) return `There is no field "${id}" for that`
		const fit = value === undefined ? {} : fitted(this.doc.registry, field, value)
		if (fit.refusal) return fit.refusal
		const checked = fit.value === undefined ? undefined : plainData(fit.value, `data.${id}`, 'Map')
		// what is the default is not kept: the game is handed the default then, whatever it is by then
		const keep = checked !== undefined && JSON.stringify(checked) !== JSON.stringify(field.default)
		const dataAfter = (data: Record<string, unknown> | undefined) => {
			const { [id]: _, ...rest } = data ?? {}
			const next = keep ? { ...rest, [id]: checked } : rest
			return Object.keys(next).length ? next : undefined
		}
		const what = countedAll(chosen.map(({ collection, items }) => [collection, items.length] as const))
		this.doc.run(`Set the ${field.name.toLowerCase()} of ${what}`, () => {
			for (const { collection, items } of chosen) {
				const writer = this.writerOf(collection.id)
				for (const item of items) writer.set(item.id, { data: dataAfter(item.data) })
			}
			this.doc.changed()
		})
		return null
	}
}

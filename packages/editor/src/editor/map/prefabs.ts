import {
	type CellRect,
	type MapCamp,
	type MapObject,
	type MapPath,
	type MapPoint,
	type MapProblem,
	type MapRegion,
	type MapThing,
	nestedPartId,
	smoothstep,
	type Vec2,
	WATER_NONE
} from '@v12-engine/engine'
import { type LayerName, mapLayer } from '#editor/editor/history'
import { fine, FULL_TURN } from './helpers'
import { type BatchArea, clipCount, type PasteTold } from './many'
import type { MarkersArea } from './markers'
import type { ObjectsArea } from './objects'
import type { ThingsArea } from './things'
import type { MapDocument } from './document'
import { editorDataOf, writeEditorData } from './editorData'
import {
	type ByCollection,
	byCollectionEntries,
	type CollectionId,
	collectionShape,
	idOf,
	keepIn,
	keptEntries,
	type KeptByKind,
	keptOf,
	kindOf,
	type Moving,
	named,
	type SelectionIds,
	thingKindOf
} from './collections'
import type { MapClip, CollectionWriter, Named } from './types'

/*
 * Prefabs with a source (master plan FA1). A prefab is a file of the game's (`prefabs/<name>.prefab.json`): a copy of
 * what was selected on a map (`MapClip`, in coordinates around its middle) with a name and a version. An instance of it
 * on a map is both expanded (its units, doodads and markers are in the map's lists as any other, so the rules read a
 * plain map and the engine never reads a prefab file) and kept as a record (`PrefabInstance`, in `map.data` under
 * `EditorMapData.prefabs`, in `GameMap.editor`): which prefab, the version it was expanded from, what was expanded (`placed`, for telling the
 * designer's changes from the prefab's), and which of the map's things are its parts. The editor moves, updates,
 * reverts, applies and unpacks the instance as one.
 *
 * The instance's place, turn and size are not kept: they are read off its parts (`prefabPose`), so a part moved by
 * any means moves the instance. An update is a three-way merge, part by part and field by field: what the designer
 * changed since the instance was placed (mine, against `placed`) stays, the rest follows the prefab's new contents.
 */

/**
 * A prefab's file: what was selected, around its middle, with a name and a version (bumped by every save, so that an
 * instance knows whether it is behind)
 *
 * @beta
 */
export interface PrefabFile {
	/** The prefab's name, which it is placed by */
	name: string
	/** The prefab's version, raised by every save so an instance knows whether it is behind */
	version: number
	/** Words to find it by */
	tags?: string[]
	/** The parts the prefab places, as a clip of the map around its middle */
	contents: MapClip
	/**
	 * How placements vary: turned at random (`'random'`) or by quarters, and the chance each part is placed at all
	 * (0..1, by kind and the prefab's own id of the part; 1 when not said): the parts left out are as if deleted in that
	 * instance
	 */
	variation?: {
		turn?: 'random' | 'quarters'
		/** Each part's chance to be placed (0..1), by kind and the prefab's own id: 1 when left out */
		chance?: ByCollection<Record<number, number>>
	}
	/** One of the game's own, defined in code (`Rules.prefabs`): placed as any, never written to */
	fromCode?: boolean
	/** The ground under it, when it was saved with it: heights, levels, water, paint, the game's cell layers and the pathing of a rectangle around its parts */
	ground?: PrefabGround
	/**
	 * A variant of another prefab: its source's parts, with the fields it overrides and the parts it leaves out; the
	 * file's own `contents` are what it adds. A source changed, its variants and their instances follow
	 */
	variant?: PrefabVariant
	/** The prefabs inside it, each placed with it where it says (unpacked into the instance's parts as it is placed) */
	prefabs?: NestedPrefab[]
	/**
	 * What the file itself holds, as the editor has read a variant or a prefab with prefabs inside: `contents` is then
	 * what it places, its source's parts and those of the prefabs inside it as one copy. The editor's, never written
	 */
	own?: MapClip
	/** The versions of the other prefabs it is made of (its source, the prefabs inside it, theirs), as it was read: the editor's, never written */
	sources?: Record<string, number>
}

/**
 * Fields of a prefab's parts set apart from what they are in its source, by kind and the part's id there (a part of a
 * prefab inside it by its id in the one copy: `nestedPartId`)
 *
 * @beta
 */
export type PrefabOverrides = Partial<Record<string, Record<number, Record<string, unknown>>>>

/**
 * What makes a prefab a variant of another: the source by its name, the fields it overrides and the parts it leaves
 * out (by kind and the source's id of each)
 *
 * @beta
 */
export interface PrefabVariant {
	/** The name of the prefab this one is a variant of */
	of: string
	/** Fields of the source's parts this variant sets apart */
	over?: PrefabOverrides
	/** The parts of the source this variant leaves out, by kind and the source's id */
	without?: Partial<Record<string, number[]>>
}

/**
 * A prefab inside a prefab: which, where its middle is from the outer one's (turned and sized), and what this
 * placement of it overrides and leaves out, as a variant would
 *
 * @beta
 */
export interface NestedPrefab {
	/** Its own id in the outer prefab: what the ids of its parts are made from (`nestedPartId`) */
	id: number
	/** The name of the prefab placed inside the outer one */
	prefab: string
	/** Where the nested prefab's middle is from the outer one's, along x, in cells */
	x: number
	/** Where the nested prefab's middle is from the outer one's, along z, in cells */
	z: number
	/** Radians, the way facings turn */
	turn?: number
	/** How big the nested prefab is placed; 1 when left out */
	scale?: number
	/** Fields of the nested prefab's parts this placement sets apart */
	over?: PrefabOverrides
	/** The nested prefab's parts this placement leaves out */
	without?: Partial<Record<string, number[]>>
}

/**
 * The ground a prefab brings: a rectangle of cells around its parts, its corner at `x, z` from the prefab's middle;
 * the heights of its corners against the height at the middle, and each cell's level, ramp, water, tile (by id: a
 * map's tileset is its own), the game's layers and the pathing. Placed, the heights are eased into the ground around
 * over `falloff` cells
 *
 * @beta
 */
export interface PrefabGround {
	/** Where the ground rectangle's corner is from the prefab's middle, along x, in cells */
	x: number
	/** Where the ground rectangle's corner is from the prefab's middle, along z, in cells */
	z: number
	/** The rectangle's width, in cells */
	width: number
	/** The rectangle's depth, in cells */
	depth: number
	/** `(width + 1) × (depth + 1)` corners, row by row, against the middle's height */
	heights: number[]
	/** The level of each cell, row by row */
	levels: number[]
	/** The ramp of each cell, row by row */
	ramps: number[]
	/** The water of each cell, row by row */
	water: number[]
	/** Tile ids per cell, '' for none */
	tiles: string[]
	/** The game's layers of cells by layer id, each one number per cell */
	cells?: Record<string, number[]>
	/** The pathing of each cell, row by row, where the prefab brings it */
	pathing?: number[]
	/** Cells over which the prefab's heights are eased into the ground around it */
	falloff: number
}

/**
 * The parts of an instance on the map, by kind as the map's data keeps them (`KeptByKind`): the prefab's own id of
 * each (as `contents` has it) to the map's
 *
 * @beta
 */
export type PrefabParts = KeptByKind<Record<number, number>>

/** Told of each part a paste of a prefab made: kept in the parts, the prefab's own id to the map's */
export const recordParts =
	(parts: PrefabParts): PasteTold =>
	(kind, from, to) => {
		let map = keptOf(parts, kind)
		if (!map) keepIn(parts, kind, (map = {}))
		map[from] = to
	}

/** A clip's lists by kind, as the file keeps them */
const clipKept = (clip: MapClip) => clip as KeptByKind<{ id: number }[]>

/**
 * A copy of an instance's parts (or a prefab's stage) put under the prefab's own ids, in place: a part it was made
 * with keeps the prefab's id of it (`parts`: the prefab's id to the map's), a part added since gets a new one past them
 *
 * @beta
 */
export function toPrefabIds(clip: MapClip, parts: PrefabParts): void {
	for (const [kind, list] of keptEntries(clipKept(clip))) {
		const map = keptOf(parts, kind) ?? {}
		const own = new Map(Object.entries(map).map(([at, mapId]) => [mapId, Number(at)]))
		let next = Object.keys(map).reduce((max, k) => Math.max(max, Number(k)), 0) + 1
		keepIn(
			clipKept(clip),
			kind,
			list.map((part) => ({ ...part, id: own.get(part.id) ?? next++ }))
		)
	}
}

/**
 * The parts of an instance (or a stage) after the prefab is written from it: each part of the file's contents, by the
 * prefab's id of it, to the map's thing it was (`parts`), or else to the next of the map's things (`ids`, by kind, in
 * the order the contents were copied from) that was no part yet
 *
 * @beta
 */
export function partsAfterWrite(contents: MapClip, parts: PrefabParts, ids: SelectionIds): PrefabParts {
	const out: PrefabParts = {}
	for (const [kind, list] of keptEntries(clipKept(contents))) {
		const own = new Map(Object.entries(keptOf(parts, kind) ?? {}).map(([at, mapId]) => [Number(at), mapId]))
		const taken = new Set(own.values())
		const left = [...(ids[kind] ?? [])].filter((id) => !taken.has(id))
		for (const part of list) recordParts(out)(kind, part.id, own.get(part.id) ?? left.shift()!)
	}
	return out
}

/**
 * An instance of a prefab on a map, as the map keeps it (`GameMap.editor`, `EditorMapData.prefabs`): the engine reads none of it;
 * its parts are the map's own things
 *
 * @beta
 */
export interface PrefabInstance {
	/** The instance's id on the map, which its parts are told from */
	id: number
	/** The prefab's name */
	prefab: string
	/** The prefab's version it was expanded from, or brought up to last */
	version: number
	/** What was expanded, as the prefab had it then: what a change of the designer's is told from */
	placed: MapClip
	/** The ids of the map things the instance placed, by kind */
	parts: PrefabParts
	/** Parts left out on purpose as it was placed (a placement's variation), by kind and the prefab's own id: never brought back by an update */
	left?: Partial<Record<string, number[]>>
	/** The ground it wrote, when the prefab brought ground: where, turned by how many quarters, and as it was then (an update writes only where the map still has it) */
	ground?: { rect: CellRect; quarters: number; placed: PrefabGround }
	/** The versions of the other prefabs it was unpacked from (a variant's source, the prefabs inside it): a newer one puts it behind */
	sources?: Record<string, number>
}

/**
 * Where an instance stands: its middle, how it is turned (radians, the way facings turn) and how big
 *
 * @beta
 */
export interface PrefabPose {
	/** The middle of the instance, in cells */
	at: Vec2
	/** How the instance is turned, in radians */
	turn: number
	/** How big the instance is, 1 being as the prefab has it */
	scale: number
}

/**
 * A prefab file as the editor reads it: nothing for what is not one (its `contents` a copy of a selection, `MapClip`)
 *
 * @internal
 */
export function readPrefabFile(data: unknown, name: string): PrefabFile | undefined {
	const given = data as Partial<PrefabFile> | undefined
	if (given?.contents?.kind !== 'v12-clip') return undefined
	return { ...given, name: given.name || name, version: given.version || 1 } as PrefabFile
}

/**
 * The parts of a copy that are a prefab's own, not those of the prefabs inside it (theirs are below zero: `nestedPartId`)
 *
 * @beta
 */
export function ownParts(clip: MapClip): MapClip {
	const out = structuredClone(clip)
	for (const [kind, list] of keptEntries(clipKept(out)))
		keepIn(
			clipKept(out),
			kind,
			list.filter((part) => part.id > 0)
		)
	return out
}

/** An empty copy */
const emptyClip = (): MapClip => ({ kind: 'v12-clip', objects: [], camps: [], regions: [], points: [], paths: [], doodads: [] })

/**
 * A copy with fields of its parts overridden and parts left out, by kind and id: what a variant or a prefab inside
 * another makes of its source
 *
 * @beta
 */
export function overridden(clip: MapClip, over: PrefabOverrides | undefined, without: Partial<Record<string, number[]>> | undefined): MapClip {
	const out = leaveOut(clip, without)
	if (!over || !Object.keys(over).length) return out === clip ? structuredClone(clip) : out
	const copy = out === clip ? structuredClone(clip) : out
	for (const [kind, list] of keptEntries(clipKept(copy))) {
		const fields = over[kind]
		if (fields)
			keepIn(
				clipKept(copy),
				kind,
				list.map((part) => (fields[part.id] ? { ...part, ...structuredClone(fields[part.id]), id: part.id } : part))
			)
	}
	return copy
}

/** Two copies as one: a part of the second whose id the first has already is given the next of the own ids */
function joined(base: MapClip, more: MapClip): MapClip {
	const out = structuredClone(base)
	for (const [kind, list] of keptEntries(clipKept(more))) {
		const have = keptOf(clipKept(out), kind) ?? []
		const taken = new Set(have.map((part) => part.id))
		let next = [...taken].reduce((max, id) => Math.max(max, id), 0) + 1
		const added = structuredClone(list).map((part) => {
			if (!taken.has(part.id)) return part
			while (taken.has(next)) next++
			return { ...part, id: next++ }
		})
		keepIn(clipKept(out), kind, [...have, ...added])
	}
	return out
}

/**
 * What a prefab is when it is placed, read from its file and the files it names: a variant's source with its
 * overrides, then the file's own parts, then each prefab inside it unpacked where it says, under ids of their own
 * (`nestedPartId`); with the versions of the others it was made of, and what is wrong (a prefab that holds itself, a
 * source or a prefab inside it that has no file: left out, and said)
 *
 * @beta
 */
export function resolvePrefab(
	file: PrefabFile,
	read: (name: string) => PrefabFile | undefined,
	within: readonly string[] = []
): { contents: MapClip; sources: Record<string, number>; problems: { rule: string; message: string }[] } {
	const path = [...within, file.name]
	const problems: { rule: string; message: string }[] = []
	const sources: Record<string, number> = {}
	let contents = emptyClip()
	/** Another prefab this one is made of, read through: nothing for one that holds itself or has no file */
	const through = (name: string, as: string): MapClip | undefined => {
		if (path.includes(name)) {
			problems.push({ rule: 'prefab-loop', message: `The prefab ${path[0]} holds itself: ${[...path, name].join(' › ')}` })
			return undefined
		}
		const other = read(name)
		if (!other) {
			problems.push({ rule: 'prefab-source-missing', message: `The prefab ${file.name} ${as} ${name}, which has no file` })
			return undefined
		}
		const resolved = resolvePrefab(other, read, path)
		problems.push(...resolved.problems.filter((problem) => !problems.some((had) => had.message === problem.message)))
		Object.assign(sources, resolved.sources, { [name]: other.version })
		return resolved.contents
	}
	if (file.variant) {
		const source = through(file.variant.of, 'is a variant of')
		if (source) contents = overridden(source, file.variant.over, file.variant.without)
	}
	contents = joined(contents, file.own ?? file.contents)
	for (const nested of file.prefabs ?? []) {
		const inner = through(nested.prefab, 'holds')
		if (!inner) continue
		const placed = transformClip(overridden(inner, nested.over, nested.without), { turn: nested.turn, scale: nested.scale })
		const out = movedClip(placed, {
			place: (at) => ({ x: fine(at.x + nested.x), z: fine(at.z + nested.z) }),
			turn: 0,
			scale: 1,
			facing: (facing) => facing,
			size: (value) => value
		})
		for (const [kind, list] of keptEntries(clipKept(out)))
			keepIn(
				clipKept(out),
				kind,
				list.map((part) => ({ ...part, id: nestedPartId(nested.id, part.id) }))
			)
		contents = joined(contents, out)
	}
	return { contents, sources, problems }
}

/**
 * The game's prefab files as the editor works with them: each variant and each prefab with prefabs inside read
 * through (`resolvePrefab`), its `contents` what it places and `own` what its file holds
 *
 * @beta
 */
export function resolvePrefabs(files: ReadonlyMap<string, PrefabFile>): Map<string, PrefabFile> {
	const read = (name: string) => files.get(name)
	const out = new Map<string, PrefabFile>()
	for (const [name, file] of files) {
		const { own, sources: _, ...plain } = file
		if (!file.variant && !file.prefabs?.length) {
			out.set(name, own ? { ...plain, contents: own } : plain)
			continue
		}
		const resolved = resolvePrefab(file, read)
		out.set(name, {
			...plain,
			own: own ?? file.contents,
			contents: resolved.contents,
			...(Object.keys(resolved.sources).length && { sources: resolved.sources })
		})
	}
	return out
}

/**
 * What is wrong with the game's prefab files themselves: one that holds itself (through the prefabs inside it or a
 * variant's source), a variant of a prefab that has no file, a prefab inside another that has none
 *
 * @beta
 */
export function prefabFileProblems(files: ReadonlyMap<string, PrefabFile>): MapProblem[] {
	const out: MapProblem[] = []
	const said = new Set<string>()
	for (const file of files.values())
		for (const problem of resolvePrefab(file, (name) => files.get(name)).problems)
			if (!said.has(problem.message)) {
				said.add(problem.message)
				out.push({ message: problem.message, rule: problem.rule })
			}
	return out
}

/**
 * Whether an instance is behind its prefab: the file is at a later version, or one of the prefabs it is made of is
 *
 * @beta
 */
export function prefabBehind(instance: PrefabInstance, file: PrefabFile | undefined): boolean {
	if (!file) return false
	if (file.version > instance.version) return true
	return Object.entries(file.sources ?? {}).some(([name, version]) => version > (instance.sources?.[name] ?? 0))
}

/**
 * Whether a field of a part differs from what it was: places within `near`, other numbers within what the map rounds
 * them to (a facing kept to a hundredth, turned there and back), facings round the circle, the rest as data
 */
function differs(key: string, a: unknown, b: unknown, near: number): boolean {
	if (key === 'x' || key === 'z') return Math.abs(Number(a) - Number(b)) >= near
	if (typeof a === 'number' && typeof b === 'number') {
		const by = Math.abs(a - b)
		return (key === 'facing' || key === 'yaw' ? Math.min(by % FULL_TURN, FULL_TURN - (by % FULL_TURN)) : by) >= 0.006
	}
	return !same(a, b)
}

/**
 * The prefabs a prefab is made of, all the way down: a variant's source and theirs, the prefabs inside it and theirs
 *
 * @beta
 */
export function prefabsWithin(file: PrefabFile, read: (name: string) => PrefabFile | undefined): Set<string> {
	const out = new Set<string>()
	const walk = (of: PrefabFile) => {
		for (const name of [...(of.variant ? [of.variant.of] : []), ...(of.prefabs ?? []).map((nested) => nested.prefab)]) {
			if (out.has(name)) continue
			out.add(name)
			const next = read(name)
			if (next) walk(next)
		}
	}
	walk(file)
	return out
}

/**
 * The fields of a copy set apart from another (its source), by kind and id, what it leaves out of it and what it adds:
 * a variant's overrides, or what an instance changed of its prefab (places within a hundredth, a building's within
 * its snap to the cells)
 *
 * @beta
 */
export function overridesOf(source: MapClip, now: MapClip): { over: PrefabOverrides; without: Partial<Record<string, number[]>>; added: MapClip } {
	const over: PrefabOverrides = {}
	const without: Partial<Record<string, number[]>> = {}
	const added = emptyClip()
	const kinds = new Map<CollectionId, true>()
	for (const [kind] of [...keptEntries(clipKept(source)), ...keptEntries(clipKept(now))]) kinds.set(kind, true)
	for (const kind of kinds.keys()) {
		const was = new Map((keptOf(clipKept(source), kind) ?? []).map((part) => [part.id, part]))
		const is = keptOf(clipKept(now), kind) ?? []
		const fresh: { id: number }[] = []
		for (const part of is) {
			const before = was.get(part.id)
			if (!before) {
				fresh.push(structuredClone(part))
				continue
			}
			was.delete(part.id)
			const fields: Record<string, unknown> = {}
			const near = tolerance(part)
			for (const key of fieldsOf(part)) {
				const a = (part as Record<string, unknown>)[key]
				const b = (before as Record<string, unknown>)[key]
				if (!differs(key, a, b, near)) continue
				fields[key] = structuredClone(a)
			}
			if (Object.keys(fields).length) (over[kind] ??= {})[part.id] = fields
		}
		if (was.size) without[kind] = [...was.keys()].sort((a, b) => a - b)
		if (fresh.length) keepIn(clipKept(added), kind, fresh)
	}
	return { over, without, added }
}

/**
 * The clip turned and scaled around its origin: positions, facings, yaws, sizes and shapes, as `transformMarkers` moves them
 *
 * @beta
 */
export function transformClip(clip: MapClip, pose: { turn?: number; scale?: number }): MapClip {
	const turn = pose.turn ?? 0
	const scale = pose.scale ?? 1
	if (!turn && scale === 1) return structuredClone(clip)
	const cos = Math.cos(turn)
	const sin = Math.sin(turn)
	const moving: Moving = {
		place: (at) => {
			const x = at.x * scale
			const z = at.z * scale
			return { x: fine(x * cos + z * sin), z: fine(-x * sin + z * cos) }
		},
		turn,
		scale,
		facing: (facing) => (((facing + turn) % FULL_TURN) + FULL_TURN) % FULL_TURN,
		size: fine
	}
	return movedClip(clip, moving)
}

/** A copy of a clip with every thing moved as said, each kind as its collection moves it */
function movedClip(clip: MapClip, moving: Moving): MapClip {
	const out = structuredClone(clip)
	for (const [kind, list] of keptEntries(clipKept(out))) {
		const shape = collectionShape(kind)
		keepIn(
			clipKept(out),
			kind,
			list.map((item) => ({ ...item, ...shape.moved(item, moving) }))
		)
	}
	return out
}

/** Whether two values say the same, as data */
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b)

/** Whether two places are the same to a hundredth */
const samePlace = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < 0.011 && Math.abs(a.z - b.z) < 0.011

/**
 * Prefabs on the map: instances placed, read off their parts, brought up to the prefab's new version, reverted,
 * applied back to the prefab, unpacked. See the note at the top of the file. Made with the document, how each kind is
 * written, many things at once (what a prefab is put down and taken up with) and the areas its parts are of
 *
 * @beta
 */
export class PrefabsArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument,
		private readonly writerOf: (kind: CollectionId) => CollectionWriter,
		private readonly batch: BatchArea,
		private readonly objects: ObjectsArea,
		private readonly markers: MarkersArea,
		private readonly things: ThingsArea
	) {}

	/** The instances of prefabs on the map, as the map keeps them */
	prefabInstances(): PrefabInstance[] {
		return editorDataOf(this.doc.map).prefabs ?? []
	}

	/** The instance of that id, or `undefined` when the map has none */
	prefabInstance(id: number): PrefabInstance | undefined {
		return this.prefabInstances().find((instance) => instance.id === id)
	}

	/** The instances of one prefab, by its name */
	prefabInstancesOf(name: string): PrefabInstance[] {
		return this.prefabInstances().filter((instance) => instance.prefab === name)
	}

	/** The instances of a prefab told its new name, as one step: for a prefab renamed */
	renamePrefabInstances(from: string, to: string): void {
		if (!this.prefabInstancesOf(from).length) return
		this.doc.run(`Rename the prefab ${from} to ${to}`, () => {
			for (const instance of this.prefabInstancesOf(from)) this.doc.history.touch('prefabs', instance.id, instance)
			writeEditorData(
				this.doc.map,
				'prefabs',
				this.prefabInstances().map((instance) => (instance.prefab === from ? { ...instance, prefab: to } : instance))
			)
			this.doc.changed()
		})
	}

	/** The instance a thing of the map is a part of, if any */
	instanceOf(target: Named): PrefabInstance | undefined {
		const kind = kindOf(target)
		const id = idOf(target)
		for (const instance of this.prefabInstances()) {
			const map = keptOf(instance.parts, kind)
			if (map && Object.values(map).includes(id)) return instance
		}
		return undefined
	}

	/** The parts of an instance that are on the map, by kind: what selects it, moves it, deletes it */
	instanceParts(instance: PrefabInstance): SelectionIds {
		const out: SelectionIds = {}
		for (const [kind, map] of keptEntries(instance.parts)) {
			const collection = this.doc.collections.get(kind)
			const present = Object.values(map).filter((id) => !!this.doc.collections.find(this.doc.map, collection, id))
			if (present.length) out[kind] = present
		}
		return out
	}

	/** How many of an instance's parts are on the map, and how many it was made of */
	instanceCount(instance: PrefabInstance): { present: number; placed: number } {
		const present = byCollectionEntries(this.instanceParts(instance)).reduce((sum, [, ids]) => sum + [...ids].length, 0)
		const left = Object.values(instance.left ?? {}).reduce((sum, ids) => sum + (ids?.length ?? 0), 0)
		return { present, placed: clipCount(instance.placed) - left }
	}

	/**
	 * Where an instance stands, read off its parts: how the parts' places were (around the origin) fit where they are
	 * now, as one turn and one size (a best fit over all of them, so one part moved or turned by hand does not turn the
	 * instance); for an instance of one part, how that part is turned and sized against how it was placed. The
	 * buildings are read for the place only when nothing else is there: each is snapped to its cells, by up to half a cell
	 */
	prefabPose(instance: PrefabInstance, precise = false): PrefabPose {
		const { placed, parts } = instance
		const pairs: { was: Vec2; now: Vec2; turn?: number; scale?: number; snapped: boolean }[] = []
		// what stands at one place: a region's shape and a path's line say nothing of a turn
		for (const [kind, list] of keptEntries(clipKept(placed))) {
			const collection = this.doc.collections.get(kind)
			const map = keptOf(parts, kind)
			if (!collection.stands || !map) continue
			for (const was of list) {
				const now = map[was.id] !== undefined ? this.doc.collections.find(this.doc.map, collection, map[was.id]) : undefined
				const wasAt = collection.placeOf(was)
				const nowAt = now && collection.placeOf(now)
				if (!wasAt || !nowAt) continue
				const wasFacing = collection.facingOf?.(was)
				const nowFacing = now && collection.facingOf?.(now)
				const wasSize = collection.sizeOf?.(was)
				const nowSize = now && collection.sizeOf?.(now)
				pairs.push({
					was: wasAt,
					now: nowAt,
					...(wasFacing !== undefined && nowFacing !== undefined && { turn: nowFacing - wasFacing }),
					...(wasSize !== undefined && nowSize !== undefined && { scale: wasSize ? nowSize / wasSize : 1 }),
					// a building is snapped to its cells
					snapped: kind === 'objects'
				})
			}
		}
		if (!pairs.length) return { at: { x: this.doc.map.width / 2, z: this.doc.map.depth / 2 }, turn: 0, scale: 1 }
		const exact = pairs.filter((pair) => !pair.snapped)
		const read = exact.length >= 2 ? exact : pairs
		// the middles, of where the parts were and where they are
		const mean = (points: Vec2[]) => ({
			x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
			z: points.reduce((sum, p) => sum + p.z, 0) / points.length
		})
		const wasMid = mean(read.map((pair) => pair.was))
		const nowMid = mean(read.map((pair) => pair.now))
		let turn: number
		let scale: number
		// the one turn and size that take the places as they were to the places as they are, as near as can be
		let dot = 0
		let cross = 0
		let wasSq = 0
		let nowSq = 0
		for (const { was, now } of read) {
			const wx = was.x - wasMid.x
			const wz = was.z - wasMid.z
			const nx = now.x - nowMid.x
			const nz = now.z - nowMid.z
			// the way facings turn: a quarter takes what was ahead (+z) to the right (+x), so x' = x cos + z sin, z' = -x sin + z cos
			dot += wx * nx + wz * nz
			cross += wz * nx - wx * nz
			wasSq += wx * wx + wz * wz
			nowSq += nx * nx + nz * nz
		}
		if (read.length >= 2 && wasSq > 0.01) {
			turn = Math.atan2(cross, dot)
			scale = Math.sqrt(nowSq / wasSq)
		} else {
			// one part, or all at one place: how it is turned and sized itself
			const one = pairs.find((pair) => pair.turn !== undefined) ?? pairs[0]
			turn = one.turn ?? 0
			scale = one.scale ?? 1
		}
		turn = ((turn % FULL_TURN) + FULL_TURN) % FULL_TURN
		if (Math.abs(turn) < 1e-9 || Math.abs(turn - FULL_TURN) < 1e-9) turn = 0
		scale = scale > 0 && Number.isFinite(scale) ? fine(scale) : 1
		if (Math.abs(scale - 1) < 0.005) scale = 1
		// the middle: where the origin ends up
		const cos = Math.cos(turn)
		const sin = Math.sin(turn)
		const wx = wasMid.x * scale
		const wz = wasMid.z * scale
		const at = { x: nowMid.x - (wx * cos + wz * sin), z: nowMid.z - (-wx * sin + wz * cos) }
		// to a hundredth, as it is shown; exact, for reading the parts back into the prefab's frame
		return precise ? { at, turn, scale } : { at: { x: fine(at.x), z: fine(at.z) }, turn: fine(turn), scale }
	}

	/**
	 * A prefab put down with its middle at a point, turned and sized as said, as one step: its parts on the map, and
	 * the instance recorded. Nothing when none of it fits there
	 */
	placePrefab(
		file: PrefabFile,
		at: Vec2,
		pose: { turn?: number; scale?: number; without?: Partial<Record<string, number[]>> } = {}
	): PrefabInstance | null {
		const contents = transformClip(leaveOut(file.contents, pose.without), pose)
		const parts: PrefabParts = {}
		let instance: PrefabInstance | null = null
		this.doc.run(`Put down the prefab ${file.name}`, () => {
			// the ground first, so that the parts land on it
			const ground = file.ground && this.writeGround(file.ground, at, pose.turn ?? 0, pose.scale ?? 1)
			this.batch.paste(contents, at, recordParts(parts))
			if (!Object.keys(parts).length) return
			instance = { id: this.nextInstanceId(), prefab: file.name, version: file.version, placed: structuredClone(file.contents), parts }
			if (file.sources) instance.sources = { ...file.sources }
			const left = Object.fromEntries(Object.entries(pose.without ?? {}).filter(([, ids]) => ids?.length))
			if (Object.keys(left).length) instance.left = left
			if (ground) instance.ground = ground
			this.doc.history.touch('prefabs', instance.id, undefined)
			writeEditorData(this.doc.map, 'prefabs', [...this.prefabInstances(), instance])
			this.doc.changed()
		})
		return instance
	}

	/**
	 * A prefab inside another put down as it says, around the outer one's middle, as an instance of its own whose
	 * overrides are the designer's changes to it (so that writing the outer one gives them again): on a prefab's stage
	 */
	placeNested(file: PrefabFile, nested: NestedPrefab, middle: Vec2): PrefabInstance | null {
		const pose = { turn: nested.turn ?? 0, scale: nested.scale ?? 1 }
		const contents = transformClip(overridden(file.contents, nested.over, nested.without), pose)
		const parts: PrefabParts = {}
		let instance: PrefabInstance | null = null
		this.doc.run(`Put down the prefab ${file.name}`, () => {
			this.batch.paste(contents, { x: middle.x + nested.x, z: middle.z + nested.z }, recordParts(parts))
			if (!Object.keys(parts).length) return
			instance = { id: this.nextInstanceId(), prefab: file.name, version: file.version, placed: structuredClone(file.contents), parts }
			if (file.sources) instance.sources = { ...file.sources }
			const left = Object.fromEntries(Object.entries(nested.without ?? {}).filter(([, ids]) => ids?.length))
			if (Object.keys(left).length) instance.left = left
			this.doc.history.touch('prefabs', instance.id, undefined)
			writeEditorData(this.doc.map, 'prefabs', [...this.prefabInstances(), instance])
			this.doc.changed()
		})
		return instance
	}

	/**
	 * An instance as a prefab inside another, around the other's middle: where it stands, how it is turned and sized,
	 * and what was changed of it here (its overrides, and the parts it lacks)
	 */
	nestedOf(instance: PrefabInstance, id: number, middle: Vec2): NestedPrefab {
		const pose = this.prefabPose(instance, true)
		const { over, without } = overridesOf(instance.placed, this.applyPrefab(instance))
		return {
			id,
			prefab: instance.prefab,
			x: fine(pose.at.x - middle.x),
			z: fine(pose.at.z - middle.z),
			...(pose.turn && { turn: Number(pose.turn.toFixed(6)) }),
			...(pose.scale !== 1 && { scale: pose.scale }),
			...(Object.keys(over).length && { over }),
			...(Object.keys(without).length && { without })
		}
	}

	/** The instances every part of which (on the map) is among the ids given */
	wholeInstances(ids: SelectionIds): PrefabInstance[] {
		const chosen = new Map(byCollectionEntries(ids).map(([kind, of]) => [kind, new Set(of)]))
		return this.prefabInstances().filter((instance) => {
			const parts = byCollectionEntries(this.instanceParts(instance))
			return parts.length > 0 && parts.every(([kind, of]) => [...of].every((id) => chosen.get(kind)?.has(id)))
		})
	}

	private nextInstanceId(): number {
		return this.prefabInstances().reduce((max, instance) => Math.max(max, instance.id), 0) + 1
	}

	/**
	 * The instance brought to the prefab's version: part by part and field by field, what the designer changed since
	 * it was placed stays (an override), the rest follows the prefab; a part the designer deleted stays deleted, a part
	 * new to the prefab is added, a part the prefab dropped goes unless it was changed. With `overrides: false` the
	 * instance is made anew from the prefab as it is now, where it stands (Revert). One step
	 */
	updatePrefab(instance: PrefabInstance, file: PrefabFile, options: { overrides?: boolean } = {}): void {
		const keep = options.overrides !== false
		const pose = this.prefabPose(instance)
		const name = keep ? `Update the prefab ${file.name}` : `Revert the prefab ${file.name}`
		this.doc.run(name, () => {
			if (!keep) {
				// made anew where it stood, its ground written whole
				this.removeInstanceParts(instance)
				const fresh = this.placePrefabAs(file, pose, instance.id, instance.left)
				const ground = file.ground && this.writeGround(file.ground, pose.at, pose.turn, pose.scale)
				this.replaceInstance(instance.id, { ...fresh, ...(instance.left && { left: instance.left }), ...(ground && { ground }) })
				return
			}
			// the ground: written again where the map still has what the instance wrote, kept where a hand changed it since
			const ground = file.ground ? this.writeGround(file.ground, pose.at, pose.turn, pose.scale, instance.ground) : undefined
			const base = transformClipAt(instance.placed, pose)
			const theirs = transformClipAt(file.contents, pose)
			// what is new to the prefab is pasted where the instance stands: turned and sized, around the origin
			const local = transformClip(file.contents, pose)
			const parts: PrefabParts = {}
			const added: MapClip = { kind: 'v12-clip', objects: [], camps: [], regions: [], points: [], paths: [], doodads: [] }
			// every kind the instance has parts of or the prefab has now, the editor's own kinds first
			const kinds: ByCollection<true> = {}
			for (const [kind] of [...keptEntries(instance.parts), ...keptEntries(clipKept(theirs))]) kinds[kind] = true
			for (const [id] of byCollectionEntries(kinds)) {
				const collection = this.doc.collections.get(id)
				const map = keptOf(instance.parts, id) ?? {}
				const baseBy = new Map((keptOf(clipKept(base), id) ?? []).map((part) => [part.id, part]))
				const theirBy = new Map((keptOf(clipKept(theirs), id) ?? []).map((part) => [part.id, part]))
				for (const [local, mapId] of Object.entries(map).map(([k, v]) => [Number(k), v] as const)) {
					const mine = this.doc.collections.find(this.doc.map, collection, mapId)
					const was = baseBy.get(local)
					const their = theirBy.get(local)
					// deleted by the designer: stays so
					if (!mine) continue
					if (!their) {
						// dropped from the prefab: goes, unless the designer changed it, which keeps it as a plain thing
						if (was && changedSince(mine, was)) continue
						this.writerOf(id).remove([mapId])
						continue
					}
					this.writeMerged(id, mapId, merged(mine, was, their), mine)
					recordParts(parts)(id, local, mapId)
				}
				// new to the prefab: added; what was left out on purpose stays out
				const localBy = new Map((keptOf(clipKept(local), id) ?? []).map((part) => [part.id, part]))
				const leftOut = instance.left?.[id] ?? []
				const fresh = [...theirBy.keys()].filter((part) => !(part in map) && !leftOut.includes(part)).map((part) => localBy.get(part)!)
				if (fresh.length) keepIn(clipKept(added), id, [...(keptOf(clipKept(added), id) ?? []), ...fresh])
			}
			if (clipCount(added)) {
				this.batch.paste(added, pose.at, recordParts(parts))
			}
			const { sources: _, ...rest } = instance
			this.replaceInstance(instance.id, {
				...rest,
				version: file.version,
				placed: structuredClone(file.contents),
				parts,
				...(ground && { ground }),
				...(file.sources && { sources: { ...file.sources } })
			})
		})
	}

	/**
	 * A part of an instance written as the merge of an update says it now is (`merged`), inside `run`: its name the
	 * map's own. A building moves only when it went further than its snap to the cells; a camp's units and a region's
	 * shape are written as they are written by hand
	 */
	private writeMerged(kind: CollectionId, id: number, next: { id: number }, mine: { id: number }): void {
		const of = thingKindOf(kind)
		if (of !== undefined) {
			const { x, z, facing, data } = next as MapThing
			this.things.setThing(of, id, { x, z, facing, data })
			return
		}
		switch (kind) {
			case 'objects': {
				const to = next as MapObject
				const was = mine as MapObject
				if (Math.abs(to.x - was.x) >= 0.51 || Math.abs(to.z - was.z) >= 0.51) this.objects.moveObjects([{ id, x: to.x, z: to.z }])
				const object = this.objects.object(id)
				if (!object) return
				const { x: _, z: __, id: ___, name: ____, ...rest } = to
				this.doc.history.touch('objects', id, object)
				Object.assign(object, structuredClone(rest))
				return
			}
			case 'camps': {
				const to = next as MapCamp
				const camp = this.objects.camp(id)
				if (!camp) return
				if (!samePlace(to, camp)) this.objects.moveCamp(id, to)
				if (!same(to.units, camp.units)) this.objects.setCampUnits(id, [...to.units])
				const { x: _, z: __, id: ___, name: ____, units: _____, ...rest } = to
				this.doc.history.touch('camps', id, camp)
				Object.assign(camp, structuredClone(rest))
				return
			}
			case 'regions': {
				const to = next as MapRegion
				const region = this.markers.region(id)
				if (!region) return
				if (!same(to.shape, region.shape)) this.markers.setRegionShape(id, to.shape)
				const { id: _, name: __, shape: ___, ...rest } = to
				this.doc.history.touch('regions', id, region)
				Object.assign(region, structuredClone(rest))
				return
			}
			case 'points': {
				const to = next as MapPoint
				this.markers.setPoint(id, { x: to.x, z: to.z, facing: to.facing, ...(to.color && { color: to.color }) })
				return
			}
			case 'paths': {
				const to = next as MapPath
				this.markers.setPath(id, {
					points: to.points,
					width: to.width,
					paint: to.paint,
					keepClear: to.keepClear,
					color: to.color,
					profile: to.profile
				})
				return
			}
		}
		// doodads, lights, effects: everything but the id and the name
		const { id: _, name: __, ...rest } = next as { id: number; name?: string }
		this.writerOf(kind).set(id, rest)
	}

	/**
	 * The ground under a selection, as a prefab brings it: the rectangle around the things (their footprints), `margin`
	 * cells wider, against the middle of the things (where `copy` puts the origin)
	 */
	copyGround(ids: SelectionIds, margin = 2, falloff = 3): PrefabGround | undefined {
		const { map } = this.doc
		const places = this.reachesOf(ids)
		if (!places.length) return undefined
		const middle = { x: places.reduce((sum, p) => sum + p.x, 0) / places.length, z: places.reduce((sum, p) => sum + p.z, 0) / places.length }
		let minX = Infinity
		let minZ = Infinity
		let maxX = -Infinity
		let maxZ = -Infinity
		for (const p of places) {
			minX = Math.min(minX, p.x - p.r)
			minZ = Math.min(minZ, p.z - p.r)
			maxX = Math.max(maxX, p.x + p.r)
			maxZ = Math.max(maxZ, p.z + p.r)
		}
		const x0 = Math.max(0, Math.floor(minX) - margin)
		const z0 = Math.max(0, Math.floor(minZ) - margin)
		const x1 = Math.min(map.width, Math.ceil(maxX) + margin)
		const z1 = Math.min(map.depth, Math.ceil(maxZ) + margin)
		const width = x1 - x0
		const depth = z1 - z0
		if (width <= 0 || depth <= 0) return undefined
		const vx = map.width + 1
		const mx = Math.min(Math.max(Math.round(middle.x), 0), map.width)
		const mz = Math.min(Math.max(Math.round(middle.z), 0), map.depth)
		const base = map.ground[mz * vx + mx]
		const heights: number[] = []
		for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) heights.push(fine(map.ground[iz * vx + ix] - base))
		const cell = (layer: ArrayLike<number> | undefined) => {
			const out: number[] = []
			for (let cz = z0; cz < z1; cz++) for (let cx = x0; cx < x1; cx++) out.push(layer ? layer[cz * map.width + cx] : 0)
			return out
		}
		const ground: PrefabGround = {
			x: fine(x0 - middle.x),
			z: fine(z0 - middle.z),
			width,
			depth,
			heights,
			levels: cell(map.levels),
			ramps: cell(map.ramps),
			water: cell(map.water),
			tiles: cell(map.tiles).map((index) => (index > 0 ? (map.tileset[index - 1] ?? '') : '')),
			falloff
		}
		if (map.cells && Object.keys(map.cells).length)
			ground.cells = Object.fromEntries(Object.entries(map.cells).map(([id, layer]) => [id, cell(layer)]))
		if (map.pathing) ground.pathing = cell(map.pathing)
		return ground
	}

	/** Where the things of a selection are, with how far each reaches: a building its footprint's half, the rest half a cell */
	private reachesOf(ids: SelectionIds): { x: number; z: number; r: number }[] {
		const out: { x: number; z: number; r: number }[] = []
		for (const [kind, of] of byCollectionEntries(ids)) {
			const collection = this.doc.collections.get(kind)
			const wanted = new Set(of)
			for (const item of collection.list(this.doc.map)) {
				if (!wanted.has(item.id)) continue
				// a path covers half a cell round each of its points; the rest, what each says round its place
				if (collection.placesOf) for (const at of collection.placesOf(item)) out.push({ x: at.x, z: at.z, r: 0.5 })
				else {
					const at = collection.placeOf(item)
					if (at) out.push({ x: at.x, z: at.z, r: collection.extent?.(item) ?? 0.5 })
				}
			}
		}
		return out
	}

	/**
	 * A prefab's ground written at a place: turned by whole quarters (the nearest, a grid turns no other way), at size 1
	 * (a sized placement leaves the ground as it is: said so by the return), the heights set against the height at the
	 * place and eased into the ground around over the falloff; levels, ramps, water, paint, the game's layers and the
	 * pathing set cell by cell. With `was` (what this instance wrote before), a cell changed by hand since is left alone.
	 * Inside `run`. Returns what was written, for the instance
	 */
	private writeGround(
		ground: PrefabGround,
		at: Vec2,
		turn: number,
		scale: number,
		was?: PrefabInstance['ground']
	): PrefabInstance['ground'] | undefined {
		if (Math.abs(scale - 1) > 0.01) return undefined
		const { map } = this.doc
		const quarters = ((Math.round(turn / (Math.PI / 2)) % 4) + 4) % 4
		const turned = turnGround(ground, quarters)
		const x0 = Math.round(at.x + turned.x)
		const z0 = Math.round(at.z + turned.z)
		const rect: CellRect = { x: x0, z: z0, width: turned.width, depth: turned.depth }
		const vx = map.width + 1
		const mx = Math.min(Math.max(Math.round(at.x), 0), map.width)
		const mz = Math.min(Math.max(Math.round(at.z), 0), map.depth)
		const base = map.ground[mz * vx + mx]
		// what the instance wrote before, turned as it was: a cell is the prefab's still where the map has that
		const before = was && turnGround(was.placed, was.quarters)
		const same = (a: number, b: number) => Math.abs(a - b) < 0.011
		const on = (x: number, z: number) => x >= 0 && z >= 0 && x < map.width && z < map.depth
		const keptBefore = (cx: number, cz: number, read: (g: PrefabGround, i: number) => number, now: number): boolean => {
			if (!before || !was) return false
			const ix = cx - was.rect.x
			const iz = cz - was.rect.z
			if (ix < 0 || iz < 0 || ix >= was.rect.width || iz >= was.rect.depth) return false
			return !same(read(before, iz * was.rect.width + ix), now)
		}
		this.doc.history.layer('ground')
		for (let iz = 0; iz <= turned.depth; iz++)
			for (let ix = 0; ix <= turned.width; ix++) {
				const x = x0 + ix
				const z = z0 + iz
				if (x < 0 || z < 0 || x > map.width || z > map.depth) continue
				const v = z * vx + x
				const wanted = base + turned.heights[iz * (turned.width + 1) + ix]
				// eased into the ground around: whole in the middle, the ground's own at the rim
				const edge = Math.min(ix, iz, turned.width - ix, turned.depth - iz)
				const t = ground.falloff > 0 ? smoothstep(0, 1, edge / ground.falloff) : 1
				if (before && was) {
					const wx = x - was.rect.x
					const wz = z - was.rect.z
					if (wx >= 0 && wz >= 0 && wx <= was.rect.width && wz <= was.rect.depth) {
						const wrote = map.ground[mz * vx + mx] + before.heights[wz * (was.rect.width + 1) + wx]
						// changed by hand since: left alone
						if (!same(map.ground[v], wrote) && edge >= ground.falloff) continue
					}
				}
				map.ground[v] = fine(map.ground[v] + (wanted - map.ground[v]) * t)
			}
		const layers: [LayerName, number[] | undefined, (g: PrefabGround, i: number) => number][] = [
			['levels', turned.levels, (g, i) => g.levels[i]],
			['ramps', turned.ramps, (g, i) => g.ramps[i]],
			['water', turned.water, (g, i) => g.water[i]],
			['pathing', turned.pathing, (g, i) => g.pathing?.[i] ?? 0]
		]
		for (const [id, values] of Object.entries(turned.cells ?? {})) layers.push([`cells:${id}`, values, (g, i) => g.cells?.[id]?.[i] ?? 0])
		for (const [name, values, read] of layers) {
			if (!values) continue
			this.doc.history.layer(name)
			const layer = mapLayer(map, name)
			for (let iz = 0; iz < turned.depth; iz++)
				for (let ix = 0; ix < turned.width; ix++) {
					const x = x0 + ix
					const z = z0 + iz
					if (!on(x, z)) continue
					const c = z * map.width + x
					if (keptBefore(x, z, read, layer[c])) continue
					layer[c] = values[iz * turned.width + ix]
				}
		}
		// the paint, by tile id: what this map's tileset has of it
		this.doc.history.layer('tiles')
		for (let iz = 0; iz < turned.depth; iz++)
			for (let ix = 0; ix < turned.width; ix++) {
				const x = x0 + ix
				const z = z0 + iz
				if (!on(x, z)) continue
				const c = z * map.width + x
				const id = turned.tiles[iz * turned.width + ix]
				if (before && was) {
					const wx = x - was.rect.x
					const wz = z - was.rect.z
					if (wx >= 0 && wz >= 0 && wx < was.rect.width && wz < was.rect.depth) {
						const wroteId = before.tiles[wz * was.rect.width + wx]
						const wrote = wroteId ? map.tileset.indexOf(wroteId) + 1 : 0
						if (map.tiles[c] !== wrote) continue
					}
				}
				const index = id ? map.tileset.indexOf(id) + 1 : 0
				map.tiles[c] = index > 0 ? index : 0
			}
		// water lies on low ground alone, as the ground pass keeps it
		for (let iz = 0; iz < turned.depth; iz++)
			for (let ix = 0; ix < turned.width; ix++) {
				const x = x0 + ix
				const z = z0 + iz
				if (on(x, z) && map.levels[z * map.width + x] > 0) map.water[z * map.width + x] = WATER_NONE
			}
		this.doc.groundChanged({ x: Math.max(0, x0 - 1), z: Math.max(0, z0 - 1), width: turned.width + 2, depth: turned.depth + 2 })
		return { rect, quarters, placed: structuredClone(ground) }
	}

	/**
	 * Instances of a prefab made instances of another (Replace with, FB4): each is placed anew from the other's file
	 * where it stands, turned and sized as it was, under the same instance id; what was changed of it is dropped. One
	 * step to undo. How many were
	 *
	 * @beta
	 */
	replacePrefabInstances(ids: Iterable<number>, file: PrefabFile): number {
		const wanted = new Set(ids)
		const instances = this.prefabInstances().filter((instance) => wanted.has(instance.id) && instance.prefab !== file.name)
		if (!instances.length) return 0
		this.doc.run(`Replace ${instances.length === 1 ? 'a prefab' : `${instances.length} prefabs`} with ${file.name}`, () => {
			for (const instance of instances) {
				const pose = this.prefabPose(instance)
				this.removeInstanceParts(instance)
				this.replaceInstance(instance.id, this.placePrefabAs(file, pose, instance.id))
			}
		})
		return instances.length
	}

	/** A prefab placed as an instance of a given id, where a pose says, with no step of its own: inside `run` */
	private placePrefabAs(file: PrefabFile, pose: PrefabPose, id: number, left?: Partial<Record<string, number[]>>): PrefabInstance {
		const contents = transformClip(leaveOut(file.contents, left), pose)
		const parts: PrefabParts = {}
		this.batch.paste(contents, pose.at, recordParts(parts))
		return {
			id,
			prefab: file.name,
			version: file.version,
			placed: structuredClone(file.contents),
			parts,
			...(file.sources && { sources: { ...file.sources } })
		}
	}

	private removeInstanceParts(instance: PrefabInstance): void {
		this.batch.removeSelected(this.instanceParts(instance))
	}

	/** An instance made what is given in its place, or taken away with nothing */
	private replaceInstance(id: number, next: PrefabInstance | null): void {
		const instances = this.prefabInstances()
		this.doc.history.touch(
			'prefabs',
			id,
			instances.find((instance) => instance.id === id)
		)
		const kept = next ? instances.map((instance) => (instance.id === id ? next : instance)) : instances.filter((instance) => instance.id !== id)
		// one that was not there yet comes after the rest
		if (next && !instances.some((instance) => instance.id === id)) kept.push(next)
		writeEditorData(this.doc.map, 'prefabs', kept)
		this.doc.changed()
	}

	/**
	 * The prefab as the instance has it now: its parts as they stand, around their middle and turned back as the
	 * instance is turned, each under the prefab's own id of it (a part added since gets a new one). What Apply writes
	 * to the file; the instance is then of that version (`replaceInstance` with the file is the caller's)
	 */
	applyPrefab(instance: PrefabInstance): MapClip {
		const pose = this.prefabPose(instance, true)
		const ids = this.instanceParts(instance)
		// around where the instance's middle is, so that what was not changed is where the prefab has it
		const copied = this.batch.copied(ids, pose.at).clip
		// turned and sized back to the prefab's own frame
		const local = transformClip(copied, { turn: -pose.turn, scale: 1 / pose.scale })
		// under the prefab's own ids: the map's id of each part back to the prefab's (one added since gets a new one)
		toPrefabIds(local, instance.parts)
		return local
	}

	/** The ground under the instance as it stands, for Apply, where the prefab brought ground: the same rectangle, read again */
	groundForApply(instance: PrefabInstance): PrefabGround | undefined {
		if (!instance.ground) return undefined
		const pose = this.prefabPose(instance)
		const quarters = ((Math.round(pose.turn / (Math.PI / 2)) % 4) + 4) % 4
		const ids = this.instanceParts(instance)
		const fresh = this.copyGround(ids, 0, instance.ground.placed.falloff)
		if (!fresh) return undefined
		// turned back to the prefab's own frame
		return turnGround(fresh, (4 - quarters) % 4)
	}

	/** The instance after Apply: of the file's version, its parts under the prefab's ids as `applyPrefab` gave them */
	appliedPrefab(instance: PrefabInstance, file: PrefabFile): void {
		// the parts map, from the file's contents (whose ids `applyPrefab` chose) back to what is on the map, in order
		const parts = partsAfterWrite(file.contents, instance.parts, this.instanceParts(instance))
		this.doc.run(`Apply the prefab ${file.name}`, () => {
			const { sources: _, ...rest } = instance
			this.replaceInstance(instance.id, {
				...rest,
				version: file.version,
				placed: structuredClone(file.contents),
				parts,
				...(file.sources && { sources: { ...file.sources } })
			})
		})
	}

	/** The instance forgotten: its parts stay on the map as plain things. One step */
	unpackPrefab(instance: PrefabInstance): void {
		this.doc.run(`Unpack the prefab ${instance.prefab}`, () => this.replaceInstance(instance.id, null))
	}

	/** What is wrong with the instances: a prefab there is no file of, one behind the file's version, parts gone */
	prefabProblems(files: ReadonlyMap<string, PrefabFile>): MapProblem[] {
		const problems: MapProblem[] = []
		for (const instance of this.prefabInstances()) {
			const file = files.get(instance.prefab)
			const { present, placed } = this.instanceCount(instance)
			const at = this.prefabPose(instance).at
			const about = firstPart(this, instance)
			if (!file)
				problems.push({
					message: `The prefab ${instance.prefab} has no file: its instance here can be unpacked, or the file brought back`,
					at,
					rule: 'prefab-missing',
					about
				})
			else if (prefabBehind(instance, file))
				problems.push({
					message:
						instance.version < file.version
							? `An instance of the prefab ${instance.prefab} is behind it (version ${instance.version}, the prefab is at ${file.version}): Update it in the Inspector`
							: `An instance of the prefab ${instance.prefab} is behind it (a prefab it is made of changed): Update it in the Inspector`,
					at,
					rule: 'prefab-behind',
					about
				})
			if (!present)
				problems.push({
					message: `An instance of the prefab ${instance.prefab} has none of its parts left: unpack it`,
					at,
					rule: 'prefab-empty',
					about
				})
			else if (present < placed)
				problems.push({
					message: `An instance of the prefab ${instance.prefab} has ${placed - present} of its ${placed} parts gone`,
					at,
					rule: 'prefab-parts-gone',
					about
				})
		}
		return problems
	}
}

/** A prefab's ground turned by whole quarters: the rectangle and every layer in it, the way facings turn (a quarter takes +z to +x) */
export function turnGround(ground: PrefabGround, quarters: number): PrefabGround {
	let out = ground
	for (let i = 0; i < ((quarters % 4) + 4) % 4; i++) out = quarterGround(out)
	return out
}

/** The ground turned by one quarter: what was at (x, z) from the middle is at (z, -x) */
function quarterGround(g: PrefabGround): PrefabGround {
	const { width, depth } = g
	// the rectangle's corner, turned: its far corner along z comes to the near corner along x
	const x = g.z
	const z = -(g.x + width)
	const cells = (values: number[] | undefined): number[] | undefined => {
		if (!values) return undefined
		const out = new Array<number>(width * depth)
		for (let cz = 0; cz < depth; cz++) for (let cx = 0; cx < width; cx++) out[(width - 1 - cx) * depth + cz] = values[cz * width + cx]
		return out
	}
	const corners = new Array<number>((width + 1) * (depth + 1))
	for (let iz = 0; iz <= depth; iz++) for (let ix = 0; ix <= width; ix++) corners[(width - ix) * (depth + 1) + iz] = g.heights[iz * (width + 1) + ix]
	const tiles = new Array<string>(width * depth)
	for (let cz = 0; cz < depth; cz++) for (let cx = 0; cx < width; cx++) tiles[(width - 1 - cx) * depth + cz] = g.tiles[cz * width + cx]
	return {
		x,
		z,
		width: depth,
		depth: width,
		heights: corners,
		levels: cells(g.levels)!,
		ramps: cells(g.ramps)!,
		water: cells(g.water)!,
		tiles,
		...(g.cells && { cells: Object.fromEntries(Object.entries(g.cells).map(([id, values]) => [id, cells(values)!])) }),
		...(g.pathing && { pathing: cells(g.pathing) }),
		falloff: g.falloff
	}
}

/** The clip without the parts named, by kind and the prefab's own id (a placement's variation) */
export function leaveOut(clip: MapClip, without: Partial<Record<string, number[]>> | undefined): MapClip {
	if (!without || !Object.values(without).some((ids) => ids?.length)) return clip
	const out = structuredClone(clip)
	for (const [kind, list] of keptEntries(clipKept(out))) {
		const ids = without[kind]
		if (ids?.length)
			keepIn(
				clipKept(out),
				kind,
				list.filter((part) => !ids.includes(part.id))
			)
	}
	return out
}

/** The clip as it lies on the map: turned, sized and moved to where the instance stands */
function transformClipAt(clip: MapClip, pose: PrefabPose): MapClip {
	return movedClip(transformClip(clip, pose), {
		place: (at) => ({ x: fine(at.x + pose.at.x), z: fine(at.z + pose.at.z) }),
		turn: 0,
		scale: 1,
		facing: (facing) => facing,
		size: (value) => value
	})
}

/** The fields of a part the merge looks at: everything but its id and name (names are the map's own, made free as it was placed) */
const fieldsOf = (part: object): string[] => Object.keys(part).filter((key) => key !== 'id' && key !== 'name')

/** How far a part may stand from where it was put and still count as unmoved: a building is snapped to its cells, by up to half a cell */
const tolerance = (part: object): number => ('type' in part ? 0.51 : 0.011)

/** Whether the designer changed a part since it was placed: a field differs from what was placed (places within the tolerance) */
function changedSince(mine: object, was: object): boolean {
	const near = tolerance(mine)
	for (const key of new Set([...fieldsOf(mine), ...fieldsOf(was)])) {
		const a = (mine as Record<string, unknown>)[key]
		const b = (was as Record<string, unknown>)[key]
		if (differs(key, a, b, near)) return true
	}
	return false
}

/** A part three ways: what the designer changed stays, the rest follows the prefab */
function merged<T extends { id: number }>(mine: T, was: T | undefined, their: T): T {
	if (!was) return { ...structuredClone(their), id: mine.id, ...('name' in mine && { name: (mine as { name?: string }).name }) }
	const out: Record<string, unknown> = { ...structuredClone(their) }
	const near = tolerance(mine)
	for (const key of new Set([...fieldsOf(mine), ...fieldsOf(was), ...fieldsOf(their)])) {
		const a = (mine as Record<string, unknown>)[key]
		const b = (was as Record<string, unknown>)[key]
		if (differs(key, a, b, near)) {
			if (a === undefined) delete out[key]
			else out[key] = structuredClone(a)
		}
	}
	out.id = mine.id
	if ('name' in mine) out.name = (mine as { name?: string }).name
	return out as T
}

/** The first part of an instance that is on the map, as what a problem is about */
function firstPart(editor: PrefabsArea, instance: PrefabInstance): MapProblem['about'] {
	for (const [kind, ids] of byCollectionEntries(editor.instanceParts(instance))) for (const id of ids) return named(kind, id)
	return undefined
}

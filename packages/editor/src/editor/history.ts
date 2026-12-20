import { cloneMap, errorFields, type GameMap, type MapEnvironment } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'
import { type CollectionId, named, thingKindOf } from './map/collections'
import type { PrefabInstance } from './map/prefabs'
import type { Named } from './map/types'
import { editorDataOf, type EditorMapData, targetKey, writeEditorData } from './map/editorData'
import { type LookList, PLACED_KINDS, placedList, writeLookField } from './map/placedLists'

/**
 * How an operation came to change the map: made, taken back, done again, or one being made put back
 *
 * @beta
 */
export type OperationHow = 'done' | 'undone' | 'redone' | 'cancelled'

/**
 * The layers of the ground a map keeps, see `GameMap`, and the game's layers of cells by id (`GameMap.cells`)
 *
 * @beta
 */
export type LayerName = 'ground' | 'levels' | 'ramps' | 'water' | 'tiles' | 'pathing' | `cells:${string}`
type Layer = Float32Array | Uint8Array

/** A layer of a map by its name: one of the game's layers of cells is made, empty, when the map has none yet */
export function mapLayer(map: GameMap, layer: LayerName): Layer {
	// what is kept off cells by hand: made, empty, the first time it is painted
	if (layer === 'pathing') return (map.pathing ??= new Uint8Array(map.width * map.depth))
	if (!layer.startsWith('cells:')) return map[layer as Exclude<LayerName, `cells:${string}` | 'pathing'>]
	const id = layer.slice(6)
	map.cells ??= {}
	return (map.cells[id] ??= new Uint8Array(map.width * map.depth))
}

/**
 * A rectangle of a map, in cells
 *
 * @beta
 */
export interface MapRect {
	/** The rectangle's first cell along x */
	x: number
	/** The rectangle's first cell along z */
	z: number
	/** The rectangle's width in cells (corners for the ground) */
	width: number
	/** The rectangle's depth in cells (corners for the ground) */
	depth: number
}

/**
 * A rectangle of a layer as it was and as it became. In the layer's own grid: cells, or for the ground the corners
 * of cells, of which there is one more each way
 *
 * @beta
 */
export interface LayerChange extends MapRect {
	/** The layer that changed */
	layer: LayerName
	/** The rectangle of the layer as it was before */
	before: Layer
	/** The rectangle of the layer as it became */
	after: Layer
}

/**
 * Something with an id as it was and as it became. Nothing before: it was added. Nothing after: it was taken away
 *
 * @beta
 */
export interface Patch<T> {
	/** The id of the thing the patch is of */
	id: number
	/** The thing as it was before; none when it was added */
	before?: T
	/** The thing as it became; none when it was taken away */
	after?: T
}

/**
 * A list of the map the history keeps patches of, thing by thing: a kind of thing on the map by its collection
 * (`objects`, `lights`, `kind:spawner`), the players, the cameras, and the instances of prefabs
 *
 * @beta
 */
export type PatchKind = CollectionId | 'players' | 'cameras' | 'prefabs'

/**
 * What the map says of itself that the history keeps whole, one value each: its name, its day, its bounds of play,
 * its forces, what it is for...
 *
 * @beta
 */
export type MapField = (typeof MAP_FIELDS)[number]

/**
 * What the map says of itself, kept by the history a value each (`MapField`)
 *
 * @beta
 */
export const MAP_FIELDS = [
	'name',
	'description',
	'game',
	'cliffHeight',
	'day',
	'bounds',
	'forces',
	'races',
	'randomGroups',
	'itemTables',
	'definitions',
	'author',
	'meantFor',
	'explored',
	'loading',
	'preview',
	'silence'
] as const satisfies readonly (keyof GameMap)[]

/**
 * A part of the map's look the history keeps whole (`MapEnvironment`): the sky, the mist, the weather, the map's own
 * grounds... The lights, the effects, the decals and the sounds standing on the map are kept thing by thing instead (`PatchKind`), as
 * are the places of the mist, the weather and the cloud layer within their parts
 *
 * @beta
 */
export type LookField = Exclude<keyof MapEnvironment, LookList>

/**
 * A part of what the editor keeps of its own with a map (`GameMap.editor`) the history keeps whole: what is hidden,
 * what is locked, the groups, the selections kept. Taken out of them, as part of the step, is what a step takes off
 * the map
 *
 * @beta
 */
export type EditorDataKey = 'hidden' | 'locked' | 'groups' | 'selections'

/**
 * One value of the map the history keeps whole: what the map says of itself (`map:bounds`), a part of its look
 * (`look:sky`), a key of its data (`data:towers`, `GameMap.data`), or a part of what the editor keeps of its own
 * (`editor:groups`)
 *
 * @beta
 */
export type ValueKey = `map:${MapField}` | `look:${LookField}` | `data:${string}` | `editor:${EditorDataKey}`

/**
 * One value of the map as it was and as it became (`ValueKey`). Nothing before: the map had none. Nothing after: it
 * was taken away
 *
 * @beta
 */
export interface ValueChange {
	/** Which value of the map it is */
	key: ValueKey
	/** The value as it was before; none when the map had none */
	before?: unknown
	/** The value as it became; none when it was taken away */
	after?: unknown
}

/**
 * A step of a game's own in the history (`editor.history.step`, editor-panels E1): something that is not of the map
 * (a wave in the game's `waves.json`, a tuned effect in `fx.json`, a value of a panel's) done and taken back with
 * the map's own steps, by Ctrl+Z and the History drawer. `do` is run as the step is made, and again when it is
 * redone; `undo` takes it back. Made while a change of the map is being made (`editor.edit`, `begin`/`commit`), it
 * joins it: one step undoes both. Steps with the same `merge` key made one after another are one step (a drag of a
 * slider): the first's `undo`, the last's `do`. What `do` and `undo` close over is theirs to keep right: a step
 * that holds what the file was and what it became
 *
 * @beta
 */
export interface OwnStep {
	/** What was done, as the undo list says it: "Set wave 3 to 12 skeletons" */
	name: string
	/** Runs the step, when it is made and again when it is redone */
	do(): void
	/** Takes the step back */
	undo(): void
	/** The key that joins steps made one after another into one step, such as a drag of a slider; none keeps it alone */
	merge?: string
}

/**
 * One step of the history: what changed, and how to take it back. It holds only what changed (the part of a layer
 * under the brush, the things that moved, the one value set), never the whole map, so a long history costs little
 *
 * @beta
 */
export interface Operation {
	/** What was done, as the undo list says it: "Move 3 objects" */
	name: string
	/** The steps of the game's own in it (`OwnStep`), where there are any: run as it is undone and redone */
	steps?: OwnStep[]
	/** The parts of the map's layers that changed, with how they were and how they became */
	layers: LayerChange[]
	/** The things that changed, by the list they are in (`PatchKind`): a list with none changed is left out (see `patchesOf`) */
	items: { [kind in PatchKind]?: Patch<{ id: number }>[] }
	/** The values of the map that changed, each whole (`ValueKey`) */
	values: ValueChange[]
	/**
	 * The whole map as it was and as it became, for what changes all of it at once: a resize, after which no layer is
	 * the size it was. Without its data, which is kept key by key in `values` (only the keys that changed), and without
	 * what the editor keeps of its own (`GameMap.editor`), which a resize leaves as it is. The layers and the things are
	 * empty then
	 */
	whole?: { before: GameMap; after: GameMap }
	/** The ground it changed, for whoever draws it. Left out when it changed none */
	area?: MapRect
}

/**
 * The things of a list an operation changed (`Operation.items`): none, where it changed none of it
 *
 * @beta
 */
export const patchesOf = <T extends { id: number }>(operation: Operation, kind: PatchKind): readonly Patch<T>[] =>
	(operation.items[kind] as Patch<T>[] | undefined) ?? []

/** An operation being made: what everything it touches was like before */
interface Draft {
	name: string
	/** Whole layers, as they were when first touched. Only the part that changed is kept in the end */
	layers: Map<LayerName, Layer>
	/** Each thing touched as it was (a copy; nothing for one about to be made), by its list */
	items: Map<PatchKind, Map<number, { id: number } | undefined>>
	/** Each value touched as it was (a copy; nothing where the map had none) */
	values: Map<ValueKey, unknown>
	whole?: GameMap
	/** The steps of the game's own made meanwhile */
	steps: OwnStep[]
}

/** How many steps the history keeps when nobody says: the oldest go first */
export const HISTORY_LIMIT = 200

/**
 * About how many bytes the history keeps when nobody says, beside its steps (`HISTORY_LIMIT`): past it the oldest go
 * first, the last step always kept. A "Make new land" keeps two of its heightmaps, a resize two whole maps
 */
export const HISTORY_BYTES = 64 * 1024 * 1024

/** The bytes of a map's layers, and of those one object down (the game's layers of cells) */
function mapBytes(map: GameMap): number {
	let bytes = 0
	for (const value of Object.values(map)) {
		if (ArrayBuffer.isView(value)) bytes += value.byteLength
		else if (value && typeof value === 'object' && !Array.isArray(value))
			for (const inner of Object.values(value)) if (ArrayBuffer.isView(inner)) bytes += inner.byteLength
	}
	return bytes
}

const jsonBytes = (value: unknown) => (value === undefined ? 0 : JSON.stringify(value).length * 2)

/** About how many bytes a step keeps: its layers and its maps as they are, its things and values as long as JSON says them */
export function operationBytes(operation: Operation): number {
	let bytes = 0
	for (const change of operation.layers) bytes += change.before.byteLength + change.after.byteLength
	if (operation.whole) bytes += mapBytes(operation.whole.before) + mapBytes(operation.whole.after)
	for (const patches of Object.values(operation.items)) for (const patch of patches ?? []) bytes += jsonBytes(patch.before) + jsonBytes(patch.after)
	for (const value of operation.values) bytes += jsonBytes(value.before) + jsonBytes(value.after)
	return bytes
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
const copy = <T>(value: T): T => structuredClone(value)

/** A list the history keeps patches of, as the map keeps it: read, and written back */
interface PatchedList {
	read(map: GameMap): readonly unknown[]
	/** Writes the list back: a list kept only while it has something (a look's, the data's) goes when it has nothing */
	write(map: GameMap, items: unknown[]): void
}

/** A list kept as a field of the map: the objects, the players... */
const fieldList = (field: 'objects' | 'camps' | 'regions' | 'points' | 'paths' | 'doodads' | 'cameras' | 'players'): PatchedList => ({
	read: (map) => map[field],
	write: (map, items) => void ((map as unknown as Record<string, unknown>)[field] = items)
})

/** A list kept under a key of the map's data, while it has something: a kind of the game's own */
const dataList = (key: string): PatchedList => ({
	read: (map) => {
		const kept = map.data[key]
		return Array.isArray(kept) ? kept : []
	},
	write: (map, items) => {
		if (items.length) map.data[key] = items
		else delete map.data[key]
	}
})

const LISTS = new Map<PatchKind, PatchedList>([
	...(['objects', 'camps', 'regions', 'points', 'paths', 'doodads', 'cameras', 'players'] as const).map(
		(field) => [field, fieldList(field)] as const
	),
	// what stands on the map but is kept in its look: the lights, the effects, the sounds, the places of the mist,
	// the weather and the cloud layer
	...PLACED_KINDS.map((kind) => [kind, placedList(kind) as unknown as PatchedList] as const),
	// the instances of prefabs, in what the editor keeps with the map (`GameMap.editor`)
	['prefabs', { read: (map) => editorDataOf(map).prefabs ?? [], write: (map, items) => writeEditorData(map, 'prefabs', items as PrefabInstance[]) }]
])

/** Where the history finds a list of the map: a kind of the game's own is kept in the map's data under the kind's id */
function listOf(kind: PatchKind): PatchedList {
	const list = LISTS.get(kind)
	if (list) return list
	const of = thingKindOf(kind as CollectionId)
	if (of === undefined) throw new Error(`The history keeps no list ${kind}`)
	return dataList(of)
}

/** A value of the map, as it is now (`ValueKey`): nothing where the map has none */
function valueOf(map: GameMap, key: ValueKey): unknown {
	const at = key.indexOf(':')
	const name = key.slice(at + 1)
	switch (key.slice(0, at)) {
		case 'map':
			return map[name as MapField]
		case 'look':
			return map.environment?.[name as LookField]
		case 'editor':
			return editorDataOf(map)[name as EditorDataKey]
		default:
			return map.data[name]
	}
}

/** Writes a value of the map: nothing takes it away */
function writeValue(map: GameMap, key: ValueKey, value: unknown): void {
	const at = key.indexOf(':')
	const name = key.slice(at + 1)
	switch (key.slice(0, at)) {
		case 'map': {
			const fields = map as unknown as Record<string, unknown>
			if (value === undefined) delete fields[name]
			else fields[name] = value
			return
		}
		case 'look':
			return writeLookField(map, name as LookField, value)
		case 'editor':
			return writeEditorData(map, name as EditorDataKey, value as EditorMapData[EditorDataKey])
		default:
			if (value === undefined) delete map.data[name]
			else map.data[name] = value
	}
}

/** How many there are in a row of a layer */
const rowOf = (map: GameMap, layer: LayerName) => (layer === 'ground' ? map.width + 1 : map.width)

/** The part of a layer that is not as it was, or nothing when all of it is */
function layerChange(map: GameMap, layer: LayerName, before: Layer): LayerChange | undefined {
	const now = mapLayer(map, layer)
	const row = rowOf(map, layer)
	let minX = Infinity
	let maxX = -1
	let minZ = Infinity
	let maxZ = -1
	for (let i = 0; i < now.length; i++) {
		if (now[i] === before[i]) continue
		const x = i % row
		const z = (i - x) / row
		if (x < minX) minX = x
		if (x > maxX) maxX = x
		if (z < minZ) minZ = z
		if (z > maxZ) maxZ = z
	}
	if (maxX < 0) return undefined
	const width = maxX - minX + 1
	const depth = maxZ - minZ + 1
	const cut = (from: Layer) => {
		const part = from instanceof Float32Array ? new Float32Array(width * depth) : new Uint8Array(width * depth)
		for (let z = 0; z < depth; z++) part.set(from.subarray((minZ + z) * row + minX, (minZ + z) * row + minX + width), z * width)
		return part
	}
	return { layer, x: minX, z: minZ, width, depth, before: cut(before), after: cut(now) }
}

/** The id of one of a list's items: what is not a thing with an id (a game may keep other things under its kind's key) has none */
const idOfItem = (item: unknown): number | undefined => {
	const id = (item as { id?: unknown } | null)?.id
	return typeof id === 'number' ? id : undefined
}

/** The list with its patches applied, towards `side`. Copies go in, so that what the history holds is never edited */
function patched(list: readonly unknown[], patches: readonly Patch<{ id: number }>[], side: 'before' | 'after'): unknown[] {
	const wanted = new Map(patches.map((patch) => [patch.id, patch[side]]))
	const out: unknown[] = []
	for (const item of list) {
		const id = idOfItem(item)
		if (id === undefined || !wanted.has(id)) {
			out.push(item)
			continue
		}
		const to = wanted.get(id)
		wanted.delete(id)
		if (to) out.push(copy(to))
	}
	// what is left was not on the map: it comes back where its id puts it, as ids go up in the order things are made
	const added = [...wanted.values()].filter((to) => to !== undefined).sort((a, b) => a.id - b.id)
	if (!added.length) return out
	const merged: unknown[] = []
	let next = 0
	for (const item of out) {
		const id = idOfItem(item)
		while (next < added.length && id !== undefined && added[next].id < id) merged.push(copy(added[next++]))
		merged.push(item)
	}
	while (next < added.length) merged.push(copy(added[next++]))
	return merged
}

/**
 * The history of a map being edited: every change as an operation that can be undone and done again.
 *
 * A change is made between `begin` and `commit`. Before anything of the map is changed, the history is told what
 * is about to be: a thing of a list (`touch`, by its collection: `touch('objects', id, object)`), a value (`field`,
 * `look`, `data`), a layer (`layer`), or all of the map (`whole`); it keeps how that was, and on `commit` compares
 * and keeps the difference as one operation. What it is not told of is in no step: what the editor keeps of its own
 * in the map's data (what is hidden, the groups) is written without it, and no undo puts it back. `cancel` puts
 * everything back instead, as if nothing had begun. Changes begun inside a change are part of it: a drag is one
 * operation however many moves it is made of. A game's own area of the map (`MapAreaDef`) tells it of its changes
 * the same way (`doc.history.data('td.waves')`)
 *
 * @beta
 */
export class MapHistory {
	/** How many steps are kept, at most: the oldest go first. Fewer than are kept now lets go of those at once */
	limit = HISTORY_LIMIT
	/** About how many bytes are kept, at most, in the steps done and undone: the oldest go first, the last always kept */
	maxBytes = HISTORY_BYTES

	/** About how many bytes the steps kept hold (`operationBytes`), done and undone */
	get bytes(): number {
		return this.kept
	}

	/** Lets go of the steps past the limit, in steps and in bytes */
	trim(): void {
		while (this.done.length > this.limit || (this.kept > this.maxBytes && this.done.length > 1)) this.forget()
	}

	/** Lets go of the oldest step, remembering where the history stood before the ones kept (`position` with all undone) */
	private forget(): void {
		const oldest = this.done.shift()
		if (!oldest) return
		this.base = this.marks.get(oldest) ?? this.base
		this.kept -= this.sizes.get(oldest) ?? 0
	}

	/** What the steps kept hold, about (`bytes`), and each one's */
	private kept = 0
	private readonly sizes = new WeakMap<Operation, number>()

	private readonly done: Operation[] = []
	private readonly undone: Operation[] = []
	private draft: Draft | null = null
	/** How many changes are begun inside each other */
	private nesting = 0
	/** Who hears of each operation as it changes the map */
	private readonly watchers = new Set<(operation: Operation, how: OperationHow) => void>()

	constructor(private readonly map: GameMap) {}

	/** Whether a change is being made */
	get open(): boolean {
		return this.draft !== null
	}

	/** Each step's mark, given as it is made or another is merged into it: what `position` reads */
	private readonly marks = new WeakMap<Operation, number>()
	private marked = 0
	/** The mark of the last step let go of when the history outgrew its limit: where it stands with every step kept undone */
	private base = 0

	/**
	 * Where the history stands: the mark of the last step done, with none the mark of the last one let go of (0 if none was). It moves with every step made, merged into
	 * or undone, and comes back to what it was when the steps are undone or redone back to there: what tells a map saved
	 * at one point from the same map after changes since (`EditorMapFiles.dirty`)
	 */
	get position(): number {
		const last = this.done[this.done.length - 1]
		return last ? (this.marks.get(last) ?? 0) : this.base
	}

	/**
	 * Told of each operation as it changes the map: made (`done`), taken back (`undone`), done again (`redone`), or a
	 * change being made put back as it was (`cancelled`); after the map is as the operation leaves it. Gives back
	 * what stops it. One that throws is not a reason for the operation to fail
	 */
	watch(watcher: (operation: Operation, how: OperationHow) => void): () => void {
		this.watchers.add(watcher)
		return () => void this.watchers.delete(watcher)
	}

	private told(operation: Operation | null, how: OperationHow): Operation | null {
		if (operation)
			for (const watcher of [...this.watchers]) {
				try {
					watcher(operation, how)
				} catch (error) {
					clientLog.error('editor', 'what watches the history failed', { error: errorFields(error) })
				}
			}
		return operation
	}

	/** Begins a change, or joins the one being made: the name of the outermost is the one kept */
	begin(name: string): void {
		this.nesting++
		this.draft ??= { name, layers: new Map(), items: new Map(), values: new Map(), steps: [] }
	}

	/**
	 * A step of the game's own (`OwnStep`): done now, and part of the change being made, or a step of the history by
	 * itself. One with the `merge` key of the step before it, each alone, is folded into it: a drag is one step
	 */
	step(step: OwnStep): void {
		step.do()
		if (this.draft) {
			this.draft.steps.push(step)
			return
		}
		const last = this.done[this.done.length - 1]
		if (step.merge !== undefined && last && this.mergeable(last) === step.merge && !this.undone.length) {
			const first = last.steps![0]
			last.steps = [{ name: step.name, do: step.do, undo: first.undo, merge: step.merge }]
			this.marks.set(last, ++this.marked)
			last.name = step.name
			this.told(last, 'done')
			return
		}
		this.begin(step.name)
		this.draft!.steps.push(step)
		this.commit()
	}

	/** The merge key of an operation that is one step of the game's own and nothing else */
	private mergeable(operation: Operation): string | undefined {
		const { steps } = operation
		if (!steps || steps.length !== 1 || operation.whole || operation.layers.length || operation.values.length) return undefined
		if (Object.keys(operation.items).length) return undefined
		return steps[0].merge
	}

	// ---- what a change is about to touch. Each keeps how it was, the first time in a change

	/** Keeps how the layer was before the first change to it in a step, so the step can take it back */
	layer(layer: LayerName): void {
		const draft = this.need()
		if (!draft.layers.has(layer)) draft.layers.set(layer, mapLayer(this.map, layer).slice())
	}

	/**
	 * A thing of a list about to change (`PatchKind`: a kind of thing on the map by its collection, the players, the
	 * cameras, the instances of prefabs): `now` is the thing as it is, or nothing for one about to be made
	 */
	touch(kind: PatchKind, id: number, now: { id: number } | undefined): void {
		const draft = this.need()
		let items = draft.items.get(kind)
		if (!items) draft.items.set(kind, (items = new Map()))
		if (!items.has(id)) items.set(id, now && copy(now))
	}

	/** What the map says of itself, about to change: one field of it (`MapField`) */
	field(field: MapField): void {
		this.value(`map:${field}`)
	}

	/** A part of the map's look about to change (`LookField`): the sky, the mist, the map's own grounds... */
	look(part: LookField): void {
		this.value(`look:${part}`)
	}

	/** A key of the map's data about to change (`GameMap.data`): that key alone is kept, whatever else the data holds */
	data(key: string): void {
		this.value(`data:${key}`)
	}

	private value(key: ValueKey): void {
		const draft = this.need()
		if (!draft.values.has(key)) draft.values.set(key, copy(valueOf(this.map, key)))
	}

	/** All of the map is about to change: kept whole, as is what it becomes. A resize, a heightmap of another size */
	whole(): void {
		const draft = this.need()
		draft.whole ??= cloneMap(this.map)
	}

	private need(): Draft {
		if (!this.draft) throw new Error('The map is changed outside of an operation: begin one first')
		return this.draft
	}

	/**
	 * Ends a change. The outermost one becomes an operation of the history, and is returned; nothing is, when nothing
	 * is different after all. A `name` given here is the one kept: for what is only known at the end, like how far
	 */
	commit(name?: string): Operation | null {
		const draft = this.draft
		if (!draft) return null
		if (name) draft.name = name
		if (--this.nesting > 0) return null
		// what the step took off the map, out of what the editor keeps of its own: as part of the step
		if (!draft.whole) this.forgetRemoved(draft)
		this.draft = null
		this.nesting = 0
		const operation = this.operationOf(draft)
		if (!operation) return null
		this.marks.set(operation, ++this.marked)
		for (const dropped of this.undone) this.kept -= this.sizes.get(dropped) ?? 0
		this.undone.length = 0
		const size = operationBytes(operation)
		this.sizes.set(operation, size)
		this.kept += size
		this.done.push(operation)
		this.trim()
		return this.told(operation, 'done')
	}

	/**
	 * The things a change takes off the map, taken out of what the editor keeps of its own (hidden, locked, a group's
	 * members), the parts it changes kept as values of the change: an id given to a new thing later is not hidden, nor
	 * in a group, for one that was, and an undo puts both back
	 */
	private forgetRemoved(draft: Draft): void {
		const gone = new Set<string>()
		for (const [kind, before] of draft.items) {
			if (kind === 'players' || kind === 'cameras' || kind === 'prefabs') continue
			const there = new Set<number>()
			for (const item of listOf(kind).read(this.map)) {
				const id = idOfItem(item)
				if (id !== undefined && before.has(id)) there.add(id)
			}
			for (const [id, was] of before) if (was && !there.has(id)) gone.add(targetKey(named(kind, id)))
		}
		if (!gone.size) return
		const kept = (target: Named) => !gone.has(targetKey(target))
		const data = editorDataOf(this.map)
		const next: Pick<EditorMapData, EditorDataKey> = {
			hidden: data.hidden?.filter(kept),
			locked: data.locked?.filter(kept),
			groups: data.groups?.map((group) => (group.members.every(kept) ? group : { ...group, members: group.members.filter(kept) })),
			selections: data.selections?.map((set) => (set.ids.every(kept) ? set : { ...set, ids: set.ids.filter(kept) }))
		}
		for (const part of ['hidden', 'locked', 'groups', 'selections'] as const) {
			const was = data[part]
			const is = next[part]
			if (!was || (was.length === is!.length && was.every((each, i) => each === is![i]))) continue
			this.value(`editor:${part}`)
			writeEditorData(this.map, part, is as EditorMapData[typeof part])
		}
	}

	/** Puts back everything the change being made has touched, and forgets it. Returns what it had changed, if anything */
	cancel(): Operation | null {
		const draft = this.draft
		if (!draft) return null
		this.draft = null
		this.nesting = 0
		const operation = this.operationOf(draft)
		if (operation) this.apply(operation, 'before')
		return this.told(operation, 'cancelled')
	}

	private operationOf(draft: Draft): Operation | null {
		const { map } = this
		const own = draft.steps.length ? { steps: draft.steps } : {}
		if (draft.whole) {
			const after = cloneMap(map)
			// the data key by key, and only what changed: what the editor keeps of its own there is no part of the step
			const values: ValueChange[] = []
			for (const key of new Set([...Object.keys(draft.whole.data), ...Object.keys(after.data)])) {
				const was = draft.whole.data[key]
				const is = after.data[key]
				if (!same(was, is)) values.push({ key: `data:${key}`, ...(was !== undefined && { before: was }), ...(is !== undefined && { after: is }) })
			}
			// and what the editor keeps of its own with the map is in no step either: a resize does not change it
			const { editor: _was, ...before } = draft.whole
			const { editor: _is, ...now } = after
			const whole = { before: { ...before, data: {} }, after: { ...now, data: {} } }
			return { name: draft.name, layers: [], items: {}, values, whole, ...own }
		}
		const layers: LayerChange[] = []
		for (const [layer, before] of draft.layers) {
			const change = layerChange(map, layer, before)
			if (change) layers.push(change)
		}
		const items: Operation['items'] = {}
		for (const [kind, before] of draft.items) {
			// the things touched as they are now, found in one walk of the list (no index of 14k trees made for a few)
			const now = new Map<number, { id: number }>()
			for (const item of listOf(kind).read(map)) {
				const id = idOfItem(item)
				if (id !== undefined && before.has(id)) now.set(id, item as { id: number })
			}
			const patches: Patch<{ id: number }>[] = []
			for (const [id, was] of before) {
				const is = now.get(id)
				if (same(was, is)) continue
				patches.push({ id, ...(was && { before: was }), ...(is && { after: copy(is) }) })
			}
			if (patches.length) items[kind] = patches
		}
		const values: ValueChange[] = []
		for (const [key, was] of draft.values) {
			const is = valueOf(map, key)
			if (same(was, is)) continue
			values.push({ key, ...(was !== undefined && { before: was }), ...(is !== undefined && { after: copy(is) }) })
		}
		if (!layers.length && !Object.keys(items).length && !values.length && !draft.steps.length) return null
		return { name: draft.name, layers, items, values, ...this.areaOf(layers), ...own }
	}

	/** The cells a change of layers covers */
	private areaOf(layers: LayerChange[]): { area?: MapRect } {
		if (!layers.length) return {}
		const { width, depth } = this.map
		let minX = Infinity
		let minZ = Infinity
		let maxX = -Infinity
		let maxZ = -Infinity
		for (const change of layers) {
			// a corner of the ground belongs to the cells on either side of it
			const reach = change.layer === 'ground' ? 1 : 0
			minX = Math.min(minX, change.x - reach)
			minZ = Math.min(minZ, change.z - reach)
			maxX = Math.max(maxX, change.x + change.width)
			maxZ = Math.max(maxZ, change.z + change.depth)
		}
		minX = Math.max(minX, 0)
		minZ = Math.max(minZ, 0)
		return { area: { x: minX, z: minZ, width: Math.min(maxX, width) - minX, depth: Math.min(maxZ, depth) - minZ } }
	}

	/** Makes the map what it was before an operation, or what it was after; and the steps of the game's own in it are taken back, or done again */
	private apply(operation: Operation, side: 'before' | 'after'): void {
		this.applyMap(operation, side)
		const steps = operation.steps
		if (!steps?.length) return
		// taken back the last first, done again in order; one that throws is said, and the rest still are
		for (const step of side === 'before' ? [...steps].reverse() : steps) {
			try {
				if (side === 'before') step.undo()
				else step.do()
			} catch (error) {
				clientLog.error('editor', `a step of the game's own (${step.name}) failed to be ${side === 'before' ? 'taken back' : 'done again'}`, {
					error: errorFields(error)
				})
			}
		}
	}

	private applyMap(operation: Operation, side: 'before' | 'after'): void {
		const { map } = this
		if (operation.whole) {
			// the very map object stays: everything holds on to it. And its very data, of which only what changed is put back,
			// and what the editor keeps of its own, as it is
			const { data, editor } = map
			for (const key of Object.keys(map)) delete (map as unknown as Record<string, unknown>)[key]
			Object.assign(map, cloneMap(operation.whole[side]), { data }, editor && { editor })
		}
		for (const change of operation.layers) {
			const row = rowOf(map, change.layer)
			const layer = mapLayer(map, change.layer)
			const part = change[side]
			for (let z = 0; z < change.depth; z++) {
				layer.set(part.subarray(z * change.width, (z + 1) * change.width), (change.z + z) * row + change.x)
			}
		}
		for (const [kind, patches] of Object.entries(operation.items) as [PatchKind, Patch<{ id: number }>[]][]) {
			const list = listOf(kind)
			list.write(map, patched(list.read(map), patches, side))
		}
		for (const change of operation.values) writeValue(map, change.key, copy(change[side]))
	}

	/** Whether there is a step to take back */
	get canUndo(): boolean {
		return this.done.length > 0
	}

	/** Whether there is a step to do again */
	get canRedo(): boolean {
		return this.undone.length > 0
	}

	/** What there is to undo and to do again, by name, the nearest first */
	get names(): { undo: string[]; redo: string[] } {
		return { undo: this.done.map((operation) => operation.name).reverse(), redo: this.undone.map((operation) => operation.name).reverse() }
	}

	/** Takes the last operation back. A change that is still being made is cancelled instead. Returns what was taken back */
	undo(): Operation | null {
		if (this.draft) return this.cancel()
		const operation = this.done.pop()
		if (!operation) return null
		this.apply(operation, 'before')
		this.undone.push(operation)
		return this.told(operation, 'undone')
	}

	/** Does again what was last taken back */
	redo(): Operation | null {
		if (this.draft) return null
		const operation = this.undone.pop()
		if (!operation) return null
		this.apply(operation, 'after')
		this.done.push(operation)
		return this.told(operation, 'redone')
	}
}

/** What the editor's history (`EditorHistory`) stands on: the map's editor (asked for each time: another map has another), and the editor told of a change */
interface HistoryHost {
	undo(steps?: number): void
	redo(steps?: number): void
	changed(): void
}

/** The map's editor, as the history uses it */
interface HistoryEditor {
	step(step: OwnStep): void
	begin(name: string): void
	commit(name?: string): Operation | null
	cancel(): void
	readonly changing: boolean
	readonly canUndo: boolean
	readonly canRedo: boolean
	readonly steps: { undo: string[]; redo: string[] }
	onOperation(listener: (operation: Operation, how: OperationHow) => void): () => void
}

/**
 * The editor's history (`editor.history`): the map's steps and the game's own in one list, undone and redone
 * together. `step(own)` makes a step of the game's own (`OwnStep`), done now; `begin(name)`, `commit()` and
 * `cancel()` make one step of everything done meanwhile, the map's changes and the game's steps alike (as
 * `editor.edit(fn, name)` does around `fn`); `undo(n)` and `redo(n)` are the editor's; `names` is what there is to
 * undo and to do again, the nearest first; `watch(listener)` is told of each step as it is done, undone, redone or
 * cancelled (what `map.changed` on the bus is made of). It follows the map's editor as another map is opened
 *
 * @beta
 */
export class EditorHistory {
	constructor(
		private readonly editor: () => HistoryEditor,
		private readonly host: HistoryHost
	) {}

	/** Makes a step of the game's own, done now, and tells the editor the map changed */
	step(step: OwnStep): void {
		this.editor().step(step)
		this.host.changed()
	}
	/** Begins one step of everything done until `commit` or `cancel` */
	begin(name: string): void {
		this.editor().begin(name)
	}
	/** Ends the step begun: one operation, or `null` when nothing changed */
	commit(name?: string): Operation | null {
		const operation = this.editor().commit(name)
		if (operation) this.host.changed()
		return operation
	}
	/** Drops the step begun, and takes back what it did */
	cancel(): void {
		this.editor().cancel()
		this.host.changed()
	}
	/** Whether a step is being made: begun and not yet committed or cancelled */
	get changing(): boolean {
		return this.editor().changing
	}
	/** Whether there is a step to take back */
	get canUndo(): boolean {
		return this.editor().canUndo
	}
	/** Whether there is a step to do again */
	get canRedo(): boolean {
		return this.editor().canRedo
	}
	/** The names of the steps to take back and to do again, the nearest first */
	get names(): { undo: string[]; redo: string[] } {
		return this.editor().steps
	}
	/** Takes back the last `steps` steps */
	undo(steps = 1): void {
		this.host.undo(steps)
	}
	/** Does again the last `steps` steps taken back */
	redo(steps = 1): void {
		this.host.redo(steps)
	}
	/** Calls the listener for each step done, undone, redone or cancelled; gives back what stops it */
	watch(listener: (operation: Operation, how: OperationHow) => void): () => void {
		return this.editor().onOperation(listener)
	}
}

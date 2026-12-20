import { type MapObject, type Vec2 } from '@v12-engine/engine'
import type { Named } from '#editor/editor/MapEditor'
import { AREA_KINDS, type EditorTool } from '#editor/editor/tools/index'
import {
	BUILT_IN_COLLECTIONS,
	type ByCollection,
	byCollectionEntries,
	type CollectionId,
	idOf,
	kindOf,
	named,
	type SelectionIds,
	thingKindOf
} from '#editor/editor/map/collections'
import type { EditorClient, SelectedMarkers } from '#editor/editor/EditorClient'
import type { EditorSelected } from '#editor/editor/inspector'
import type { OutlineGroup } from '#editor/editor/options'
import type { EditorSelectionSet } from '#editor/editor/map/editorData'
import { parseSelectionQuery, thingsWhere } from '#editor/editor/selectionQuery'

/** The kind each tool picks one of (`EditorSelection.primary`): the area tool's is its kind of place */
const TOOL_KINDS: Partial<Record<EditorTool['kind'], CollectionId>> = {
	region: 'regions',
	point: 'points',
	path: 'paths',
	light: 'lights',
	effect: 'fx',
	decal: 'decals',
	sound: 'sounds',
	waterfall: 'waterfalls'
}

/**
 * What the selection part reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type SelectionHost = Pick<
	EditorClient,
	| 'bus'
	| 'changed'
	| 'changes'
	| 'drawing'
	| 'doc'
	| 'editorState'
	| 'hidden'
	| 'inspected'
	| 'inspectedModel'
	| 'locked'
	| 'framing'
	| 'map'
	| 'registry'
	| 'say'
	| 'screen'
	| 'setTool'
	| 'toast'
	| 'tool'
>

/**
 * What is selected, and what can be (design review D8): a value with its rules, which tells everyone itself as it
 * changes. What is selected is a set of ids a kind (by the kind's collection, `editor.collections`), read with `ids`,
 * `has`, `only`, `targets` and `count`, and changed only with `add`, `remove`, `toggle`, `replace`, `clear` and
 * `pick`: each change is drawn (the rings), said on the bus (`selection`) and read again by the panels, with no
 * call to make after. One thing among it can be a tool's (`primary`): the region of the region tool, the point or
 * path of theirs (and the point of a path, `vertex`), a sound, a place of the mist, the weather or the clouds.
 * Picking, everything, all of a type; hiding and locking kinds of thing; deleting what is selected.
 *
 * A part of the editor, as it gives it (`editor.selection`)
 *
 * @beta
 */
export class EditorSelection {
	/** What is selected, by kind: the editor's own kinds' sets made at the start, a kind of the game's own as it is first asked for */
	private readonly sets = new Map<CollectionId, Set<number>>(BUILT_IN_COLLECTIONS.map((kind) => [kind, new Set<number>()]))
	/** Goes up with every change of what is selected: what keys on the selection reads it */
	version = 0
	/** The one thing of the selection a tool picked (the region tool's region...): nothing when there is none */
	primary: Named | null = null
	/** Of a path picked (`primary`), the point of it picked, by where it is in the path */
	vertex: number | undefined = undefined
	/** What `selected` made last, and of what: made again only when the selection or the map changed */
	private copied?: { version: number; map: number; selected: EditorSelected }

	constructor(private readonly host: SelectionHost) {}

	// ---- what is selected

	/** The ids of a kind that are selected: the same set for as long as the editor is, changed only through the selection */
	ids(kind: CollectionId): ReadonlySet<number> {
		return this.setOf(kind)
	}

	private setOf(kind: CollectionId): Set<number> {
		let ids = this.sets.get(kind)
		if (!ids) this.sets.set(kind, (ids = new Set()))
		return ids
	}

	/** Whether a thing is selected */
	has(target: Named): boolean {
		return this.sets.get(kindOf(target))?.has(idOf(target)) ?? false
	}

	/** The one thing of a kind selected, where one alone of it is: nothing for none or several */
	only(kind: CollectionId): number | undefined {
		const ids = this.sets.get(kind)
		return ids?.size === 1 ? [...ids][0] : undefined
	}

	/** Everything selected, as targets, kind by kind */
	targets(): Named[] {
		return byCollectionEntries(this.bySet()).flatMap(([kind, ids]) => [...ids].map((id) => named(kind, id)))
	}

	/** How many things are selected, of every kind */
	count(): number {
		let count = 0
		for (const ids of this.sets.values()) count += ids.size
		return count
	}

	/** The sets of every kind something is selected of, by kind: the editor's own kinds first */
	private bySet(): ByCollection<ReadonlySet<number>> {
		const out: ByCollection<Set<number>> = {}
		for (const [kind, ids] of this.sets) if (ids.size) out[kind] = ids
		return out
	}

	/** The selection, by kind: the sets themselves, to read */
	selectionIds(): ByCollection<ReadonlySet<number>> {
		return this.bySet()
	}

	/** What is selected that is not an object or a camp (which are drawn as the game draws them and moved so), by kind */
	get selectedMarkers(): SelectedMarkers {
		const out: SelectedMarkers = {}
		for (const [kind, ids] of this.sets) if (kind !== 'objects' && kind !== 'camps') out[kind] = ids
		return out
	}

	// ---- changing it: each change is told

	/** Selects these too, of every kind they say */
	add(ids: SelectionIds): void {
		let more = false
		for (const [kind, of] of byCollectionEntries(ids)) {
			const set = this.setOf(kind)
			for (const id of of) if (!set.has(id)) more = !!set.add(id)
		}
		if (more) this.changed()
	}

	/** Lets go of these, of every kind they say */
	remove(ids: SelectionIds): void {
		let fewer = false
		for (const [kind, of] of byCollectionEntries(ids)) {
			const set = this.sets.get(kind)
			if (set) for (const id of of) if (set.delete(id)) fewer = true
		}
		if (this.primary && !this.has(this.primary)) this.unpick()
		if (fewer) this.changed()
	}

	/** Selects a thing that is not, or lets go of one that is */
	toggle(target: Named): void {
		if (this.has(target)) this.remove({ [kindOf(target)]: [idOf(target)] })
		else this.add({ [kindOf(target)]: [idOf(target)] })
	}

	/** The selection made these and nothing else, of every kind they say */
	replace(ids: SelectionIds): void {
		for (const set of this.sets.values()) set.clear()
		for (const [kind, of] of byCollectionEntries(ids)) {
			const set = this.setOf(kind)
			for (const id of of) set.add(id)
		}
		if (this.primary && !this.has(this.primary)) this.unpick()
		this.changed()
	}

	/** Nothing selected */
	clear(): void {
		this.replace({})
	}

	/**
	 * A thing picked with its tool (a region, a point, a path and the point of it `vertex`, a light, a sound, a place of
	 * the look): selected alone, and the tool's (`primary`). Nothing lets go of it, and of everything
	 */
	pick(target: Named | null, vertex?: number): void {
		this.primary = target
		this.vertex = target ? vertex : undefined
		this.replace(target ? { [kindOf(target)]: [idOf(target)] } : {})
	}

	/** The tool's thing let go of, the selection kept */
	private unpick(): void {
		this.primary = null
		this.vertex = undefined
	}

	/**
	 * A tool picked: its thing (`primary`) kept where it is of the tool's kind, let go of otherwise; one thing of its
	 * kind selected alone (a region, a point, a path) is what its tool starts on (S27)
	 */
	toolPicked(tool: EditorTool): void {
		const kind = TOOL_KINDS[tool.kind] ?? (tool.kind === 'area' ? AREA_KINDS[tool.for] : undefined)
		if (this.primary && kindOf(this.primary) !== kind) this.unpick()
		if (!kind || this.primary) return
		const id = this.only(kind)
		if (id !== undefined && this.count() === 1) this.primary = named(kind, id)
	}

	/** A kind of the game's own gone from the editor (`EditorKinds.remove`): nothing of it selected, nor kept */
	dropKind(kind: CollectionId): void {
		const had = this.sets.get(kind)?.size
		this.sets.delete(kind)
		if (this.primary && kindOf(this.primary) === kind) this.unpick()
		if (had) this.changed()
	}

	/** Lets go of what is selected that is not on the map any more, whatever its kind */
	dropMissing(): void {
		const { collections } = this.host.doc
		let fewer = false
		for (const [kind, ids] of this.sets) {
			if (!ids.size) continue
			const collection = collections.get(kind)
			for (const id of ids) if (!collections.find(this.host.map, collection, id) && ids.delete(id)) fewer = true
		}
		if (this.primary && !this.has(this.primary)) this.unpick()
		if (fewer) this.changed()
	}

	/** After every change: drawn, read again, said */
	protected changed(): void {
		this.version++
		const { host } = this
		// something on the map selected: the Inspector shows it, not the model it looked into, nor a panel's part
		if (this.count() > 0) {
			if (host.inspectedModel) host.inspectedModel = undefined
			if (host.inspected) host.inspected = undefined
		}
		host.drawing.renderer.setSelection(host.drawing.renderIds())
		host.drawing.updateStrangers()
		host.changes.mark('selection')
		// (the things themselves are copied for it: only for whoever listens)
		if (host.bus.listens('selection')) host.bus.emit('selection', this.selected())
	}

	/** Takes away what is selected, as one step: told with an Undo on it (`toast`), unless `tell` is false (a cut) */
	deleteSelection(tell = true): void {
		const { doc } = this.host
		if (this.host.tool.picked.kind === 'point' || this.host.tool.picked.kind === 'path') {
			this.deleteMarker()
			return
		}
		if (!this.count()) return
		// every kind as one step, called by how many of each
		const before = doc.history.position
		doc.batch.removeSelected(this.bySet())
		this.clear()
		this.host.changed()
		// told with an Undo on it, by the step's own name (`Delete 3 units` is `Deleted 3 units`)
		if (tell && doc.history.position !== before) this.host.toast((doc.steps.undo[0] ?? 'Delete').replace(/^Delete\b/, 'Deleted'), { undo: true })
	}

	/**
	 * Takes away the point picked, or of the path picked the point of it picked, or the whole path when none of its
	 * points is, or it has no other
	 */
	deleteMarker(whole = false): void {
		const picked = this.host.tool.marker
		if (!picked) return
		const { doc } = this.host
		if (picked.point !== undefined) {
			doc.markers.removePoints([picked.point])
			this.pick(null)
		} else {
			const path = doc.markers.path(picked.path)
			if (!path) return
			if (!whole && picked.vertex !== undefined && path.points.length > 1) {
				doc.markers.setPath(path.id, { points: path.points.filter((_, i) => i !== picked.vertex) }, `Take a point of ${path.name} away`)
				this.pick({ path: path.id })
			} else {
				doc.markers.removePaths([path.id])
				this.pick(null)
			}
		}
		this.host.changed()
	}

	/** What kind of thing an object is, for the outliner and for hiding and locking: by what the game says it is */
	groupOf(object: MapObject): OutlineGroup {
		return this.host.doc.collections.get('objects').groupOf(object)
	}

	/** Whether a thing can be picked: not hidden, not locked */
	takes(target: Named): boolean {
		const { collections } = this.host.doc
		const collection = collections.of(target)
		const item = collections.item(this.host.map, target)
		// the row of the Hierarchy it is under: the collection's one, or the thing's own among several (an object's)
		const group: OutlineGroup | undefined = item ? collection.groupOf(item) : collection.groups.length === 1 ? collection.groups[0] : undefined
		return (
			(!group || (!this.host.hidden.has(group) && !this.host.locked.has(group))) &&
			!this.host.editorState.isHidden(target) &&
			!this.host.editorState.isLocked(target)
		)
	}

	/** Hides a kind of thing, or shows it again: hidden things are not drawn, and not picked */
	setHidden(group: OutlineGroup, hidden: boolean): void {
		if (hidden) this.host.hidden.add(group)
		else this.host.hidden.delete(group)
		this.host.drawing.invalidate('things', 'doodads')
		this.host.drawing.refresh()
		this.host.changes.mark('map')
	}

	/** Locks a kind of thing, or lets it go: locked things are drawn but not picked */
	setLocked(group: OutlineGroup, locked: boolean): void {
		if (locked) this.host.locked.add(group)
		else this.host.locked.delete(group)
		this.host.changes.mark('map')
	}

	/** Everything that can be picked, selected */
	selectEverything(): void {
		this.replace(this.host.screen.selectIn({ x: -1e6, y: -1e6, width: 2e6, height: 2e6 }))
	}

	/** Everything that can be picked and is not selected, selected; what was, let go of */
	invert(): void {
		const everything = this.host.screen.selectIn({ x: -1e6, y: -1e6, width: 2e6, height: 2e6 })
		const out: ByCollection<number[]> = {}
		for (const [kind, ids] of byCollectionEntries(everything)) {
			const kept = [...ids].filter((id) => !this.sets.get(kind)?.has(id))
			if (kept.length) out[kind] = kept
		}
		this.replace(out)
	}

	/**
	 * What a search by fields finds that can be picked (`owner:2 type:footman tag:ranged kind:building name:gate`, each
	 * held, with words of no field matched against what the Hierarchy calls a thing): as the Hierarchy's search finds it
	 */
	where(query: string): Named[] {
		const parsed = parseSelectionQuery(query) ?? { owner: [], type: [], kind: [], tag: [], name: [], words: query.trim() }
		return thingsWhere(this.host.doc, this.host.registry, parsed, (target) => this.takes(target))
	}

	/** Selects what a search by fields finds (`where`), alone, and says how many. Gives back what it selected */
	selectWhere(query: string): Named[] {
		const found = this.where(query)
		this.replace(byKind(found))
		this.host.say(found.length === 1 ? 'One selected' : `${found.length} selected`)
		return found
	}

	// ---- selections kept with the map (EQ4)

	/** The selections kept with the map (`EditorSelectionSet`) */
	keptSets(): EditorSelectionSet[] {
		return this.host.editorState.selectionSets()
	}

	/**
	 * Keeps what is selected by a name, or on a key from 1 to 9 (Ctrl+Alt and the key): with the map. Nothing for an
	 * empty selection
	 */
	keepSet(options: { name?: string; key?: number } = {}): EditorSelectionSet | undefined {
		const targets = this.targets()
		if (!targets.length) {
			this.host.say('Select what to keep first')
			return undefined
		}
		const set = this.host.editorState.keepSelectionSet(targets, options)
		this.host.say(
			`${set.name}: ${targets.length === 1 ? 'one thing' : `${targets.length} things`} kept${set.key !== undefined ? `, on Alt+${set.key}` : ''}`
		)
		return set
	}

	/** Selects a selection kept, by its name or its key (Alt and the key), of what is still there and can be picked. False when none is */
	selectSet(nameOrKey: string | number): boolean {
		const set = this.host.editorState.selectionSet(nameOrKey)
		if (!set) return false
		this.replace(byKind(set.ids.filter((target) => !!this.host.doc.collections.item(this.host.map, target) && this.takes(target))))
		return true
	}

	/** Forgets a selection kept, by its name */
	forgetSet(name: string): void {
		this.host.editorState.forgetSelectionSet(name)
	}

	/** Every object of a unit type there is, selected */
	selectAllOf(type: string): void {
		const objects = this.host.map.objects.filter((object) => object.type === type && this.takes({ object: object.id })).map((object) => object.id)
		this.replace({ objects })
		this.host.say(`${objects.length} selected`)
	}

	/**
	 * What is selected, as the things themselves (`EditorSelected`): copies of them as the map has them now, made
	 * again only when the selection or the map changed. What a section of the Inspector of a game's own is handed, and
	 * what its element reads again when the editor changed
	 *
	 * @beta
	 */
	selected(): EditorSelected {
		const { host } = this
		const map = host.doc.version
		if (this.copied?.version !== this.version || this.copied.map !== map) this.copied = { version: this.version, map, selected: this.copySelected() }
		return this.copied.selected
	}

	private copySelected(): EditorSelected {
		const { host } = this
		const { collections } = host.doc
		// copies: the editor changes things in place, and who reads them has to see that they changed
		const pick = <T extends { id: number }>(ids: Iterable<number>, find: (id: number) => T | undefined): T[] =>
			[...ids].flatMap((id) => {
				const found = find(id)
				return found ? [{ ...found }] : []
			})
		const out: ByCollection<{ id: number }[]> = {}
		for (const kind of BUILT_IN_COLLECTIONS) out[kind] = []
		for (const collection of collections.all()) {
			const ids = this.sets.get(collection.id)
			if (!ids?.size) continue
			const picked = pick(ids, (id) => collections.find(host.map, collection, id))
			// a kind of the game's own is there only when something of it is selected
			if (picked.length || thingKindOf(collection.id) === undefined) out[collection.id] = picked
		}
		return out as EditorSelected
	}

	/** Where something of the map is, to look at it: an object, a camp, the middle of a region, a point, a path's start, a doodad */
	whereIs(target: Named): Vec2 | undefined {
		return this.host.doc.collections.placeOf(this.host.map, target)
	}

	/** Selects something of the map, alone, with the select tool, and looks at it (unless `look` is false) */
	showTarget(target: Named, look = true): void {
		if (this.host.tool.picked.kind !== 'select') this.host.setTool({ kind: 'select' })
		this.replace({ [kindOf(target)]: [idOf(target)] })
		const at = look ? this.whereIs(target) : undefined
		if (at) this.host.framing.focusOn(at)
	}
}

/**
 * Targets gathered by their kinds, as the selection takes them (`SelectionIds`)
 *
 * @beta
 */
export function byKind(targets: Iterable<Named>): ByCollection<number[]> {
	const out: ByCollection<number[]> = {}
	for (const target of targets) (out[kindOf(target)] ??= []).push(idOf(target))
	return out
}

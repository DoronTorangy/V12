import { MAP_CREEPS, MAP_NEUTRAL, type PlayerId, type PrefabDef } from '@v12-engine/engine'
import {
	type MapClip,
	clipCount,
	named,
	type Named,
	type Pasted,
	type PrefabFile,
	type PrefabInstance,
	type PrefabParts,
	readPrefabFile,
	type SelectionIds
} from '#editor/editor/MapEditor'
import { type ByCollection, byCollectionEntries, type CollectionId, type KeptByKind, keptOf } from '#editor/editor/map/collections'
import {
	type NestedPrefab,
	overridesOf,
	ownParts,
	partsAfterWrite,
	prefabsWithin,
	type PrefabVariant,
	recordParts,
	resolvePrefabs,
	toPrefabIds
} from '#editor/editor/map/prefabs'
import { done, type EditorResult, refused, whyOf } from '#editor/editor/result'
import { type CopiedValues, OBJECT_PROPERTY_KEYS, pastedChange, readValues, sharedValues } from '#editor/editor/inspectorValues'
import { countedAll } from '#editor/editor/map/helpers'

/** What an object starts as beyond where it stands: what its type may not have */
const OBJECT_PROPERTIES: ReadonlySet<string> = new Set(OBJECT_PROPERTY_KEYS)

/** A clip's lists by kind, as the file keeps them */
const clipKept = (clip: MapClip) => clip as KeptByKind<{ id: number }[]>
import type { Vec2 } from '@v12-engine/engine'
import { deleteBrowserPrefab, loadBrowserPrefabs, saveBrowserPrefab } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'

/**
 * What the clipboard part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type ClipboardHost = Pick<
	EditorClient,
	| 'project'
	| 'bus'
	| 'camera'
	| 'changed'
	| 'changes'
	| 'clipboard'
	| 'doc'
	| 'file'
	| 'game'
	| 'input'
	| 'map'
	| 'mapFiles'
	| 'mapId'
	| 'newMap'
	| 'pack'
	| 'picking'
	| 'prefabEditing'
	| 'prefabFiles'
	| 'prefabs'
	| 'registry'
	| 'runtime'
	| 'say'
	| 'selection'
>

/**
 * Copying and pasting, here and between maps, and the game's prefabs.
 *
 * A part of the editor, as it gives it (`editor.clipboard`)
 *
 * @beta
 */
export class EditorClipboard {
	/** What was copied last, when the clipboard cannot be read */
	private clip?: MapClip

	/** @internal */
	constructor(private readonly host: ClipboardHost) {}

	/** Copies what is selected, to put it down again here or on another map; cut takes it away too */
	copySelection(cut = false): void {
		const clip = this.host.doc.batch.copy(this.host.selection.selectionIds())
		const count = clipCount(clip)
		if (!count) return
		this.clip = clip
		// on the clipboard too, as text: a map in another tab can take it
		void navigator.clipboard?.writeText(JSON.stringify(clip)).catch(() => undefined)
		if (cut) this.host.selection.deleteSelection(false)
		this.host.say(`${cut ? 'Cut' : 'Copied'} ${count === 1 ? 'one thing' : `${count} things`}`)
	}

	// ---- the Inspector's values (EQ6)

	/** The values copied last, when the clipboard cannot be read */
	private values?: CopiedValues

	/**
	 * What the things selected have alike (`CopiedValues`): every field one of them has and the others have the same,
	 * not where they stand or what they are. Things of one kind; nothing with nothing selected or several kinds
	 */
	selectedValues(): CopiedValues | undefined {
		const kinds = byCollectionEntries(this.host.selection.selectionIds())
		if (kinds.length !== 1) return undefined
		const [[of, ids]] = kinds
		const { collections } = this.host.doc
		const items = [...ids].flatMap((id) => collections.find(this.host.map, collections.get(of), id) ?? [])
		return items.length ? { kind: 'v12-values', of, values: sharedValues(items) } : undefined
	}

	/**
	 * Copies what the things selected have alike (`selectedValues`), as JSON on the clipboard (Ctrl+Shift+C): to set
	 * on other things with `pasteValues`. Refused with nothing selected, or things of several kinds
	 */
	copyValues(): EditorResult<CopiedValues> {
		const copied = this.selectedValues()
		if (!copied) return refused(this.host.selection.count() ? 'Select things of one kind to copy their values' : 'Nothing selected to copy from')
		this.values = copied
		void navigator.clipboard?.writeText(JSON.stringify(copied, null, 1)).catch(() => undefined)
		const count = Object.keys(copied.values).length
		this.host.say(count ? `Copied ${count === 1 ? 'one value' : `${count} values`}` : 'They have no value alike to copy')
		return done(copied)
	}

	/**
	 * Sets values copied (`copyValues`, or `text`: the clipboard's when left out, a plain object of fields too) on
	 * everything selected, as one step (Ctrl+Shift+V): on things of the kind they came from every one, on others the
	 * fields they have. What was mixed was not copied, and is left as it is
	 */
	async pasteValues(text?: string): Promise<EditorResult<number>> {
		let copied: (Pick<CopiedValues, 'values'> & { of?: CollectionId }) | undefined = text === undefined ? this.values : readValues(text)
		if (text === undefined) {
			try {
				copied = readValues(await navigator.clipboard?.readText()) ?? copied
			} catch {
				// the clipboard not to be read: the values copied here last
			}
		}
		if (!copied || !Object.keys(copied.values).length) return refused('No values have been copied')
		const { doc, map } = this.host
		const changes: [CollectionId, { id: number; change: Record<string, unknown> }[]][] = byCollectionEntries(this.host.selection.selectionIds()).map(
			([kind, ids]) => [
				kind,
				[...ids].flatMap((id) => {
					const item = doc.collections.find(map, doc.collections.get(kind), id)
					const change = item && pastedChange(item, copied!.values, copied!.of === undefined || copied!.of === kind)
					// an object takes no property its type has not (a level for what is no hero)
					if (change && kind === 'objects') {
						const type = (item as unknown as { type: string }).type
						const properties = new Set<string>(doc.objects.properties(type))
						for (const key of Object.keys(change)) if (OBJECT_PROPERTIES.has(key) && !properties.has(key)) delete change[key]
					}
					return change && Object.keys(change).length ? [{ id, change }] : []
				})
			]
		)
		const count = changes.reduce((sum, [, list]) => sum + list.length, 0)
		if (!count) return refused(this.host.selection.count() ? 'They have those values already' : 'Nothing selected to paste onto')
		doc.run(`Paste values onto ${countedAll(changes.map(([kind, list]) => [doc.collections.get(kind), list.length]))}`, () => {
			for (const [kind, list] of changes) {
				const writer = doc.writerOf(kind)
				for (const { id, change } of list) writer.set(id, change)
			}
			doc.changed()
		})
		this.host.changed()
		this.host.say(`Pasted values onto ${count === 1 ? 'one thing' : `${count} things`}`)
		return done(count)
	}

	/** Copies of everything selected, of every kind, to the side and selected in the originals' place: one step */
	duplicateSelection(): EditorResult<Pasted> {
		const made = this.host.doc.batch.duplicateAll(this.host.selection.selectionIds())
		if (!pastedCount(made))
			return refused(
				clipCount(this.host.doc.batch.copy(this.host.selection.selectionIds()))
					? 'There is no room next to it for a copy'
					: 'Nothing selected to copy'
			)
		this.selectMade(made)
		return done(made)
	}

	/** What a paste or a duplicate made, of every kind, selected and shown */
	private selectMade(made: Pasted): void {
		this.host.selection.replace(made)
		this.host.changed()
	}

	/** Puts down what was copied where the pointer is, or in the middle of the view, selected */
	async paste(): Promise<EditorResult<Pasted>> {
		let clip = this.clip
		try {
			const data = JSON.parse((await navigator.clipboard?.readText()) ?? '')
			if (data?.kind === 'v12-clip') clip = data as MapClip
		} catch {
			// nothing that is a copy on the clipboard: what was copied here last
		}
		if (!clip) return refused('Nothing has been copied')
		const at = (this.host.input.pointer && this.host.picking.groundAt(this.host.input.pointer.x, this.host.input.pointer.y)) ?? {
			...this.host.camera.focus
		}
		const made = this.host.doc.batch.paste(clip, at)
		this.selectMade(made)
		const count = pastedCount(made)
		const copied = clipCount(clip)
		this.host.say(count < copied ? `Pasted ${count} of ${copied}: the rest does not fit there, or is not of this game` : `Pasted ${count}`)
		return done(made)
	}

	/** A prefab of the game's by its name, as it was saved */
	prefab(name: string): MapClip | undefined {
		return this.host.prefabFiles.get(name)?.contents
	}

	/** A prefab's file by its name, as the editor has it */
	prefabFile(name: string): PrefabFile | undefined {
		return this.host.prefabFiles.get(name)
	}

	/** Reads the game's prefabs again */
	async loadPrefabs(): Promise<void> {
		const found = new Map<string, PrefabFile>()
		const take = (name: string, data: unknown) => {
			const file = readPrefabFile(data, name)
			if (file) found.set(name, file)
		}
		if (this.host.project.has()) {
			for (const { name, clip } of await this.host.project.listPrefabs(this.host.game).catch(() => [])) take(name, clip)
		} else for (const [name, clip] of Object.entries(await loadBrowserPrefabs(this.host.game, this.host.runtime.storage))) take(name, clip)
		// the game's own, from code: placed as any, never written to
		for (const def of this.host.registry.prefabs.all())
			if (!found.has(def.id)) found.set(def.id, prefabFileOfDef(def, this.host.map.players[0]?.id ?? MAP_NEUTRAL))
		this.readThrough(found)
		this.host.changes.mark('files')
	}

	/** The prefabs kept as the editor works with them: variants and prefabs with prefabs inside read through their sources (`resolvePrefabs`) */
	private readThrough(files: ReadonlyMap<string, PrefabFile>): void {
		this.host.prefabFiles = resolvePrefabs(files)
		this.host.prefabs = new Map([...this.host.prefabFiles].map(([name, file]) => [name, file.contents]))
	}

	/** Writes a prefab's file (the project's, or this browser's) and keeps it: the version one past what there was, its tags kept */
	private async writePrefab(
		name: string,
		contents: MapClip,
		more: {
			tags?: string[]
			version?: number
			variation?: PrefabFile['variation']
			ground?: PrefabFile['ground'] | null
			variant?: PrefabVariant | null
			prefabs?: NestedPrefab[] | null
		} = {}
	): Promise<PrefabFile> {
		const was = this.host.prefabFiles.get(name)
		if (was?.fromCode) throw new Error(`The prefab ${name} is the game's own, in code: it is not written to from here`)
		const file: PrefabFile = { name, version: more.version ?? (was?.version ?? 0) + 1, contents }
		// a variant's source and the prefabs inside it: as given, as they were, or none
		const variant = more.variant === null ? undefined : (more.variant ?? was?.variant)
		if (variant) file.variant = variant
		const prefabs = more.prefabs === null ? undefined : (more.prefabs ?? was?.prefabs)
		if (prefabs?.length) file.prefabs = prefabs
		const tags = more.tags ?? was?.tags
		if (tags?.length) file.tags = tags
		const variation = more.variation ?? was?.variation
		if (variation && Object.keys(variation).length) file.variation = variation
		// the ground: as given, as it was, or none
		const ground = more.ground === null ? undefined : (more.ground ?? was?.ground)
		if (ground) file.ground = ground
		if (this.host.project.has()) {
			const { file: path } = await this.host.project.savePrefab(this.host.game, name, file)
			this.host.say(`Saved the prefab ${name} (version ${file.version}) in ${path}`)
		} else {
			await saveBrowserPrefab(this.host.game, name, file, this.host.runtime.storage)
			this.host.say(`Saved the prefab ${name} (version ${file.version}) in this browser`)
		}
		// read through again: the prefabs made of this one follow it
		this.readThrough(new Map([...this.host.prefabFiles, [name, file]]))
		return this.host.prefabFiles.get(name)!
	}

	/** Why a prefab may not be written holding these: one that would hold itself, through them or what they are made of */
	private holdsItself(name: string, prefabs: readonly string[]): string | undefined {
		const read = (of: string) => this.host.prefabFiles.get(of)
		for (const inner of prefabs) {
			const file = read(inner)
			if (inner === name || (file && prefabsWithin(file, read).has(name))) return `The prefab ${name} would hold itself, through ${inner}`
		}
		return undefined
	}

	/** Saves what is selected as a prefab of the game's, under a name, to put down again on any of its maps; with the ground under it when asked */
	async savePrefab(name: string, options: { ground?: boolean } = {}): Promise<EditorResult<PrefabFile>> {
		// the selection is an instance of this very prefab: that is Apply
		const instance = this.host.clipboard.prefabInstanceSelected()
		if (instance && instance.prefab === name) return this.applyPrefabInstance(instance.id)
		const ids = this.host.selection.selectionIds()
		const { doc } = this.host
		// a whole instance among what is selected is a prefab inside this one; the rest are its own parts
		const inside = doc.prefabs.wholeInstances(ids)
		const { middle } = doc.batch.copied(ids)
		const theirs = new Map<CollectionId, Set<number>>()
		for (const instance of inside)
			for (const [kind, of] of byCollectionEntries(doc.prefabs.instanceParts(instance)))
				for (const id of of) (theirs.get(kind) ?? theirs.set(kind, new Set()).get(kind)!).add(id)
		const own: ByCollection<number[]> = {}
		for (const [kind, of] of byCollectionEntries(ids)) own[kind] = [...of].filter((id) => !theirs.get(kind)?.has(id))
		const clip = doc.batch.copied(own, middle).clip
		const prefabs = inside.map((instance, i) => doc.prefabs.nestedOf(instance, i + 1, middle))
		if (!clipCount(clip) && !prefabs.length) return refused('Select what the prefab is made of first')
		const loop = this.holdsItself(
			name,
			prefabs.map((nested) => nested.prefab)
		)
		if (loop) return refused(loop)
		try {
			const ground = options.ground ? doc.prefabs.copyGround(ids) : undefined
			const file = await this.writePrefab(name, clip, { ground: ground ?? null, variant: null, prefabs: prefabs.length ? prefabs : null })
			this.host.changes.mark('files')
			return done(file)
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/**
	 * The prefab opened on a stage of its own: a small flat map with the prefab's parts on it, in the place of the map,
	 * which is kept and comes back with `leavePrefab`. Save writes the prefab (a version on, the prefab's own ids of
	 * its parts kept, so that instances follow part by part)
	 */
	editPrefab(name: string): EditorResult {
		const { host } = this
		const file = host.prefabFiles.get(name)
		if (!file) return refused(`There is no prefab ${name}`)
		if (host.prefabEditing) return refused(`The prefab ${host.prefabEditing.name} is open already: go back to the map first`)
		const kept = { map: host.map, id: host.mapId, file: host.file, pack: host.pack, history: host.doc.history, files: host.mapFiles.mark() }
		// a stage big enough for the prefab, with room around it
		const size = Math.max(48, Math.ceil(Math.max(...spanOf(file.contents)) * 2 + 16))
		const stage = host.newMap(size)
		stage.name = `Prefab: ${name}`
		if (!host.mapFiles.open(stage, undefined, undefined, {})) return refused('The map open was kept: the prefab is not opened over it')
		const parts: PrefabParts = {}
		const middle = { x: size / 2, z: size / 2 }
		// a variant is shown as it is placed, its source's parts with it; a prefab with prefabs inside, its own parts and each of those as an instance
		const nested: Record<number, number> = {}
		if (file.variant || !file.prefabs?.length) host.doc.batch.paste(file.contents, middle, recordParts(parts))
		else {
			host.doc.batch.paste(file.own ?? file.contents, middle, recordParts(parts))
			for (const inner of file.prefabs) {
				const of = host.prefabFiles.get(inner.prefab)
				const placed = of && host.doc.prefabs.placeNested(of, inner, middle)
				if (placed) nested[placed.id] = inner.id
			}
		}
		host.mapFiles.saved()
		// each part's chance to be placed, by the stage's id of it, from the file's
		const chance: Record<string, Record<number, number>> = {}
		for (const [kind, chances] of Object.entries(file.variation?.chance ?? {})) {
			const map = kind === 'things' ? undefined : keptOf(parts, kind as CollectionId)
			for (const [local, value] of Object.entries(chances ?? {}))
				if (map?.[Number(local)] !== undefined) (chance[kind] ??= {})[map[Number(local)]] = value
		}
		host.prefabEditing = { name, parts, kept, at: middle, chance, turn: file.variation?.turn, nested }
		host.camera.lookAt({ x: size / 2, z: size / 2 })
		host.say(`Editing the prefab ${name}: Save writes it back, a version on; Back returns to ${kept.map.name}`)
		host.changes.mark('map', 'files')
		return done()
	}

	/** Back from the prefab's stage to the map that was open, as it was */
	leavePrefab(): void {
		const { host } = this
		const editing = host.prefabEditing
		if (!editing) return
		const { kept } = editing
		host.prefabEditing = undefined
		// with the history it had: what was done on the map can still be undone
		host.mapFiles.open(kept.map, kept.id, kept.file, kept.pack, kept.history)
		host.mapFiles.restore(kept.files)
		host.say(`Back to ${kept.map.name}`)
		host.changes.mark('map', 'files')
	}

	/** The prefab's stage written back as the prefab: everything on the stage, under the prefab's ids where they were its parts */
	async savePrefabStage(): Promise<EditorResult<PrefabFile>> {
		const { host } = this
		const editing = host.prefabEditing
		if (!editing) return refused('No prefab is open on a stage of its own')
		const { map, doc } = host
		const was = host.prefabFiles.get(editing.name)
		// everything on the stage, of every kind
		const all: ByCollection<number[]> = {}
		for (const collection of doc.collections.all()) all[collection.id] = collection.list(map).map((item) => item.id)
		// a variant keeps its source's middle, so that only what was changed is set apart from it; the rest are written around their own
		const { middle } = was?.variant ? { middle: editing.at } : doc.batch.copied(all)
		// the instances on the stage, of a prefab that is no variant: the prefabs inside it, under the ids they had
		const inside = was?.variant ? [] : doc.prefabs.prefabInstances()
		const ownIds: ByCollection<number[]> = {}
		for (const [kind, ids] of byCollectionEntries(all)) {
			const theirs = new Set(inside.flatMap((instance) => [...(doc.prefabs.instanceParts(instance)[kind] ?? [])]))
			ownIds[kind] = ids.filter((id) => !theirs.has(id))
		}
		let nextNested = Object.values(editing.nested ?? {}).reduce((max, id) => Math.max(max, id), 0) + 1
		const prefabs = inside.map((instance) => doc.prefabs.nestedOf(instance, editing.nested?.[instance.id] ?? nextNested++, middle))
		const loop = this.holdsItself(
			editing.name,
			prefabs.map((nested) => nested.prefab)
		)
		if (loop) return refused(loop)
		const contents = doc.batch.copied(ownIds, middle).clip
		// under the prefab's own ids: a part the stage was made with keeps its id, a part added gets a new one
		toPrefabIds(contents, editing.parts)
		// how placements vary: the turn as the file had it, each part's chance by the file's id of it
		const variation: NonNullable<PrefabFile['variation']> = {}
		if (editing.turn) variation.turn = editing.turn
		for (const [kind, chances] of Object.entries(editing.chance)) {
			const list = keptOf(clipKept(contents), kind as CollectionId)
			const stageIds = ownIds[kind as CollectionId]
			if (!list || !stageIds) continue
			// the file's ids were given in the order of the stage's: pair them by place in the list
			const byStage = new Map(stageIds.map((stageId, i) => [stageId, list[i]?.id]))
			for (const [stageId, value] of Object.entries(chances)) {
				const local = byStage.get(Number(stageId))
				if (local !== undefined && value < 1)
					((variation.chance ??= {}) as Record<string, Record<number, number>>)[kind] = {
						...((variation.chance as Record<string, Record<number, number>>)[kind] ?? {}),
						[local]: value
					}
			}
		}
		try {
			const more = Object.keys(variation).length ? { variation } : {}
			const file = was?.variant
				? await this.writeVariant(editing.name, contents, more)
				: await this.writePrefab(editing.name, contents, { ...more, prefabs: prefabs.length ? prefabs : null })
			// the stage's parts are the file's now, by the ids just given; its instances the prefabs inside it, by theirs
			editing.parts = was?.variant
				? partsAfterWrite(file.contents, editing.parts, all)
				: partsAfterWrite(file.own ?? file.contents, editing.parts, ownIds)
			editing.nested = Object.fromEntries(inside.map((instance, i) => [instance.id, prefabs[i].id]))
			host.mapFiles.saved()
			host.changes.mark('map', 'files')
			return done(file)
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/**
	 * A variant of a prefab under a name of its own, at version 1: its source's parts, nothing set apart yet. Edited on
	 * its stage (or an instance of it applied), what is changed of the source is written as its overrides; the source
	 * changed, the variant follows it
	 */
	async makeVariant(of: string, as: string): Promise<EditorResult<PrefabFile>> {
		const { host } = this
		const source = host.prefabFiles.get(of)
		if (!source) return refused(`There is no prefab ${of}`)
		if (host.prefabFiles.has(as)) return refused(`There is a prefab ${as} already`)
		try {
			const file = await this.writePrefab(
				as,
				{ kind: 'v12-clip', objects: [], camps: [], regions: [], points: [], paths: [], doodads: [] },
				{
					tags: source.tags,
					version: 1,
					variant: { of },
					prefabs: null,
					ground: source.ground ?? null
				}
			)
			host.changes.mark('files')
			return done(file)
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/** A variant written from what it is as a whole now (around its source's middle, under the source's ids of its parts): what it sets apart from the source, leaves out of it and adds */
	private async writeVariant(
		name: string,
		now: MapClip,
		more: { variation?: PrefabFile['variation']; ground?: PrefabFile['ground'] } = {}
	): Promise<PrefabFile> {
		const was = this.host.prefabFiles.get(name)
		const variant = was?.variant
		if (!variant) throw new Error(`The prefab ${name} is no variant`)
		const source = this.host.prefabFiles.get(variant.of)
		if (!source) throw new Error(`The prefab ${name} is a variant of ${variant.of}, which has no file: it is not written until that is back`)
		const { over, without, added } = overridesOf(source.contents, now)
		return this.writePrefab(name, added, {
			...more,
			variant: { of: variant.of, ...(Object.keys(over).length && { over }), ...(Object.keys(without).length && { without }) }
		})
	}

	/** The prefab under another name: its file moved, its instances on this map told, its tags kept */
	async renamePrefab(from: string, to: string, tags?: string[]): Promise<EditorResult> {
		const { host } = this
		const file = host.prefabFiles.get(from)
		if (!file) return refused(`There is no prefab ${from}`)
		if (to !== from && host.prefabFiles.has(to)) return refused(`There is a prefab ${to} already`)
		try {
			const own = file.own ?? file.contents
			if (to === from) {
				if (tags) await this.writePrefab(from, own, { tags, version: file.version })
			} else {
				await this.writePrefab(to, own, {
					tags: tags ?? file.tags,
					version: file.version,
					variant: file.variant ?? null,
					prefabs: file.prefabs ?? null
				})
				if (this.host.project.has()) await this.host.project.deletePrefab(host.game, from)
				else await deleteBrowserPrefab(host.game, from, host.runtime.storage)
				host.prefabFiles.delete(from)
				host.prefabs.delete(from)
				this.readThrough(host.prefabFiles)
				host.doc.prefabs.renamePrefabInstances(from, to)
				if (host.prefabEditing?.name === from) host.prefabEditing.name = to
				// the variants of it and the prefabs that hold it name it by its new name, their versions kept
				for (const other of [...host.prefabFiles.values()]) {
					const named = other.variant?.of === from || other.prefabs?.some((nested) => nested.prefab === from)
					if (!named || other.fromCode) continue
					await this.writePrefab(other.name, other.own ?? other.contents, {
						version: other.version,
						variant: other.variant ? { ...other.variant, of: other.variant.of === from ? to : other.variant.of } : null,
						prefabs: other.prefabs?.map((nested) => (nested.prefab === from ? { ...nested, prefab: to } : nested)) ?? null
					})
				}
				this.readThrough(host.prefabFiles)
				host.say(`Renamed the prefab ${from} to ${to}`)
			}
			host.changed()
			return done()
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/** A copy of the prefab under another name, at version 1 */
	async duplicatePrefab(name: string, as: string): Promise<EditorResult<PrefabFile>> {
		const { host } = this
		const file = host.prefabFiles.get(name)
		if (!file) return refused(`There is no prefab ${name}`)
		if (host.prefabFiles.has(as)) return refused(`There is a prefab ${as} already`)
		try {
			const copy = await this.writePrefab(as, structuredClone(file.own ?? file.contents), {
				tags: file.tags,
				version: 1,
				variant: file.variant ?? null,
				prefabs: file.prefabs ?? null
			})
			host.changes.mark('files')
			return done(copy)
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/** A prefab's file taken away (its instances stay, and say they have no file). Nothing when there is none */
	async deletePrefab(name: string): Promise<EditorResult> {
		if (!this.host.prefabFiles.has(name)) return refused(`There is no prefab ${name}`)
		try {
			if (this.host.project.has()) await this.host.project.deletePrefab(this.host.game, name)
			else await deleteBrowserPrefab(this.host.game, name, this.host.runtime.storage)
			this.host.prefabFiles.delete(name)
			this.host.prefabs.delete(name)
			// what was made of it says so, in Problems
			this.readThrough(this.host.prefabFiles)
			this.host.say(`Deleted the prefab ${name}`)
			this.host.changes.mark('files')
			return done()
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/**
	 * A prefab put down with its middle at a point, turned and sized as said, as an instance that stays linked to the
	 * prefab (`PrefabInstance`): moved as one, brought up to the prefab's new versions (`updatePrefabInstance`), its
	 * changes written back (`applyPrefabInstance`), let go (`unpackPrefabInstance`). Its parts are selected after
	 */
	placePrefab(
		name: string,
		at: Vec2,
		pose: { turn?: number; scale?: number; without?: Partial<Record<string, number[]>> } = {}
	): EditorResult<PrefabInstance> {
		const file = this.host.prefabFiles.get(name)
		if (!file) return refused(`There is no prefab ${name}`)
		const instance = this.host.doc.prefabs.placePrefab(file, at, pose)
		if (!instance) return refused('None of it fits there')
		this.host.clipboard.selectPrefabInstance(instance.id)
		this.host.changed()
		this.host.bus.emit('prefab.placed', { instance: instance.id, prefab: name })
		return done(instance)
	}

	/** The instance brought to its prefab's version, the designer's changes kept */
	updatePrefabInstance(id: number): EditorResult {
		const instance = this.host.doc.prefabs.prefabInstance(id)
		const file = instance && this.host.prefabFiles.get(instance.prefab)
		if (!instance || !file) return refused(instance ? `The prefab ${instance.prefab} has no file` : 'There is no such instance')
		this.host.doc.prefabs.updatePrefab(instance, file, { overrides: true })
		this.host.clipboard.selectPrefabInstance(id)
		this.host.changed()
		this.host.bus.emit('prefab.updated', { instance: id, prefab: instance.prefab })
		return done()
	}

	/** The instance made anew from its prefab where it stands: the designer's changes dropped */
	revertPrefabInstance(id: number): EditorResult {
		const instance = this.host.doc.prefabs.prefabInstance(id)
		const file = instance && this.host.prefabFiles.get(instance.prefab)
		if (!instance || !file) return refused(instance ? `The prefab ${instance.prefab} has no file` : 'There is no such instance')
		this.host.doc.prefabs.updatePrefab(instance, file, { overrides: false })
		this.host.clipboard.selectPrefabInstance(id)
		this.host.changed()
		this.host.bus.emit('prefab.updated', { instance: id, prefab: instance.prefab })
		return done()
	}

	/** The instance as it stands written back as the prefab: every other instance of it is behind then */
	async applyPrefabInstance(id: number): Promise<EditorResult<PrefabFile>> {
		const instance = this.host.doc.prefabs.prefabInstance(id)
		if (!instance) return refused('There is no such instance')
		try {
			const ground = this.host.doc.prefabs.groundForApply(instance)
			const was = this.host.prefabFiles.get(instance.prefab)
			const local = this.host.doc.prefabs.applyPrefab(instance)
			// a variant is written as what it sets apart from its source; a prefab with prefabs inside, its own parts (each inside one is its own prefab's)
			const file = was?.variant
				? await this.writeVariant(instance.prefab, local, ground ? { ground } : {})
				: await this.writePrefab(instance.prefab, was?.prefabs?.length ? ownParts(local) : local, ground ? { ground } : {})
			this.host.doc.prefabs.appliedPrefab(instance, file)
			this.host.changed()
			this.host.bus.emit('prefab.updated', { instance: id, prefab: instance.prefab })
			return done(file)
		} catch (error) {
			return refused(whyOf(error))
		}
	}

	/** The instance forgotten: its parts stay as plain things */
	unpackPrefabInstance(id: number): EditorResult {
		const instance = this.host.doc.prefabs.prefabInstance(id)
		if (!instance) return refused('There is no such instance')
		this.host.doc.prefabs.unpackPrefab(instance)
		this.host.changed()
		return done()
	}

	/** An instance's parts selected, of every kind, and nothing else */
	selectPrefabInstance(id: number): void {
		const instance = this.host.doc.prefabs.prefabInstance(id)
		if (!instance) return
		this.host.selection.replace(this.host.doc.prefabs.instanceParts(instance))
	}

	/** Every instance of a prefab selected */
	selectPrefabInstances(name: string): void {
		const parts = this.host.doc.prefabs.prefabInstancesOf(name).map((instance) => this.host.doc.prefabs.instanceParts(instance))
		const all: ByCollection<number[]> = {}
		for (const part of parts) for (const [kind, ids] of byCollectionEntries(part)) (all[kind] ??= []).push(...ids)
		this.host.selection.replace(all)
	}

	/** The one instance whose parts are what is selected, all of them and nothing else, if the selection is that */
	prefabInstanceSelected(): PrefabInstance | undefined {
		const { host } = this
		if (!host.selection.count()) return undefined
		// the instance of the first selected thing; then every selected thing is its, and every part of its is selected
		const first = firstTarget(host.selection.selectionIds())
		const instance = first && host.doc.prefabs.instanceOf(first)
		if (!instance) return undefined
		const parts = new Map(byCollectionEntries(host.doc.prefabs.instanceParts(instance)))
		const none = new Set<number>()
		const chosen = host.selection.selectionIds()
		for (const kind of new Set([...parts.keys(), ...(Object.keys(chosen) as CollectionId[])])) {
			const ids = [...(parts.get(kind) ?? [])]
			const selected = chosen[kind] ?? none
			if (ids.length !== selected.size || !ids.every((id) => selected.has(id))) return undefined
		}
		return instance
	}
}

/** A prefab of the game's own, in code, as a file the editor lists read-only: its objects for the first player where they say `'owner'` */
function prefabFileOfDef(def: PrefabDef, owner: PlayerId): PrefabFile {
	const contents = typeof def.contents === 'function' ? def.contents({ x: 0, z: 0 }, undefined as never) : def.contents
	let id = 1
	const clip: MapClip = {
		kind: 'v12-clip',
		objects: (contents.objects ?? []).map((object) => ({
			id: id++,
			type: object.type,
			owner:
				object.owner === 'neutral' ? MAP_NEUTRAL : object.owner === 'creeps' ? MAP_CREEPS : typeof object.owner === 'number' ? object.owner : owner,
			x: object.x,
			z: object.z,
			facing: object.facing ?? 0,
			scale: object.scale ?? 1,
			...(object.look !== undefined && { look: object.look }),
			...(object.name !== undefined && { name: object.name }),
			...(object.health !== undefined && { health: object.health }),
			...(object.underConstruction && { underConstruction: true })
		})),
		camps: (contents.camps ?? []).map((camp) => ({
			id: id++,
			x: camp.x,
			z: camp.z,
			units: [...camp.units],
			...(camp.name !== undefined && { name: camp.name })
		})),
		regions: (contents.areas ?? []).map((area) => ({ id: id++, name: area.id, shape: structuredClone(area.shape) })),
		points: [],
		paths: [],
		doodads: []
	}
	// the prefabs inside it, by their ids: read through as the files' are
	const prefabs: NestedPrefab[] = (contents.prefabs ?? []).map((inside, i) => ({
		id: i + 1,
		prefab: inside.prefab,
		x: inside.x,
		z: inside.z,
		...(inside.facing && { turn: inside.facing }),
		...(inside.scale !== undefined && inside.scale !== 1 && { scale: inside.scale })
	}))
	return { name: def.id, version: 1, contents: clip, fromCode: true, ...(prefabs.length && { prefabs }) }
}

/** How far a prefab's contents reach from its middle, along x and z */
function spanOf(clip: MapClip): [number, number] {
	let x = 1
	let z = 1
	const reach = (p: { x: number; z: number }) => {
		x = Math.max(x, Math.abs(p.x) + 2)
		z = Math.max(z, Math.abs(p.z) + 2)
	}
	for (const list of [
		clip.objects,
		clip.camps,
		clip.points,
		clip.doodads,
		clip.lights ?? [],
		clip.fx ?? [],
		clip.decals ?? [],
		...Object.values(clip.things ?? {})
	])
		for (const p of list) reach(p)
	for (const region of clip.regions) reach(region.shape)
	for (const path of clip.paths) for (const p of path.points) reach(p)
	return [x, z]
}

/** The first thing of a selection, as a target: of the first kind something is selected of */
function firstTarget(ids: SelectionIds): Named | undefined {
	for (const [kind, of] of byCollectionEntries(ids)) for (const id of of) return named(kind, id)
	return undefined
}

/** How many things a paste or a duplicate made, of every kind */
function pastedCount(made: Pasted): number {
	return byCollectionEntries(made).reduce((sum, [, list]) => sum + list.length, 0)
}

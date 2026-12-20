import type { GameMap } from '@v12-engine/engine'
import type { CameraPose } from '@v12-engine/client'
import type { Named } from './types'
import { collectionOfKey, named } from './collections'
import type { PrefabInstance } from './prefabs'
import type { TerrainRules } from './terrainRules'

/*
 * What the editor keeps of its own with a map (master plan FC1, design review D11): which things are hidden or locked
 * by id, the groups things are put in, the views on the keys, the selections kept by name (EQ4) and the instances of
 * prefabs, in the map's editor table
 * (`GameMap.editor`). Saved with the map, read by no game (`withoutEditor` takes it away as the map is played); the
 * engine never looks inside. `EditorState` reads and writes what is hidden, locked, grouped and viewed, and holds what
 * is not saved: what is isolated (everything but a few hidden, until Escape). The prefabs' area keeps the instances.
 */

/**
 * A group of things on the map, a folder of the Hierarchy: selected as one, hidden or locked as one, nested one
 * level under another
 *
 * @beta
 */
export interface EditorGroup {
	/** The group's id, its identity in `EditorMapData.groups` */
	id: number
	/** What the group is called in the Hierarchy */
	name: string
	/** The things in the group, each by its kind and id */
	members: Named[]
	/** The group it is in, by id */
	parent?: number
}

/**
 * A selection kept with the map by a name (EQ4), to select again: Ctrl+Alt and a key from 1 to 9 keeps the selection
 * on that key, Alt and the key selects it again, and the Hierarchy lists them. No step of the history, as the views
 *
 * @beta
 */
export interface EditorSelectionSet {
	/** What it is called: what selects it again by name */
	name: string
	/** The key from 1 to 9 it is on, where it is on one */
	key?: number
	/** What it selects */
	ids: Named[]
}

/**
 * The editor's own, kept with a map (`GameMap.editor`): what is hidden and locked, the groups and the views, which are
 * no step of the history (an undo does not bring them back), and the instances of prefabs, which are
 *
 * @beta
 */
export interface EditorMapData {
	/** The things hidden by themselves; not the ones hidden by isolating */
	hidden?: Named[]
	/** The things locked against being picked and edited */
	locked?: Named[]
	/** The groups of the Hierarchy */
	groups?: EditorGroup[]
	/** Views kept on the keys 1 to 9 (Ctrl and the key keeps one, the key goes back to it), by the key */
	views?: Record<string, CameraPose>
	/** Selections kept by name (`EditorSelectionSet`), to select again: on Alt and a key, in the Hierarchy */
	selections?: EditorSelectionSet[]
	/** The prefabs placed on the map, each with the parts it put down (`PrefabInstance`) */
	prefabs?: PrefabInstance[]
	/** The bands that paint the tiles by height and slope, and whether they are kept live (`TerrainRulesArea`, MF6) */
	terrainRules?: TerrainRules
}

/**
 * One key for a thing of the map: `object:12`, `thing:spawn:3`
 *
 * @internal
 */
export function targetKey(target: Named): string {
	if ('thing' in target) return `thing:${target.kind}:${target.thing}`
	const [kind, id] = Object.entries(target)[0]
	return `${kind}:${id}`
}

/**
 * The thing a key names (`targetKey`), or nothing for a key that is none
 *
 * @internal
 */
export function targetFromKey(key: string): Named | undefined {
	const parts = key.split(':')
	if (parts[0] === 'thing' && parts.length === 3) {
		const thing = Number(parts[2])
		return Number.isFinite(thing) ? { thing, kind: parts[1] } : undefined
	}
	if (parts.length !== 2) return undefined
	const id = Number(parts[1])
	const kind = collectionOfKey(parts[0])
	return Number.isFinite(id) && kind ? named(kind, id) : undefined
}

/**
 * What the editor keeps with a map (`GameMap.editor`), as it is: nothing of it for a map with none
 *
 * @internal
 */
export const editorDataOf = (map: Pick<GameMap, 'editor'>): EditorMapData => (map.editor as EditorMapData | undefined) ?? {}

/**
 * Writes a part of what the editor keeps with a map: nothing, or an empty list, takes it out, and a table left empty
 * goes. No step of the history by itself: the history keeps the instances of prefabs it is told of
 *
 * @internal
 */
export function writeEditorData<K extends keyof EditorMapData>(map: Pick<GameMap, 'editor'>, part: K, value: EditorMapData[K]): void {
	const table: EditorMapData = { ...editorDataOf(map) }
	const empty = value === undefined || (Array.isArray(value) ? !value.length : !Object.keys(value).length)
	if (empty) delete table[part]
	else table[part] = value
	if (Object.keys(table).length) map.editor = table as Record<string, unknown>
	else delete map.editor
}

const keysOf = (targets: readonly Named[] | undefined): Set<string> => new Set((targets ?? []).map(targetKey))

/**
 * The editor's own over a map: what is hidden or locked by id (kept with the map), what is isolated (not kept), and
 * the groups. Every change is written to the map's editor table (`GameMap.editor`, no step of the history), the map
 * told it `changed`, and redrawn through `redraw`
 *
 * @beta
 */
export class EditorState {
	/** Goes up on every change: what caches by what is hidden keys on it */
	version = 0
	private isolated?: Set<string>

	constructor(
		private readonly host: {
			map: () => Pick<GameMap, 'editor'>
			/** The map was written to: it counts as changed, to be saved */
			changed: () => void
			/** What is drawn and picked changed */
			redraw: () => void
		}
	) {}

	/** The editor's own data kept with the map, read fresh from it */
	data(): EditorMapData {
		return editorDataOf(this.host.map())
	}

	private put(next: EditorMapData): void {
		const map = this.host.map()
		for (const part of ['hidden', 'locked', 'groups', 'views', 'selections'] as const) writeEditorData(map, part, next[part])
		this.host.changed()
		this.version++
		this.host.redraw()
	}

	// ---- hidden, locked, isolated

	/** Whether a thing is not drawn and not picked: hidden by itself, or outside what is isolated */
	isHidden(target: Named): boolean {
		const key = targetKey(target)
		if (this.isolated && !this.isolated.has(key)) return true
		return keysOf(this.data().hidden).has(key)
	}

	/** Whether a thing is drawn but not picked */
	isLocked(target: Named): boolean {
		return keysOf(this.data().locked).has(targetKey(target))
	}

	/** Hides things, or shows them again */
	setHidden(targets: Iterable<Named>, hidden: boolean): void {
		this.put({ ...this.data(), hidden: this.toggled(this.data().hidden, targets, hidden) })
	}

	/** Locks things, or lets them go */
	setLocked(targets: Iterable<Named>, locked: boolean): void {
		this.put({ ...this.data(), locked: this.toggled(this.data().locked, targets, locked) })
	}

	private toggled(list: readonly Named[] | undefined, targets: Iterable<Named>, on: boolean): Named[] {
		const keys = keysOf(list)
		const out = [...(list ?? [])]
		for (const target of targets) {
			const key = targetKey(target)
			if (on && !keys.has(key)) {
				keys.add(key)
				out.push(target)
			} else if (!on && keys.has(key)) {
				keys.delete(key)
				out.splice(
					out.findIndex((each) => targetKey(each) === key),
					1
				)
			}
		}
		return out
	}

	/** The things hidden by themselves (not by isolating) */
	hidden(): Named[] {
		return [...(this.data().hidden ?? [])]
	}

	/** The things locked by themselves */
	locked(): Named[] {
		return [...(this.data().locked ?? [])]
	}

	/** Whether everything but a few is hidden now */
	get isolating(): boolean {
		return !!this.isolated
	}

	/** What is isolated: the only things drawn and picked */
	isolatedTargets(): Named[] {
		return [...(this.isolated ?? [])].map(targetFromKey).filter((target): target is Named => !!target)
	}

	/** Hides everything but these, until `stopIsolating` (not kept with the map) */
	isolate(targets: Iterable<Named>): void {
		const keys = new Set([...targets].map(targetKey))
		if (!keys.size) return
		this.isolated = keys
		this.version++
		this.host.redraw()
	}

	/** Ends isolating: everything that was hidden by it is shown again */
	stopIsolating(): void {
		if (!this.isolated) return
		this.isolated = undefined
		this.version++
		this.host.redraw()
	}

	// ---- views

	/** The view kept on a number, if there is one */
	view(key: number): CameraPose | undefined {
		const pose = this.data().views?.[String(key)]
		return pose ? { ...pose } : undefined
	}

	/** Keeps a view on a number, with the map */
	setView(key: number, pose: CameraPose): void {
		this.put({ ...this.data(), views: { ...this.data().views, [String(key)]: { ...pose } } })
	}

	/** The numbers views are kept on, in order */
	viewKeys(): number[] {
		return Object.keys(this.data().views ?? {})
			.map(Number)
			.filter((key) => Number.isInteger(key))
			.sort((a, b) => a - b)
	}

	/** Forgets the view kept on a number, or every one */
	forgetView(key?: number): void {
		const { [String(key)]: _, ...rest } = this.data().views ?? {}
		// (none left, the map's table has no views)
		this.put({ ...this.data(), views: key === undefined ? undefined : rest })
	}

	// ---- selections kept (EQ4)

	/** The selections kept with the map, in the order they were first kept */
	selectionSets(): EditorSelectionSet[] {
		return [...(this.data().selections ?? [])]
	}

	/** A selection kept, by its name or the key it is on */
	selectionSet(nameOrKey: string | number): EditorSelectionSet | undefined {
		return this.data().selections?.find((set) => (typeof nameOrKey === 'number' ? set.key === nameOrKey : set.name === nameOrKey))
	}

	/**
	 * Keeps things as a selection by a name, on a key where one is said: in the place of one of that name, and the key
	 * taken from another on it. A name is made from the key (`Selection 3`) or the count where none is given
	 */
	keepSelectionSet(targets: Iterable<Named>, options: { name?: string; key?: number } = {}): EditorSelectionSet {
		const { key } = options
		const sets = this.selectionSets()
		const onKey = key === undefined ? undefined : sets.find((set) => set.key === key)
		const name = options.name?.trim() || onKey?.name || `Selection ${key ?? sets.length + 1}`
		const set: EditorSelectionSet = { name, ...(key !== undefined && { key }), ids: [...targets] }
		// in the place of the one of its name; another on its key keeps its name and lets go of the key
		const kept = sets.map((each) => (each.name === name ? set : key !== undefined && each.key === key ? (({ key: _, ...free }) => free)(each) : each))
		this.put({ ...this.data(), selections: sets.some((each) => each.name === name) ? kept : [...kept, set] })
		return set
	}

	/** Renames a selection kept: not to the name of another */
	renameSelectionSet(name: string, to: string): void {
		const clean = to.trim()
		if (!clean || !this.selectionSet(name) || this.selectionSet(clean)) return
		this.put({ ...this.data(), selections: this.selectionSets().map((set) => (set.name === name ? { ...set, name: clean } : set)) })
	}

	/** Forgets a selection kept, by its name */
	forgetSelectionSet(name: string): void {
		if (!this.selectionSet(name)) return
		this.put({ ...this.data(), selections: this.selectionSets().filter((set) => set.name !== name) })
	}

	// ---- groups

	/** Every group, as a copy */
	groups(): EditorGroup[] {
		return [...(this.data().groups ?? [])]
	}

	/** The group of that id, or `undefined` when there is none */
	group(id: number): EditorGroup | undefined {
		return this.data().groups?.find((group) => group.id === id)
	}

	/** The group a thing is in, if any */
	groupOf(target: Named): EditorGroup | undefined {
		const key = targetKey(target)
		return this.data().groups?.find((group) => group.members.some((member) => targetKey(member) === key))
	}

	/** The groups in a group (one level), or at the top for no id */
	childGroups(parent?: number): EditorGroup[] {
		return this.groups().filter((group) => group.parent === parent)
	}

	/** The members of a group: its own, and with `deep` those of the groups in it */
	membersOf(id: number, deep = false): Named[] {
		const group = this.group(id)
		if (!group) return []
		const out = [...group.members]
		if (deep) for (const child of this.childGroups(id)) out.push(...this.membersOf(child.id, true))
		return out
	}

	/**
	 * Makes a group of things (taken out of the groups they were in), under another when said: nested one level only,
	 * so a group in a group takes no more. Called `Group n` when no name is given
	 */
	createGroup(members: Iterable<Named>, options: { name?: string; parent?: number } = {}): EditorGroup {
		const groups = this.groups()
		const id = groups.reduce((max, group) => Math.max(max, group.id), 0) + 1
		const parent =
			options.parent !== undefined && this.group(options.parent) && this.group(options.parent)!.parent === undefined ? options.parent : undefined
		const group: EditorGroup = { id, name: options.name?.trim() || `Group ${id}`, members: [...members], ...(parent !== undefined && { parent }) }
		const keys = keysOf(group.members)
		const rest = groups.map((each) => ({ ...each, members: each.members.filter((member) => !keys.has(targetKey(member))) }))
		this.put({ ...this.data(), groups: [...rest, group] })
		return group
	}

	/** Renames a group; an empty name or a missing group changes nothing */
	renameGroup(id: number, name: string): void {
		const clean = name.trim()
		if (!clean || !this.group(id)) return
		this.put({ ...this.data(), groups: this.groups().map((group) => (group.id === id ? { ...group, name: clean } : group)) })
	}

	/** Puts things in a group, out of the groups they were in */
	addToGroup(id: number, targets: Iterable<Named>): void {
		if (!this.group(id)) return
		const added = [...targets]
		const keys = keysOf(added)
		const groups = this.groups().map((group) => {
			const members = group.members.filter((member) => !keys.has(targetKey(member)))
			return group.id === id ? { ...group, members: [...members, ...added] } : { ...group, members }
		})
		this.put({ ...this.data(), groups })
	}

	/** Takes things out of whatever group they are in */
	removeFromGroups(targets: Iterable<Named>): void {
		const keys = keysOf([...targets])
		this.put({
			...this.data(),
			groups: this.groups().map((group) => ({ ...group, members: group.members.filter((member) => !keys.has(targetKey(member))) }))
		})
	}

	/** Takes a group away: its members are free, the groups in it go up a level */
	ungroup(id: number): void {
		const group = this.group(id)
		if (!group) return
		const groups = this.groups()
			.filter((each) => each.id !== id)
			.map((each) =>
				each.parent === id ? (group.parent === undefined ? (({ parent: _, ...rest }) => rest)(each) : { ...each, parent: group.parent }) : each
			)
		this.put({ ...this.data(), groups })
	}

	/** Drops what names things that are gone from the map (deleted): hidden, locked, members and the selections kept */
	prune(exists: (target: Named) => boolean): void {
		const data = this.data()
		const hidden = data.hidden?.filter(exists)
		const locked = data.locked?.filter(exists)
		const groups = data.groups?.map((group) => ({ ...group, members: group.members.filter(exists) }))
		const selections = data.selections?.map((set) => ({ ...set, ids: set.ids.filter(exists) }))
		const same =
			(hidden?.length ?? 0) === (data.hidden?.length ?? 0) &&
			(locked?.length ?? 0) === (data.locked?.length ?? 0) &&
			(groups ?? []).every((group, i) => group.members.length === data.groups![i].members.length) &&
			(selections ?? []).every((set, i) => set.ids.length === data.selections![i].ids.length)
		if (!same) this.put({ ...data, hidden, locked, groups, selections })
	}
}

import { MAP_CREEPS } from '@v12-engine/engine'
import { createEffect, createMemo, createSignal, on, untrack } from 'solid-js'
import { filterBy } from '@v12-engine/client/kit'
import type { EditorClient, EditorMenuItem, OutlineGroup } from '#editor/editor/EditorClient'
import { type EditorGroup, targetFromKey, targetKey } from '#editor/editor/map/editorData'
import { named, type Named, thingKindOf } from '#editor/editor/MapEditor'
import { referenceFromWords } from '#editor/editor/references'
import { parseSelectionQuery, type QueriedThing, queriedThing, selectionQueryMatches } from '#editor/editor/selectionQuery'
import type { HierarchySort } from '#editor/editor/prefs'

/*
 * The model of the Hierarchy's outliner (design review D18; FC1): everything on the map by kind, and the groups things
 * are put in, as one tree of nodes; searched by name, type or owner (`uses:footman` for what names a thing; by fields,
 * `owner:2 type:footman tag:ranged kind:building name:gate`, EQ4); the selections kept with the map; the
 * scene's selection the one truth, shown by the tree and set from it; each thing, group or kind hidden or locked, the
 * selection isolated; a thing or a group renamed; things put in groups. No JSX: the outliner (`Outliner`) draws it
 */

/** No more of a kind are listed than this at first: a page more each time the end asks */
const OUTLINE_LIMIT = 200
/** The kinds' rows whose name is not their group's said with a capital: the effects' group is `fx` (AP2), their row says Effects; the picture's zones' says Picture zones */
const GROUP_LABELS: Partial<Record<OutlineGroup, string>> = { fx: 'Effects', picture: 'Picture zones' }

/**
 * What things dragged out of the outliner say of themselves: the things, as keys
 *
 * @internal
 */
export const OUTLINE_DRAG = 'application/x-editor-outline'

/**
 * One thing of the map in the outliner: what it is called, and how to select it
 *
 * @internal
 */
export interface Outlined {
	/** The thing as a key (`targetKey`) */
	key: string
	/** What its row says of it: its name, type and owner, as its kind lists it */
	label: string
	/** The thing */
	target: Named
}

/**
 * A node of the outliner's tree: a kind of thing, the groups, a group, or one thing of the map
 *
 * @internal
 */
export interface OutlineNode {
	/** The node in the tree: `kind:<kind>`, `groups`, `group:<id>`, a thing's key, or `g<id>/<key>` under a group */
	id: string
	/** What its row says */
	label: string
	/** What it is: a kind of thing, the groups, a group, or a thing */
	kind: 'kind' | 'groups' | 'group' | 'item'
	/** A kind's kind of thing */
	group?: OutlineGroup
	/** A group's group */
	editorGroup?: EditorGroup
	/** How many are under it */
	count?: number
	/** A thing's thing */
	item?: Outlined
	/** What is under it, as shown */
	children?: OutlineNode[]
}

/**
 * Whether two listings show the same: the same things, called the same. Not where they are: a thing moved is listed as
 * it was, and a drag does not make the tree again (OC5)
 */
function sameListed(a: Map<OutlineGroup, Outlined[]>, b: Map<OutlineGroup, Outlined[]>): boolean {
	if (a.size !== b.size) return false
	for (const [group, before] of a) {
		const now = b.get(group)
		if (!now || now.length !== before.length) return false
		for (let i = 0; i < now.length; i++) if (now[i].key !== before[i].key || now[i].label !== before[i].label) return false
	}
	return true
}

/** Words compared as a person reads them: numbers in their order (`footman 2` before `footman 10`), case aside */
const byWords = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * The things of a kind in the order the Hierarchy is set to list them (`EditorPrefs.hierarchySort`, EQ17): as the map
 * has them, or by name (what a row says), type (then name) or owner (the map's players in their order, then neutral
 * and the creeps; then name). `thingOf` reads a thing as a search by fields does; a thing it does not know goes last
 *
 * @internal
 */
export function sortOutlined(
	items: readonly Outlined[],
	sort: HierarchySort,
	thingOf: (item: Outlined) => QueriedThing | undefined,
	players: readonly number[] = []
): Outlined[] {
	if (sort === 'map') return [...items]
	const read = new Map(items.map((item) => [item.key, thingOf(item)]))
	const nameOf = (item: Outlined) => read.get(item.key)?.name || item.label
	const typeOf = (item: Outlined) => {
		const types = read.get(item.key)?.types ?? []
		// a type by the name the game gives it, where it gives one
		return types[1] ?? types[0] ?? '\uffff'
	}
	const ownerOf = (item: Outlined) => {
		const owner = read.get(item.key)?.owner
		if (!owner) return Number.MAX_SAFE_INTEGER
		const at = players.indexOf(owner.id)
		return at === -1 ? players.length + Math.abs(owner.id) : at
	}
	const then = (a: Outlined, b: Outlined) => byWords.compare(nameOf(a), nameOf(b))
	return [...items].sort((a, b) =>
		sort === 'name' ? then(a, b) : sort === 'type' ? byWords.compare(typeOf(a), typeOf(b)) || then(a, b) : ownerOf(a) - ownerOf(b) || then(a, b)
	)
}

/** The id of a node that is one thing of the map, under its kind or under a group */
const itemId = (target: Named, group?: EditorGroup) => (group ? `g${group.id}/${targetKey(target)}` : targetKey(target))

/**
 * The thing a node's id names, under a kind or a group; nothing for a kind's or a group's node
 *
 * @internal
 */
export const outlinedTarget = (id: string): Named | undefined =>
	id.startsWith('kind:') || id.startsWith('group:') || id === 'groups' ? undefined : targetFromKey(id.replace(/^g\d+\//, ''))

/**
 * What the outliner's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type OutlinerModelHost = Pick<
	EditorClient,
	| 'changes'
	| 'doc'
	| 'editorState'
	| 'find'
	| 'groupSelection'
	| 'groupTargets'
	| 'hidden'
	| 'hideTargets'
	| 'isolateSelection'
	| 'isolating'
	| 'lockTargets'
	| 'locked'
	| 'framing'
	| 'map'
	| 'prefabFiles'
	| 'prefs'
	| 'registry'
	| 'said'
	| 'selectGroup'
	| 'selectTargets'
	| 'selectedTargets'
	| 'selection'
	| 'setName'
	| 'setPrefs'
>

/**
 * The outliner's model: the tree of what is on the map, and what its rows do
 *
 * @internal
 */
export function createOutlinerModel(editor: OutlinerModelHost) {
	/** The editor, read again as the map or the selection changes */
	const client = () => (editor.changes.of('map', 'selection'), editor)
	const [search, setSearch] = createSignal('')
	/** The order each kind's things are listed in, as the settings keep it */
	const sort = () => (editor.changes.of('prefs'), editor.prefs.hierarchySort)
	/** The kinds and groups opened */
	const [open, setOpen] = createSignal<string[]>([])
	/** How many of each kind are listed: a page more each time the end asks */
	const [limits, setLimits] = createSignal<Record<string, number>>({})
	const [focused, setFocused] = createSignal<string | null>(null)
	/** The node renamed in place now, by id */
	const [renaming, setRenaming] = createSignal<string>()
	const owner = (id: number) => client().map.players.find((player) => player.id === id)?.name ?? (id === MAP_CREEPS ? 'creeps' : 'neutral')
	/** The kinds' rows (`MapCollection.groups`): the editor's own kinds by their group's name, those of the game's by theirs */
	const groups = createMemo(
		(): { group: OutlineGroup; label: string }[] =>
			client()
				.doc.collections.all()
				.flatMap((collection) =>
					collection.groups.map((group) => ({
						group,
						label: thingKindOf(collection.id) === undefined ? (GROUP_LABELS[group] ?? group[0].toUpperCase() + group.slice(1)) : collection.words.many
					}))
				),
		[],
		{ equals: (a, b) => a.length === b.length && a.every((each, i) => each.group === b[i].group && each.label === b[i].label) }
	)
	/** The things under a row, each called as its kind says (`MapCollection.listed`) */
	const items = (group: OutlineGroup): Outlined[] => {
		const { map, doc: mapEditor } = client()
		const collection = mapEditor.collections.all().find((each) => each.groups.includes(group))
		if (!collection) return []
		const many = collection.groups.length > 1
		return collection.list(map).flatMap((item) => {
			if (many && collection.groupOf(item) !== group) return []
			const target = named(collection.id, item.id)
			return [{ key: targetKey(target), label: collection.listed(item, owner), target }]
		})
	}
	/** `uses:footman`, `uses:Gate`: what names the thing, by what a click on each selects (FB4); nothing for another search */
	const usesOf = createMemo((): Set<string> | undefined => {
		const text = search()
		if (!/^uses:/i.test(text)) return undefined
		const ref = referenceFromWords(text.slice('uses:'.length), { map: client().map, registry: editor.registry, prefabs: editor.prefabFiles })
		return new Set((ref ? editor.find(ref) : []).flatMap((use) => (use.select ? [targetKey(use.select)] : [])))
	})
	/** The search by fields (`owner:2 type:footman`), where a word of it names one; nothing for words alone */
	const query = createMemo(() => (/^uses:/i.test(search()) ? undefined : parseSelectionQuery(search())))
	/**
	 * What the lists are made of, as it moves on: the things and the scenery (`objectsVersion`, `doodadsVersion`), and
	 * the map itself. A stroke of a brush on the ground moves the map's `version` alone, ten times a second: nothing
	 * is listed again for it
	 */
	const listedAt = createMemo(
		() => {
			const { doc: mapEditor, map } = client()
			return { objects: mapEditor.objectsVersion, doodads: mapEditor.doodadsVersion, map }
		},
		undefined,
		{ equals: (a, b) => !!a && !!b && a.objects === b.objects && a.doodads === b.doodads && a.map === b.map }
	)
	/** Every thing of each kind: the same lists while what they show did not change (a drag, a stroke of a brush) */
	const all = createMemo(
		(): Map<OutlineGroup, Outlined[]> => {
			listedAt()
			const kinds = groups()
			return untrack(() => new Map(kinds.map(({ group }) => [group, items(group)])))
		},
		new Map(),
		{ equals: sameListed }
	)
	/**
	 * What is found of each kind: made again as the map changes and as words are typed, and the same lists while what
	 * they show did not change (a stroke of a brush): the tree is not made again, nor drawn again
	 */
	const listed = createMemo(
		(): Map<OutlineGroup, Outlined[]> => {
			const uses = usesOf()
			const asked = query()
			const order = sort()
			const holds = (item: Outlined) => {
				const thing = asked && queriedThing(editor.doc, editor.registry, item.target)
				return !!thing && selectionQueryMatches(asked!, thing)
			}
			// in the order the Hierarchy is set to (EQ17): what is found keeps it
			const players = untrack(() => editor.map.players.map((player) => player.id))
			const thingOf = (item: Outlined) => queriedThing(editor.doc, editor.registry, item.target)
			return new Map(
				[...all()].map(([group, listed]) => {
					const every = order === 'map' ? listed : sortOutlined(listed, order, thingOf, players)
					return [
						group,
						uses ? every.filter((item) => uses.has(item.key)) : asked ? every.filter(holds) : filterBy(every, search(), (item) => item.label)
					]
				})
			)
		},
		new Map(),
		{ equals: sameListed }
	)
	const found = (group: OutlineGroup) => listed().get(group) ?? []
	/** Every thing of the map by its key, for the groups' members */
	const byKey = createMemo(() => {
		const map = new Map<string, Outlined>()
		for (const every of all().values()) for (const item of every) map.set(item.key, item)
		return map
	})
	/** The editor's groups as they are, read again only when one is made, named, filled or taken away */
	const groupsKept = createMemo(() => {
		client()
		return editor.editorState
			.groups()
			.map((group) => `${group.id}:${group.parent ?? ''}:${group.name}:${group.members.map(targetKey).join(',')}`)
			.join('|')
	}, '')

	// ---- the selection, the scene's

	/** The nodes of what is selected: each thing, and again under its group */
	const selectedKeys = createMemo(
		(): string[] => {
			client()
			const keys: string[] = []
			for (const target of editor.selectedTargets()) {
				keys.push(targetKey(target))
				const group = editor.editorState.groupOf(target)
				if (group) keys.push(itemId(target, group))
			}
			return keys
		},
		[],
		{ equals: (a, b) => a.length === b.length && a.every((key, k) => key === b[k]) }
	)
	/** Selects what the tree's values say: things, and every thing of a group; one alone is looked at */
	const applySelection = (values: string[]) => {
		const targets: Named[] = []
		const seen = new Set<string>()
		const add = (target: Named) => {
			const key = targetKey(target)
			if (seen.has(key)) return
			seen.add(key)
			targets.push(target)
		}
		for (const value of values) {
			if (value.startsWith('group:')) for (const member of editor.editorState.membersOf(Number(value.slice('group:'.length)), true)) add(member)
			else {
				const target = outlinedTarget(value)
				if (target) add(target)
			}
		}
		const now = new Set(editor.selectedTargets().map(targetKey))
		if (now.size === seen.size && [...seen].every((key) => now.has(key))) return
		editor.selectTargets(targets)
		if (targets.length === 1) {
			const at = editor.selection.whereIs(targets[0])
			if (at) editor.framing.focusOn(at)
		}
	}
	/** Every thing found of a kind selected */
	const selectAll = (group: OutlineGroup) => editor.selectTargets(found(group).map((item) => item.target))
	/** Every thing found, of every kind, selected: what the search says, as `editor.selection.selectWhere` selects it */
	const selectFound = () => editor.selectTargets([...listed().values()].flatMap((items) => items.map((item) => item.target)))

	// ---- the selections kept with the map (EQ4)

	/** The selections kept, read again as the map changes */
	const sets = () => (client(), editor.editorState.selectionSets())
	/** What is selected, kept by a name: on the first key from 1 to 9 no selection is on */
	const keepSet = (name?: string) => {
		const taken = new Set(sets().map((set) => set.key))
		const key = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((each) => !taken.has(each))
		editor.selection.keepSet({ name, key })
	}

	// ---- the tree

	/** Kinds with something to show: every kind, until something is searched for */
	const shown = () => groups().filter(({ group }) => found(group).length || !search())
	const limitOf = (group: string) => limits()[group] ?? OUTLINE_LIMIT
	/** A page more of a kind listed */
	const more = (group: string) => setLimits((was) => ({ ...was, [group]: limitOf(group) + OUTLINE_LIMIT }))
	/** The kind a thing is listed under */
	const groupOfItem = (item: Outlined): OutlineGroup => {
		const { collections } = editor.doc
		const collection = collections.of(item.target)
		const thing = collections.item(editor.map, item.target)
		return thing ? collection.groupOf(thing) : collection.groups[0]
	}
	const groupNode = (group: EditorGroup): OutlineNode => {
		const members = group.members.flatMap((member) => {
			const item = byKey().get(targetKey(member))
			return item && (!search() || found(groupOfItem(item)).some((each) => each.key === item.key)) ? [item] : []
		})
		const children = [
			...editor.editorState.childGroups(group.id).map(groupNode),
			...members.map((item) => ({ id: itemId(item.target, group), label: item.label, kind: 'item' as const, item }))
		]
		return {
			id: `group:${group.id}`,
			label: group.name,
			kind: 'group',
			editorGroup: group,
			count: editor.editorState.membersOf(group.id, true).length,
			children
		}
	}
	/** The tree's root: the groups, then every kind with what is found of it, a page at a time */
	const root = createMemo((): OutlineNode => {
		// (made again as the groups, the lists and the pages shown change: not with every change of the editor)
		groupsKept()
		const editorGroups = editor.editorState.childGroups(undefined)
		const groupsNode: OutlineNode[] = editorGroups.length
			? [{ id: 'groups', label: 'Groups', kind: 'groups', count: editor.editorState.groups().length, children: editorGroups.map(groupNode) }]
			: []
		return {
			id: 'map',
			label: '',
			kind: 'kind',
			children: [
				...groupsNode,
				...shown().map(({ group, label }): OutlineNode => {
					const every = found(group)
					return {
						id: `kind:${group}`,
						label,
						kind: 'kind',
						group,
						count: every.length,
						children: every.slice(0, limitOf(group)).map((item) => ({ id: item.key, label: item.label, kind: 'item' as const, item }))
					}
				})
			]
		}
	})
	// a group made: Groups and the group open, for it to be seen
	createEffect(
		on(
			() => (client(), editor.editorState.groups().map((group) => group.id)),
			(ids, before) => {
				const added = ids.filter((id) => !before?.includes(id))
				// (a frame later: a branch that mounts open stays shut, its fold never told to open)
				if (added.length && before)
					requestAnimationFrame(() => setOpen((was) => [...new Set([...was, 'groups', ...added.map((id) => `group:${id}`)])]))
			}
		)
	)
	/** What is open: what was opened, and while searching every kind with few enough found to read */
	const expanded = createMemo(
		() => [
			...new Set([
				...open(),
				...(search()
					? shown()
							.filter(({ group }) => found(group).length <= 20)
							.map(({ group }) => `kind:${group}`)
					: [])
			])
		],
		[] as string[],
		{ equals: (a, b) => a.length === b.length && a.every((each, k) => each === b[k]) }
	)

	// ---- what a row does

	/** The things of a row: the thing, or every thing of the group */
	const targetsOf = (node: OutlineNode): Named[] =>
		node.kind === 'item' && node.item ? [node.item.target] : node.editorGroup ? editor.editorState.membersOf(node.editorGroup.id, true) : []
	// (read again as the map changes: a hide or a lock marks it)
	const hiddenNode = (node: OutlineNode) => {
		client()
		const targets = targetsOf(node)
		return targets.length > 0 && targets.every((target) => editor.editorState.isHidden(target))
	}
	const lockedNode = (node: OutlineNode) => {
		client()
		const targets = targetsOf(node)
		return targets.length > 0 && targets.every((target) => editor.editorState.isLocked(target))
	}
	/** A row hidden or shown, locked or unlocked */
	const hide = (node: OutlineNode) => editor.hideTargets(targetsOf(node), !hiddenNode(node))
	const lock = (node: OutlineNode) => editor.lockTargets(targetsOf(node), !lockedNode(node))
	/** What is dragged from a row, as the keys of the things: the selection when the row is selected, else the row's own */
	const dragged = (node: OutlineNode): string[] => {
		const own = targetsOf(node)
		const selected = editor.selectedTargets()
		const keys = new Set(selected.map(targetKey))
		return (own.length && own.every((target) => keys.has(targetKey(target))) ? selected : own).map(targetKey)
	}
	/** The things a drop carries (`OUTLINE_DRAG`'s keys); none for a drop of something else */
	const droppedTargets = (data: string | undefined): Named[] => {
		try {
			return (JSON.parse(data || '[]') as string[]).map(targetFromKey).filter((target): target is Named => !!target)
		} catch {
			// a drop of something else than rows of the Hierarchy: nothing to put in a group
			return []
		}
	}
	/** Things dropped on a group, put in it; on Groups, made a new one */
	const dropInto = (node: OutlineNode | undefined, data: string | undefined): boolean => {
		const targets = droppedTargets(data)
		if (!targets.length) return false
		if (node?.editorGroup) editor.editorState.addToGroup(node.editorGroup.id, targets)
		else if (!node) void editor.groupTargets(targets)
		else return false
		return true
	}
	/** The name a thing has now, for the field that renames it: none for one without */
	const currentName = (target: Named): string => {
		const { collections } = editor.doc
		const thing = collections.item(editor.map, target)
		return (thing && collections.of(target).nameOf(thing)) ?? ''
	}
	/** What the field that renames a node starts with: the group's name, the thing's own name */
	const renameValue = (node: OutlineNode): string => (node.editorGroup ? node.label : node.item ? currentName(node.item.target) : '')
	/** A node renamed: a group, or a thing (none takes its name away) */
	const rename = (node: OutlineNode, value: string) => {
		setRenaming(undefined)
		const name = value.trim()
		if (node.editorGroup) editor.editorState.renameGroup(node.editorGroup.id, name)
		else if (node.item) editor.said(editor.setName(node.item.target, name || undefined))
	}
	/** What a right click on a row has */
	const menuOf = (node: OutlineNode): EditorMenuItem[] => {
		const targets = targetsOf(node)
		const lines: EditorMenuItem[] = []
		if (!targets.length) return lines
		const hidden = hiddenNode(node)
		const locked = lockedNode(node)
		lines.push({ label: hidden ? 'Show' : 'Hide', run: () => editor.hideTargets(targets, !hidden) })
		lines.push({ label: locked ? 'Unlock' : 'Lock', run: () => editor.lockTargets(targets, !locked) })
		lines.push({ label: 'Isolate: hide everything else', run: () => editor.editorState.isolate(targets) })
		lines.push({ label: 'Rename', key: 'F2', separator: true, run: () => setRenaming(node.id) })
		if (node.editorGroup) {
			const group = node.editorGroup
			lines.push({ label: 'Select everything in it', run: () => editor.selectGroup(group.id) })
			lines.push({ label: 'Ungroup', danger: true, run: () => editor.editorState.ungroup(group.id) })
		} else if (node.item) {
			const target = node.item.target
			const inGroup = editor.editorState.groupOf(target)
			lines.push({
				label: 'Group with the selection',
				run: () => void editor.groupTargets([...editor.selectedTargets().filter((each) => targetKey(each) !== targetKey(target)), target])
			})
			if (inGroup) lines.push({ label: `Out of ${inGroup.name}`, run: () => editor.editorState.removeFromGroups([target]) })
		}
		return lines
	}
	/** A key on the focused node: F2 renames it, Enter shows the thing. Whether it was taken */
	const key = (name: string): boolean => {
		const id = focused()
		if (!id) return false
		const target = outlinedTarget(id)
		if (name === 'F2' && (target || id.startsWith('group:'))) return (setRenaming(id), true)
		if (name === 'Enter' && target) return (editor.selection.showTarget(target), true)
		return false
	}

	// ---- the kinds' own, and the selection's

	const kindHidden = (group: OutlineGroup) => client().hidden.has(group)
	const kindLocked = (group: OutlineGroup) => client().locked.has(group)
	const hideKind = (group: OutlineGroup) => editor.selection.setHidden(group, !kindHidden(group))
	const lockKind = (group: OutlineGroup) => editor.selection.setLocked(group, !kindLocked(group))
	/** Whether everything but a few is hidden now */
	const isolating = () => client().isolating
	/** Isolating the selection, or showing everything again */
	const isolate = () => (isolating() ? editor.editorState.stopIsolating() : editor.isolateSelection())
	/** How many are isolated */
	const isolated = () => editor.editorState.isolatedTargets().length

	return {
		search,
		setSearch,
		sort,
		setSort: (hierarchySort: HierarchySort) => editor.setPrefs({ hierarchySort }),
		setOpen,
		expanded,
		focused,
		setFocused,
		renaming,
		setRenaming,
		root,
		selectedKeys,
		applySelection,
		selectAll,
		selectFound,
		sets,
		keepSet,
		selectSet: (name: string) => editor.selection.selectSet(name),
		forgetSet: (name: string) => editor.selection.forgetSet(name),
		limitOf,
		more,
		hiddenNode,
		lockedNode,
		hide,
		lock,
		dragged,
		dropInto,
		renameValue,
		rename,
		menuOf,
		key,
		kindHidden,
		kindLocked,
		hideKind,
		lockKind,
		isolating,
		isolate,
		isolated,
		group: () => void editor.groupSelection(),
		stopIsolating: () => editor.editorState.stopIsolating()
	}
}

/**
 * The outliner's model (`createOutlinerModel`)
 *
 * @internal
 */
export type OutlinerModel = ReturnType<typeof createOutlinerModel>

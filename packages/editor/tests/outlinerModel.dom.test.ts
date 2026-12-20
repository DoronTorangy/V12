/**
 * The outliner's model (design review D18), with no page, over a map and the editor's own of it: the kinds and what is
 * found of them, the tree's nodes, the scene's selection both ways, groups made, filled by a drop and renamed, a row
 * hidden and locked, its menu, F2 and Enter on the focused node
 */
import { createRoot } from 'solid-js'
import { createMap, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { EditorChanges } from '#editor/editor/changes'
import { EditorState, targetKey } from '#editor/editor/map/editorData'
import { MapEditor, type Named } from '#editor/editor/MapEditor'
import { createOutlinerModel, OUTLINE_DRAG, type OutlinerModelHost } from '#editor/editor/outlinerModel'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

/** A map with two towers and a region, the editor's own of it, and as much of an editor as the outliner asks of it */
function outliner() {
	const mapEditor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
	const first = mapEditor.objects.place('tower', 1, { x: 10, z: 10 })!.id
	const second = mapEditor.objects.place('tower', 1, { x: 20, z: 10 })!.id
	const ring = mapEditor.markers.addRegion({ kind: 'circle', x: 30, z: 10, radius: 2 }, 'ring')!.id
	const changes = new EditorChanges()
	const state = new EditorState({ map: () => mapEditor.map, changed: () => changes.mark('map'), redraw: () => {} })
	const did: string[] = []
	let selected: Named[] = []
	const host = {
		changes,
		doc: mapEditor,
		get map() {
			return mapEditor.map
		},
		editorState: state,
		registry,
		prefabFiles: new Map(),
		prefs: { hierarchySort: 'map' },
		setPrefs(this: { prefs: object }, change: object) {
			Object.assign(this.prefs, change)
			changes.mark('prefs')
		},
		find: () => [],
		hidden: new Set(),
		locked: new Set(),
		isolating: false,
		selectedTargets: () => selected,
		selectTargets: (targets: Named[]) => {
			selected = targets
			changes.mark('selection')
		},
		selection: {
			whereIs: () => ({ x: 1, z: 2 }),
			showTarget: (target: Named) => did.push(`show ${targetKey(target)}`),
			setHidden: (group: string, hidden: boolean) => did.push(`${hidden ? 'hide' : 'show'} ${group}`),
			setLocked: (group: string, locked: boolean) => did.push(`${locked ? 'lock' : 'unlock'} ${group}`)
		},
		framing: { focusOn: (at: { x: number; z: number }) => did.push(`look ${at.x},${at.z}`) },
		hideTargets: (targets: Named[], hidden: boolean) => state.setHidden(targets, hidden),
		lockTargets: (targets: Named[], locked: boolean) => state.setLocked(targets, locked),
		groupTargets: async (targets: Named[]) => void state.createGroup(targets),
		selectGroup: (id: number) => did.push(`select group ${id}`),
		groupSelection: async () => void state.createGroup(selected),
		isolateSelection: () => state.isolate(selected),
		setName: (target: Named, name?: string) => (did.push(`name ${targetKey(target)} ${name}`), { ok: true }),
		said: <T>(result: T) => result
	} as unknown as OutlinerModelHost
	let dispose!: () => void
	const model = createRoot((off) => ((dispose = off), createOutlinerModel(host)))
	return { model, mapEditor, state, changes, did, selected: () => selected, first, second, ring, dispose }
}

describe('the outliner’s model', () => {
	it('lists every kind with what is found of it, and narrows it as words are typed', () => {
		const { model, dispose } = outliner()
		const kinds = () => (model.root().children ?? []).map((node) => [node.id, node.count])
		expect(kinds()).toContainEqual(['kind:buildings', 2])
		expect(kinds()).toContainEqual(['kind:regions', 1])
		model.setSearch('ring')
		// searching: only the kinds with something found, open where few enough are found to read
		expect(kinds()).toEqual([['kind:regions', 1]])
		expect(model.expanded()).toEqual(['kind:regions'])
		dispose()
	})

	it('searches by fields (EQ4), each held, and selects everything found', () => {
		const { model, selected, first, second, ring, dispose } = outliner()
		const kinds = () => (model.root().children ?? []).map((node) => [node.id, node.count])
		model.setSearch('kind:region')
		expect(kinds()).toEqual([['kind:regions', 1]])
		model.setSearch('type:tower owner:1')
		expect(kinds()).toEqual([['kind:buildings', 2]])
		model.setSearch('type:tower owner:2')
		expect(kinds()).toEqual([])
		model.setSearch('name:ring')
		model.selectFound()
		expect(selected()).toEqual([{ region: ring }])
		model.setSearch('owner:1')
		model.selectFound()
		expect(selected()).toEqual([{ object: first }, { object: second }])
		dispose()
	})

	it('selects what the tree says and looks at one alone, and shows the scene’s selection', () => {
		const { model, did, selected, first, second, changes, dispose } = outliner()
		model.applySelection([`object:${first}`])
		expect(selected()).toEqual([{ object: first }])
		expect(did).toEqual(['look 1,2'])
		// the same again: nothing more
		model.applySelection([`object:${first}`])
		expect(did).toHaveLength(1)
		model.selectAll('buildings')
		changes.mark('selection')
		expect(model.selectedKeys()).toEqual([`object:${first}`, `object:${second}`])
		dispose()
	})

	it('puts things dropped on Groups in a new group, on a group in it, and renames it', () => {
		const { model, state, first, second, ring, dispose } = outliner()
		expect(model.dropInto(undefined, JSON.stringify([`object:${first}`]))).toBe(true)
		const group = state.groups()[0]
		expect(group.members).toEqual([{ object: first }])
		const groupNode = () => model.root().children!.find((node) => node.id === 'groups')!.children![0]
		expect(model.dropInto(groupNode(), JSON.stringify([`object:${second}`, `region:${ring}`]))).toBe(true)
		expect(state.membersOf(group.id)).toHaveLength(3)
		// a drop of something else: nothing
		expect(model.dropInto(groupNode(), 'not rows')).toBe(false)
		model.rename(groupNode(), '  Gate  ')
		expect(state.group(group.id)?.name).toBe('Gate')
		dispose()
	})

	it('hides and locks a row, and its menu says what it does', () => {
		const { model, first, dispose } = outliner()
		const node = () => model.root().children!.find((each) => each.id === 'kind:buildings')!.children![0]
		expect(node().id).toBe(`object:${first}`)
		model.hide(node())
		expect(model.hiddenNode(node())).toBe(true)
		model.lock(node())
		expect(model.lockedNode(node())).toBe(true)
		expect(model.menuOf(node()).map((line) => line.label)).toEqual([
			'Show',
			'Unlock',
			'Isolate: hide everything else',
			'Rename',
			'Group with the selection'
		])
		expect(model.dragged(node())).toEqual([`object:${first}`])
		dispose()
	})

	it('takes F2 and Enter on the focused node, and nothing on a kind', () => {
		const { model, did, first, dispose } = outliner()
		model.setFocused('kind:buildings')
		expect(model.key('F2')).toBe(false)
		model.setFocused(`object:${first}`)
		expect(model.key('Enter')).toBe(true)
		expect(did).toEqual([`show object:${first}`])
		expect(model.key('F2')).toBe(true)
		expect(model.renaming()).toBe(`object:${first}`)
		dispose()
	})

	it('hides and locks a kind, and isolates the selection', () => {
		const { model, did, state, first, dispose } = outliner()
		model.hideKind('buildings')
		model.lockKind('regions')
		expect(did).toEqual(['hide buildings', 'lock regions'])
		model.applySelection([`object:${first}`])
		model.isolate()
		expect(state.isolatedTargets()).toEqual([{ object: first }])
		expect(model.isolated()).toBe(1)
		expect(OUTLINE_DRAG).toBe('application/x-editor-outline')
		dispose()
	})

	it('lists the map’s things again as they or the scenery change, not for a stroke on the ground (RV53)', () => {
		const { model, mapEditor, changes, dispose } = outliner()
		const kinds = () => (model.root().children ?? []).map((node) => [node.id, node.count])
		expect(kinds()).toContainEqual(['kind:buildings', 2])
		// how often the things of each kind are gone through: once for each list made
		let listed = 0
		for (const collection of mapEditor.collections.all()) {
			const list = collection.list.bind(collection)
			collection.list = (map) => (listed++, list(map))
		}
		const raise = () => {
			mapEditor.brushes.beginStroke('raise', { x: 8, z: 8 }, { radius: 2, strength: 2, tile: 1, scatter: 'tree', looks: [], variance: 0 })
			mapEditor.brushes.endStroke()
			changes.mark('map')
			model.root()
		}
		raise()
		raise()
		expect(listed).toBe(0)
		mapEditor.objects.place('tower', 1, { x: 4, z: 24 })
		changes.mark('map')
		expect(kinds()).toContainEqual(['kind:buildings', 3])
		expect(listed).toBeGreaterThan(0)
		listed = 0
		mapEditor.markers.addDoodad('props/rock.glb', { x: 4, z: 4 })
		changes.mark('map')
		model.root()
		expect(listed).toBeGreaterThan(0)
		dispose()
	})
})

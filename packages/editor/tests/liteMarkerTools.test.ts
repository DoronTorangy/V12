/**
 * The lite twin of `symmetryMarkers.test.ts` and of `decals.test.ts`' tool: the editor's tools for what is marked on
 * the map (regions, points, paths, lights, decals; the select tool's drag) on a host with no scene of Babylon's, as the
 * editor on the renderer of our own hands them (`EditorClient.scene` is a stand-in there): the old files made a
 * NullEngine for the host's `scene`, which these tools never read. The rest of `decals.test.ts` (laid, named,
 * mirrored, said in a diff) is `MapEditor`'s, on no renderer
 */
import { createMap, createRegistry, MAP_NEUTRAL, type Rules, type Vec2 } from '@v12-engine/engine'
import { presetDecals } from '@v12-engine/client'
import { afterEach, describe, expect, it } from 'vitest'
import { kindOf, idOf, MapEditor, type Named } from '#editor/editor/MapEditor'
import { ToolState } from '#editor/editor/toolState'
import { decalTool, lightTool, PathTool, pointTool } from '#editor/editor/tools/markers'
import { RegionTool } from '#editor/editor/tools/region'
import { SelectTool } from '#editor/editor/tools/select'
import type { ToolHost, ToolPointer } from '#editor/editor/tools/types'
import { LiteSelectionGizmo } from '#editor/lite/gizmo'
import { editedGame } from './game'

const game: Rules = editedGame()
const registry = createRegistry(game)
const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), registry)
const at = (x: number, z: number): ToolPointer => ({ x: 0, y: 0, ground: { x, z } satisfies Vec2, shift: false })

/** A renderer as far as the handles' lines ask of one: a stream and uniforms that keep nothing */
const keeping = () => ({
	uniforms: (data: Float32Array) => ({ data, write() {}, dispose() {} }),
	stream: (options: { capacity: number; stride: number }) => ({ data: new ArrayBuffer(options.capacity * options.stride), capacity: options.capacity, count: 0, send() {}, dispose() {} })
})
const canvas = { addEventListener() {}, removeEventListener() {} }

let dispose: (() => void)[] = []
afterEach(() => {
	for (const each of dispose) each()
	dispose = []
})

/** As much of an editor as the marker, region and select tools ask of it, around the map's editor */
function host(editor: MapEditor, picked: object = { kind: 'region', shape: 'rect' }) {
	const sets = new Map<string, Set<number>>()
	const setOf = (kind: string) => sets.get(kind) ?? (sets.set(kind, new Set()), sets.get(kind)!)
	const select = (target: Named) => setOf(`${kindOf(target)}`).add(idOf(target))
	const made = {
		doc: editor,
		registry,
		// (the lite editor's host has no scene of Babylon's: the tools reach none; the handles on the selection are the
		// lite stage's, `LiteSelectionGizmo`, on a renderer that keeps nothing)
		scene: undefined,
		stage: { gizmo: (made: ToolHost) => new LiteSelectionGizmo(made, keeping() as never, canvas as never, () => ({}) as never) },
		tool: {
			picked,
			facing: 0,
			region: null as number | null,
			area: null as number | null,
			marker: undefined as { point?: number; path?: number } | undefined,
			moveMirrors: false,
			newLight: {},
			gizmo: { snap: false }
		},
		prefs: { grid: 0.5 },
		changes: { mark: () => undefined },
		say: () => undefined,
		pickAt: undefined as Named | undefined,
		selection: {
			pick(target: Record<string, number> | null, vertex?: number) {
				sets.clear()
				made.tool.region = target?.region ?? null
				made.tool.marker = target?.point !== undefined ? { point: target.point } : target?.path !== undefined ? { path: target.path } : undefined
				void vertex
				if (target) select(target as Named)
			},
			has: (target: Named) => setOf(`${kindOf(target)}`).has(idOf(target)),
			add: (ids: Record<string, number[]>) => Object.entries(ids).forEach(([kind, of]) => of.forEach((id) => setOf(kind).add(id))),
			replace: (ids: Record<string, number[]>) => {
				sets.clear()
				made.selection.add(ids)
			},
			remove: () => undefined,
			ids: (kind: string) => setOf(kind),
			selectionIds: () => Object.fromEntries([...sets].filter(([, ids]) => ids.size)),
			get selectedMarkers() {
				return Object.fromEntries([...sets].filter(([kind, ids]) => ids.size && kind !== 'objects' && kind !== 'camps'))
			}
		},
		placed: [] as number[][],
		screen: {
			showRegionDraft: () => undefined,
			pickAt: () => made.pickAt,
			showBox: () => undefined,
			placing: (objects: number[]) => void made.placed.push([...objects])
		},
		clipboard: { selectPrefabInstance: () => undefined },
		changed: () => undefined
	}
	return made
}

describe('things marked on the map, across the symmetry (symmetryMarkers.test.ts, with no scene)', () => {
	it('are copied as each kind moves: a rectangle turned on its side by a quarter turn, a point facing its way', () => {
		const editor = editorFor()
		editor.symmetry = 'quarter'
		const region = editor.markers.addRegion({ kind: 'rect', x: 10, z: 32, width: 6, depth: 2 })!
		const copies = editor.batch.mirrorItems('regions', [region.id])
		expect(copies).toHaveLength(3)
		const shapes = editor.map.regions.map((each) => each.shape)
		// a quarter turn about the middle (32, 32): to (32, 10) on its side, (54, 32), (32, 54) on its side
		expect(shapes).toContainEqual({ kind: 'rect', x: 32, z: 10, width: 2, depth: 6 })
		expect(shapes).toContainEqual({ kind: 'rect', x: 54, z: 32, width: 6, depth: 2 })
		expect(shapes).toContainEqual({ kind: 'rect', x: 32, z: 54, width: 2, depth: 6 })
		// each its own name
		expect(new Set(editor.map.regions.map((each) => each.name)).size).toBe(4)
		editor.symmetry = 'x'
		const point = editor.markers.addPoint({ x: 10, z: 20 }, Math.PI / 2)!
		editor.batch.mirrorItems('points', [point.id])
		const mirrored = editor.map.points.find((each) => each.id !== point.id)!
		expect(mirrored).toMatchObject({ x: 54, z: 20 })
		expect(mirrored.facing).toBeCloseTo((Math.PI * 3) / 2)
	})

	it('are put down with the one the tool puts down, as one step: a region, a point, a light', () => {
		const editor = editorFor()
		editor.symmetry = 'x'
		const made = host(editor)
		const regions = new RegionTool(made as unknown as ToolHost)
		regions.pointerDown(at(10, 10))
		regions.pointerMove(at(14, 12))
		regions.pointerUp(at(14, 12))
		expect(editor.map.regions.map((each) => each.shape)).toEqual([
			{ kind: 'rect', x: 12, z: 11, width: 4, depth: 2 },
			{ kind: 'rect', x: 52, z: 11, width: 4, depth: 2 }
		])
		expect(editor.steps.undo[0]).toBe('Put down 2 regions')
		editor.undo()
		expect(editor.map.regions).toHaveLength(0)

		pointTool(made as unknown as ToolHost).pointerDown(at(8, 30))
		expect(editor.map.points.map((point) => [point.x, point.z])).toEqual([
			[8, 30],
			[56, 30]
		])
		lightTool(made as unknown as ToolHost).pointerDown(at(20, 40))
		expect(editor.look.items('lights').map((light) => [light.x, light.z])).toEqual([
			[20, 40],
			[44, 40]
		])
		// with no symmetry, one alone
		editor.symmetry = 'none'
		pointTool(made as unknown as ToolHost).pointerDown(at(30, 5))
		expect(editor.map.points).toHaveLength(3)
	})

	it('draw a path again across the symmetry, its copy following it point by point as it is drawn', () => {
		const editor = editorFor()
		editor.symmetry = 'z'
		const made = host(editor, { kind: 'path' })
		const paths = new PathTool(made as unknown as ToolHost)
		paths.pointerDown(at(10, 10))
		paths.pointerUp()
		expect(editor.map.paths).toHaveLength(2)
		paths.pointerDown(at(20, 12))
		paths.pointerUp()
		paths.pointerDown(at(30, 8))
		paths.pointerUp()
		const [drawn, copy] = editor.map.paths
		expect(drawn.points).toEqual([
			{ x: 10, z: 10 },
			{ x: 20, z: 12 },
			{ x: 30, z: 8 }
		])
		expect(copy.points).toEqual([
			{ x: 10, z: 54 },
			{ x: 20, z: 52 },
			{ x: 30, z: 56 }
		])
		// a point of the one drawn dragged: its mirror goes with it
		paths.pointerDown(at(20, 12))
		paths.pointerMove(at(22, 14))
		paths.pointerUp()
		expect(editor.map.paths[1].points[1]).toEqual({ x: 22, z: 50 })
	})

	it('move with a drag of the selection when asked to ("move the mirrors too"), and stay when not', () => {
		const editor = editorFor()
		editor.symmetry = 'x'
		const [footman, mirror] = editor.batch.placeMirrored('soldier', 1, { x: 10, z: 20 })
		const tree = editor.objects.place('tree', MAP_NEUTRAL, { x: 54.5, z: 20.5 })!
		// where each stands as it begins (the objects themselves are moved in place)
		const [from, mirrorFrom, treeFrom] = [footman, mirror, tree].map(({ x, z }) => ({ x, z }))
		expect(mirrorFrom.x).toBeCloseTo(64 - from.x, 0)
		const made = host(editor, { kind: 'select' })
		const select = new SelectTool(made as unknown as ToolHost)
		const drag = () => {
			made.pickAt = { object: footman.id } as Named
			select.pointerDown(at(10, 20))
			select.pointerMove(at(14, 22))
			select.pointerUp()
		}
		drag()
		expect(editor.objects.object(footman.id)).toMatchObject({ x: from.x + 4, z: from.z + 2 })
		expect(editor.objects.object(mirror.id)).toMatchObject(mirrorFrom)
		editor.undo()
		made.tool.moveMirrors = true
		drag()
		// its mirror the other way across, as far; one step; what is not its mirror stays
		expect(editor.objects.object(mirror.id)).toMatchObject({ x: mirrorFrom.x - 4, z: mirrorFrom.z + 2 })
		expect(editor.objects.object(tree.id)).toMatchObject(treeFrom)
		editor.undo()
		expect(editor.objects.object(mirror.id)).toMatchObject(mirrorFrom)
		expect(editor.objects.object(footman.id)).toMatchObject(from)
	})

	it('dragged by itself, steps on the grid when the handles snap, and stands as it goes (ED9)', () => {
		const editor = editorFor()
		const footman = editor.objects.place('soldier', 1, { x: 10, z: 20 })!
		const made = host(editor, { kind: 'select' })
		const select = new SelectTool(made as unknown as ToolHost)
		const drag = (snap: boolean, ctrl = false) => {
			made.tool.gizmo.snap = snap
			made.pickAt = { object: footman.id } as Named
			select.pointerDown(at(10, 20))
			select.pointerMove({ ...at(14.3, 22.2), ctrl })
			select.pointerUp()
			const moved = editor.objects.object(footman.id)!
			editor.undo()
			return { x: moved.x, z: moved.z }
		}
		// (copied: the object itself is moved in place)
		const { x, z } = editor.objects.object(footman.id)!
		const from = { x, z }
		const free = drag(false)
		expect(free).toMatchObject({ x: from.x + 4.3, z: from.z + 2.2 })
		const stepped = drag(true)
		expect(stepped.x % 0.5).toBeCloseTo(0)
		expect(stepped.z % 0.5).toBeCloseTo(0)
		// Ctrl the other way round
		expect(drag(true, true)).toMatchObject(free)
		// the renderer told it is moved by hand while the drag lasts, and let go after
		expect(made.placed.at(-2)).toEqual([footman.id])
		expect(made.placed.at(-1)).toEqual([])
	})
})

describe('decals (decals.test.ts, with no scene)', () => {
	it('are laid with their tool as big as their look says, picked, dragged and turned there', () => {
		const editor = editorFor()
		const selected = new Set<number>()
		const host = {
			doc: editor,
			registry,
			scene: undefined,
			selection: {
				pick: (target: { decal: number } | null) => {
					selected.clear()
					if (target) selected.add(target.decal)
				},
				ids: () => selected,
				get primary() {
					return selected.size ? { decal: [...selected][0] } : null
				}
			},
			changes: { mark: () => undefined },
			changed: () => undefined,
			options: { view: { units: { looks: {} }, ground: { decals: presetDecals() } } },
			gameTools: []
		}
		const tool = new ToolState(host as never)
		tool.picked = { kind: 'decal', look: 'rune' }
		const decals = decalTool({ ...host, tool } as unknown as ToolHost)
		decals.pointerDown(at(20, 20))
		const laid = editor.look.decals[0]!
		expect(laid).toEqual({ id: 1, look: 'rune', x: 20, z: 20, size: presetDecals().rune!.size })
		expect([...selected]).toEqual([laid.id])
		// a press within it picks it; a drag moves it, one step
		decals.pointerDown(at(21, 20))
		decals.pointerMove(at(25, 22))
		decals.pointerUp()
		expect(editor.look.decals).toHaveLength(1)
		expect(editor.look.decals[0]).toMatchObject({ x: 24, z: 22 })
		expect(editor.steps.undo[0]).toBe('Move a decal')
		// [ turns the one picked
		expect(decals.key({ key: '[' } as KeyboardEvent)).toBe(true)
		expect(editor.look.decals[0]!.facing).toBeCloseTo(Math.PI / 12)
	})
})

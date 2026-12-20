/** The brushes of the editor: their shape and softness, the height brushes, filling, replacing, painting where, erasing what, flooding, their size by the map's */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, MAP_NEUTRAL, type Vec2, WATER_DEEP, WATER_NONE, WATER_SHALLOW } from '@v12-engine/engine'
import { MapEditor } from '@v12-engine/editor'
import { type BrushOptions, type BrushTool, brushWeight, maxBrushRadius } from '#editor/editor/MapEditor'
import { pickBrushHeight, pickUnderBrush, sizeBrush, StrokeTool } from '#editor/editor/tools/brush'
import type { ToolHost } from '#editor/editor/tools/types'
import { type Operation, patchesOf } from '#editor/editor/history'
import { DEFAULT_PREFS, parsePrefs } from '#editor/editor/prefs'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const brush: BrushOptions = { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }
const editorFor = (size = 48) => new MapEditor(createMap({ width: size, depth: size }), registry)
const ground = (editor: MapEditor, x: number, z: number) => editor.map.ground[z * (editor.map.width + 1) + x]
const tile = (editor: MapEditor, x: number, z: number) => editor.map.tiles[z * editor.map.width + x]

/** A stroke held at one place for a while */
function hold(editor: MapEditor, tool: BrushTool, at: Vec2, options: Partial<BrushOptions> = {}, seconds = 2): void {
	editor.brushes.beginStroke(tool, at, { ...brush, ...options })
	for (let t = 0; t < seconds * 30; t++) editor.brushes.continueStroke(at, 1 / 30)
	editor.brushes.endStroke()
}

describe('the shape and softness of a brush', () => {
	it('work all the way to the edge when hard, and fade from the middle when soft', () => {
		const hard = { radius: 4, softness: 0 }
		expect(brushWeight(3.9, 0, hard)).toBe(1)
		expect(brushWeight(4.1, 0, hard)).toBe(0)
		const soft = { radius: 4, softness: 1 }
		expect(brushWeight(0, 0, soft)).toBe(1)
		expect(brushWeight(2, 0, soft)).toBeCloseTo(0.5)
		// half soft: full over the inner half, fading over the outer
		expect(brushWeight(1.9, 0, { radius: 4, softness: 0.5 })).toBe(1)
		expect(brushWeight(3, 0, { radius: 4, softness: 0.5 })).toBeCloseTo(0.5)
	})

	it('take the corners when square', () => {
		expect(brushWeight(3, 3, { radius: 4, shape: 'round', softness: 0 })).toBe(0)
		expect(brushWeight(3, 3, { radius: 4, shape: 'square', softness: 0 })).toBe(1)
		const editor = editorFor()
		hold(editor, 'paint', { x: 20, z: 20 }, { radius: 3, shape: 'square', tile: 4 }, 0)
		// the corner cell of the square, out of reach of a round brush
		expect(tile(editor, 17, 17)).toBe(4)
		hold(editor, 'paint', { x: 30, z: 30 }, { radius: 3, tile: 4 }, 0)
		expect(tile(editor, 27, 27)).toBe(0)
	})
})

describe('the height brushes', () => {
	it('set the land to a height, from above and below', () => {
		const editor = editorFor()
		hold(editor, 'setHeight', { x: 20, z: 20 }, { height: 5, strength: 12 })
		expect(ground(editor, 20, 20)).toBeCloseTo(5, 1)
		hold(editor, 'setHeight', { x: 20, z: 20 }, { height: -2, strength: 12 })
		expect(ground(editor, 20, 20)).toBeCloseTo(-2, 1)
		expect(editor.steps.undo[0]).toBe('Set the height of the land')
	})

	it('smooth from the heights as they were before each step, at the map’s edge too, reading only round the brush (RV53)', () => {
		for (const at of [
			{ x: 20.3, z: 19.6 },
			{ x: 1, z: 46.5 }
		]) {
			const editor = editorFor()
			const { map } = editor
			const vx = map.width + 1
			// bumpy land, the same each time
			for (let v = 0; v < map.ground.length; v++) map.ground[v] = Math.sin(v * 1.7) * 2
			// what a step does, worked out from a copy of the whole map, as it was done before
			const options = { ...brush, radius: 4, strength: 2 }
			const expected = map.ground.slice()
			const was = map.ground.slice()
			const dt = 1 / 30
			for (let iz = Math.max(Math.floor(at.z - 4), 0); iz <= Math.min(Math.ceil(at.z + 4), map.depth); iz++)
				for (let ix = Math.max(Math.floor(at.x - 4), 0); ix <= Math.min(Math.ceil(at.x + 4), map.width); ix++) {
					const weight = brushWeight(ix - at.x, iz - at.z, options)
					if (weight <= 0) continue
					let sum = 0
					let count = 0
					for (let dz = -1; dz <= 1; dz++)
						for (let dx = -1; dx <= 1; dx++) {
							const x = ix + dx
							const z = iz + dz
							if (x < 0 || z < 0 || x > map.width || z > map.depth) continue
							sum += was[z * vx + x]
							count++
						}
					const h = was[iz * vx + ix]
					expected[iz * vx + ix] = h + (sum / count - h) * Math.min(weight * options.strength * dt, 1)
				}
			// a stroke begun takes its first step, of a 30th of a second
			editor.brushes.beginStroke('smooth', at, options)
			editor.brushes.endStroke()
			for (let v = 0; v < expected.length; v++) expect(map.ground[v], `corner ${v}`).toBeCloseTo(expected[v], 5)
		}
	})

	it('step the land into shelves', () => {
		const editor = editorFor()
		hold(editor, 'raise', { x: 20, z: 20 }, { radius: 6, strength: 3 }, 1)
		hold(editor, 'terrace', { x: 20, z: 20 }, { radius: 8, strength: 12, step: 1 }, 3)
		for (let x = 15; x <= 25; x++) {
			const h = ground(editor, x, 20)
			expect(Math.abs(h - Math.round(h)), `at ${x}`).toBeLessThan(0.05)
		}
	})

	it('roughen the land, up and down, the same at the same place', () => {
		const a = editorFor()
		const b = editorFor()
		hold(a, 'noise', { x: 20, z: 20 }, { radius: 6 }, 1)
		hold(b, 'noise', { x: 20, z: 20 }, { radius: 6 }, 1)
		expect(a.map.ground).toEqual(b.map.ground)
		const changes = [...a.map.ground].map((h) => h - 1).filter((d) => Math.abs(d) > 0.01)
		expect(changes.some((d) => d > 0)).toBe(true)
		expect(changes.some((d) => d < 0)).toBe(true)
	})
})

describe('paint', () => {
	it('fills the patch a click is on, as far as the same paint on the same level goes, as one step', () => {
		const editor = editorFor(32)
		// a ring of road around a patch of grass
		for (let i = 8; i <= 16; i++) {
			for (const [x, z] of [
				[i, 8],
				[i, 16],
				[8, i],
				[16, i]
			]) {
				editor.map.tiles[z * 32 + x] = 4
			}
		}
		editor.brushes.beginStroke('fill', { x: 12.5, z: 12.5 }, { ...brush, tile: 5 })
		editor.brushes.endStroke()
		expect(tile(editor, 12, 12)).toBe(5)
		expect(tile(editor, 9, 15)).toBe(5)
		// not the road, not outside it
		expect(tile(editor, 8, 12)).toBe(4)
		expect(tile(editor, 4, 4)).toBe(0)
		expect(editor.steps.undo).toEqual(['Fill with paint'])
		expect(editor.terrain.tiles[12 * 32 + 12]).toBe(5)
		editor.undo()
		expect(tile(editor, 12, 12)).toBe(0)
		// a fill with the paint it is: nothing
		editor.brushes.beginStroke('fill', { x: 4, z: 4 }, { ...brush, tile: 0 })
		editor.brushes.endStroke()
		expect(editor.canUndo).toBe(false)
	})

	it('fills under a symmetry of four as one step, and undoes it whole', () => {
		const editor = editorFor(32)
		// a cross of road splits the map into four patches of grass
		for (let i = 0; i < 32; i++) {
			editor.map.tiles[16 * 32 + i] = 4
			editor.map.tiles[i * 32 + 16] = 4
		}
		editor.symmetry = 'quarter'
		editor.brushes.beginStroke('fill', { x: 4.5, z: 6.5 }, { ...brush, tile: 3 })
		editor.brushes.endStroke()
		for (const [x, z] of [
			[4, 6],
			[27, 6],
			[4, 25],
			[27, 25]
		])
			expect(tile(editor, x, z)).toBe(3)
		expect(tile(editor, 16, 5)).toBe(4)
		expect(editor.steps.undo).toEqual(['Fill with paint'])
		editor.undo()
		expect(tile(editor, 4, 6)).toBe(0)
		expect(tile(editor, 27, 25)).toBe(0)
		expect(editor.canUndo).toBe(false)
	})

	it('stops at a cliff', () => {
		const map = createMap({ width: 32, depth: 32 })
		for (let z = 0; z < 32; z++) for (let x = 16; x < 32; x++) map.levels[z * 32 + x] = 1
		const editor = new MapEditor(map, registry)
		editor.brushes.beginStroke('fill', { x: 4, z: 4 }, { ...brush, tile: 3 })
		editor.brushes.endStroke()
		expect(tile(editor, 15, 20)).toBe(3)
		expect(tile(editor, 16, 20)).toBe(0)
	})

	it('replaces one paint with another all over the map, as one step', () => {
		const editor = editorFor(32)
		hold(editor, 'paint', { x: 5, z: 5 }, { tile: 4 }, 0)
		hold(editor, 'paint', { x: 25, z: 25 }, { tile: 4 }, 0)
		const count = editor.map.tiles.filter((t) => t === 4).length
		expect(editor.ground.replaceTile(4, 6)).toBe(count)
		expect(editor.map.tiles.filter((t) => t === 4)).toHaveLength(0)
		expect(editor.map.tiles.filter((t) => t === 6)).toHaveLength(count)
		expect(editor.steps.undo[0]).toBe('Replace a paint')
		editor.undo()
		expect(editor.map.tiles.filter((t) => t === 4)).toHaveLength(count)
	})

	it('paints only where the ground is as steep and as high as it says', () => {
		// a cliff across the middle: steep there, flat elsewhere
		const map = createMap({ width: 32, depth: 32 })
		for (let z = 0; z < 32; z++) for (let x = 16; x < 32; x++) map.levels[z * 32 + x] = 1
		const editor = new MapEditor(map, registry)
		hold(editor, 'paint', { x: 16, z: 16 }, { radius: 6, tile: 6, where: { minSlope: 30 } }, 0)
		// rock on the cliff face, nothing on the flat on either side
		expect(tile(editor, 15, 16)).toBe(6)
		expect(tile(editor, 11, 16)).toBe(0)
		expect(tile(editor, 20, 16)).toBe(0)
	})
})

describe('the erase brush', () => {
	it('takes one kind of thing, or everything', () => {
		const editor = editorFor()
		editor.objects.place('soldier', 1, { x: 20, z: 20 })
		editor.objects.place('supply', 1, { x: 22, z: 22 })
		editor.objects.place('tree', MAP_NEUTRAL, { x: 18.5, z: 21.5 })
		editor.objects.place('mine', MAP_NEUTRAL, { x: 16, z: 18 })
		editor.objects.addCamp({ x: 21, z: 17 }, ['creep'])
		const types = () => editor.map.objects.map((object) => object.type).sort()
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 6, erase: 'trees' }, 0)
		expect(types()).toEqual(['mine', 'soldier', 'supply'])
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 6, erase: 'units' }, 0)
		expect(types()).toEqual(['mine', 'supply'])
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 6, erase: 'camps' }, 0)
		expect(editor.map.camps).toHaveLength(0)
		expect(types()).toEqual(['mine', 'supply'])
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 6 }, 0)
		expect(types()).toEqual([])
	})

	it('takes the doodads the scatter brush plants: under everything, by themselves, and not under things (RV98)', () => {
		const editor = editorFor()
		const plant = () => {
			editor.markers.addDoodad('rock.glb', { x: 20, z: 20 })
			editor.markers.addDoodad('rock.glb', { x: 40, z: 40 })
			editor.objects.place('soldier', 1, { x: 21, z: 21 })
			editor.objects.addCamp({ x: 19, z: 19 }, ['creep'])
		}
		const left = () => ({ doodads: editor.map.doodads.length, objects: editor.map.objects.length, camps: editor.map.camps.length })
		plant()
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 4, erase: 'things' }, 0)
		expect(left()).toEqual({ doodads: 2, objects: 0, camps: 0 })
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 4, erase: 'doodads' }, 0)
		expect(left()).toEqual({ doodads: 1, objects: 0, camps: 0 })
		plant()
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 4 }, 0)
		expect(left()).toEqual({ doodads: 2, objects: 0, camps: 0 })
		// one step, the doodads with the rest: undone together
		expect(editor.steps.undo[0]).toBe('Erase')
		editor.undo()
		expect(left()).toEqual({ doodads: 3, objects: 1, camps: 1 })
	})
})

describe('the terrain tools on maps of every size (RV99)', () => {
	it('let a brush grow with the map: 16 cells up to 256 across, a sixteenth of the longer side past that', () => {
		expect(maxBrushRadius(64, 64)).toBe(16)
		expect(maxBrushRadius(256, 128)).toBe(16)
		expect(maxBrushRadius(512, 512)).toBe(32)
		const editor = new MapEditor(createMap({ width: 512, depth: 300 }), registry)
		const tool = { brush: { ...brush, radius: 31 } }
		const host = { doc: editor, tool, changes: { mark: () => undefined } } as unknown as ToolHost
		sizeBrush(host, 5)
		expect(tool.brush.radius).toBe(32)
		const small = { doc: editorFor(), tool, changes: { mark: () => undefined } } as unknown as ToolHost
		sizeBrush(small, 1)
		expect(tool.brush.radius).toBe(16)
	})

	it('take the height under the pointer for Set height and Flood, and Flatten becomes Set height at it', () => {
		const editor = editorFor()
		hold(editor, 'setHeight', { x: 20, z: 20 }, { radius: 4, height: 3, strength: 20 })
		const said: string[] = []
		const tool = { picked: { kind: 'brush', brush: 'flatten' }, brush: { ...brush } }
		const host = {
			doc: editor,
			tool,
			changes: { mark: () => undefined },
			say: (words: string) => said.push(words),
			setTool: (picked: object) => (tool.picked = picked as typeof tool.picked)
		} as unknown as ToolHost
		expect(pickBrushHeight(host, { x: 20, z: 20 })).toBe(true)
		expect(tool.brush.height).toBeCloseTo(3, 1)
		expect(tool.picked).toEqual({ kind: 'brush', brush: 'setHeight' })
		// the flood's is the land's, cliffs and all
		const land = editor.brushes.landAt(5.5, 5.5)
		editor.map.levels[5 * 48 + 5] = 1
		tool.picked = { kind: 'brush', brush: 'flood' }
		expect(pickBrushHeight(host, { x: 5.5, z: 5.5 })).toBe(true)
		expect(tool.brush.height).toBeCloseTo(land + editor.map.cliffHeight)
		// none for a brush with no height, or off the map
		tool.picked = { kind: 'brush', brush: 'raise' }
		expect(pickBrushHeight(host, { x: 5, z: 5 })).toBe(false)
		expect(pickBrushHeight({ ...host, tool: { ...tool, picked: { kind: 'brush', brush: 'flood' } } } as ToolHost, null)).toBe(false)
		expect(said).toHaveLength(2)
	})

	it('flood the land lower than a height, as far as it goes from the click: deep a unit below, shallow above, one step', () => {
		const editor = editorFor()
		// a basin 2 deep in a corner, its edge rising, and another apart from it
		for (let z = 0; z <= 48; z++) for (let x = 0; x <= 48; x++) editor.map.ground[z * 49 + x] = x < 10 && z < 10 ? -2 : x < 12 && z < 12 ? -0.5 : 0
		for (let z = 30; z <= 35; z++) for (let x = 30; x <= 35; x++) editor.map.ground[z * 49 + x] = -2
		editor.groundChanged()
		const water = (x: number, z: number) => editor.map.water[z * 48 + x]
		editor.brushes.beginStroke('flood', { x: 3, z: 3 }, { ...brush, height: -0.2 })
		expect(water(3, 3)).toBe(WATER_DEEP)
		// the rise round it: under the height, less than a unit under
		expect(water(10, 3)).toBe(WATER_SHALLOW)
		// the level ground, and the basin apart: dry
		expect(water(20, 20)).toBe(WATER_NONE)
		expect(water(32, 32)).toBe(WATER_NONE)
		expect(editor.steps.undo[0]).toBe('Flood the land')
		editor.undo()
		expect(water(3, 3)).toBe(WATER_NONE)
		// a click where the land is not that low floods nothing
		editor.brushes.beginStroke('flood', { x: 20, z: 20 }, { ...brush, height: -0.2 })
		expect(editor.map.water.every((cell) => cell === WATER_NONE)).toBe(true)
	})
})

describe('brushes kept fair by the map’s symmetry', () => {
	it('roughen the land the same on both sides', () => {
		const editor = editorFor(32)
		editor.symmetry = 'x'
		hold(editor, 'noise', { x: 8, z: 12 }, { radius: 4, strength: 2 }, 1)
		for (let z = 8; z <= 16; z++) for (let x = 4; x <= 12; x++) expect(ground(editor, 32 - x, z)).toBeCloseTo(ground(editor, x, z), 5)
		expect([...editor.map.ground].some((h) => h !== 0)).toBe(true)
	})

	it('scatter the same trees on both sides', () => {
		const editor = editorFor(32)
		editor.symmetry = 'half'
		editor.brushes.beginStroke('scatter', { x: 8.5, z: 10.5 }, { ...brush, radius: 4, strength: 0.5 })
		editor.brushes.continueStroke({ x: 12.5, z: 10.5 }, 1 / 30)
		editor.brushes.endStroke()
		const cells = editor.map.objects.map((object) => `${Math.floor(object.x)},${Math.floor(object.z)}`)
		expect(cells.length).toBeGreaterThan(2)
		for (const object of editor.map.objects) expect(cells).toContain(`${31 - Math.floor(object.x)},${31 - Math.floor(object.z)}`)
	})

	it('scatter doodads mirrored within their cells too, facing as mirrored', () => {
		for (const symmetry of ['x', 'z', 'half', 'quarter'] as const) {
			const editor = editorFor(32)
			editor.symmetry = symmetry
			editor.brushes.beginStroke('scatter', { x: 8.5, z: 10.5 }, { ...brush, radius: 4, strength: 1, doodads: ['rock.glb'] })
			editor.brushes.continueStroke({ x: 10.5, z: 10.5 }, 1 / 30)
			editor.brushes.endStroke()
			const { doodads } = editor.map
			expect(doodads.length).toBeGreaterThan(4)
			const first = doodads.filter((doodad) => doodad.x < 16 && doodad.z < 16 && Math.hypot(doodad.x - 9.5, doodad.z - 10.5) < 6)
			expect(first.length).toBeGreaterThan(0)
			for (const doodad of first) {
				// each of its mirrored places has one, where the symmetry takes this one, facing as it would there
				for (const mirror of editor.batch.mirrors({ x: doodad.x, z: doodad.z, facing: doodad.yaw }).slice(1)) {
					const there = doodads.find((other) => Math.hypot(other.x - mirror.x, other.z - mirror.z) < 1e-3)
					expect(there, `${symmetry}: a doodad at ${mirror.x}, ${mirror.z}`).toBeDefined()
					const turn = Math.abs(((there!.yaw - mirror.facing) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
					// (each a hundredth of a turn as written: `fine`)
					expect(Math.min(turn, Math.PI * 2 - turn)).toBeLessThan(0.011)
				}
			}
		}
	})

	it('turn a quarter only on a square map: half a turn on another', () => {
		const editor = new MapEditor(createMap({ width: 48, depth: 24 }), registry)
		editor.symmetry = 'quarter'
		hold(editor, 'paint', { x: 20.5, z: 10.5 }, { radius: 0.5, tile: 2 }, 0.1)
		// half a turn round the middle (24, 12); a quarter would have painted (25, 8), which no half of the map is of
		expect(tile(editor, 27, 13)).toBe(2)
		expect(tile(editor, 25, 8)).toBe(0)
		expect(editor.map.tiles.filter((t) => t === 2).length).toBe(2)
	})

	it('work nothing out again for a brush held still over what it painted', () => {
		const editor = editorFor(32)
		let changes = 0
		const was = editor.groundChanged.bind(editor)
		editor.groundChanged = (area) => (changes++, was(area))
		editor.brushes.beginStroke('paint', { x: 6.5, z: 6.5 }, { ...brush, radius: 2, tile: 2 })
		for (let t = 0; t < 30; t++) editor.brushes.continueStroke({ x: 6.5, z: 6.5 }, 1 / 30)
		editor.brushes.endStroke()
		expect(changes).toBe(1)
	})
})

describe('the eyedropper and the other way of a brush', () => {
	function hostOf(editor: MapEditor, picked: object) {
		const tool = { picked, brush: { ...brush } as BrushOptions }
		const said: string[] = []
		const host = {
			doc: editor,
			tool,
			changes: { mark: () => {} },
			say: (words: string) => said.push(words),
			setTool: (next: object) => (tool.picked = next as typeof tool.picked),
			changed: () => {},
			screen: { showBrush: () => {} }
		} as unknown as ToolHost
		return { host, tool, said }
	}

	it('takes the tile for paint, the value for a layer of cells and for pathing, under the pointer', () => {
		const editor = editorFor()
		editor.map.tiles[5 * 48 + 5] = 3
		const { host, tool } = hostOf(editor, { kind: 'brush', brush: 'paint' })
		expect(pickUnderBrush(host, { x: 5.5, z: 5.5 })).toBe(true)
		expect(tool.brush.tile).toBe(3)
		editor.map.cells = { cliffLooks: new Uint8Array(48 * 48) }
		editor.map.cells.cliffLooks[6 * 48 + 6] = 4
		tool.picked = { kind: 'brush', brush: 'cells' }
		tool.brush.cellLayer = 'cliffLooks'
		expect(pickUnderBrush(host, { x: 6.5, z: 6.5 })).toBe(true)
		expect(tool.brush.cellValue).toBe(4)
		editor.map.pathing = new Uint8Array(48 * 48)
		editor.map.pathing[7 * 48 + 7] = 2
		tool.picked = { kind: 'brush', brush: 'pathing' }
		expect(pickUnderBrush(host, { x: 7.5, z: 7.5 })).toBe(true)
		expect(tool.brush.pathing).toBe(2)
		// a brush that takes nothing, and off the map
		tool.picked = { kind: 'brush', brush: 'scatter' }
		expect(pickUnderBrush(host, { x: 7.5, z: 7.5 })).toBe(false)
		tool.picked = { kind: 'brush', brush: 'paint' }
		expect(pickUnderBrush(host, { x: -1, z: 7.5 })).toBe(false)
	})

	it('takes with Ctrl held instead of painting; lowers for raise and lowers a cliff with Shift held', () => {
		const editor = editorFor()
		editor.map.tiles[5 * 48 + 5] = 3
		const { host, tool } = hostOf(editor, { kind: 'brush', brush: 'paint' })
		const stroke = new StrokeTool(host)
		stroke.pointerDown({ x: 0, y: 0, ground: { x: 5.5, z: 5.5 }, shift: false, ctrl: true })
		expect(stroke.busy).toBe(false)
		expect(tool.brush.tile).toBe(3)
		tool.picked = { kind: 'brush', brush: 'raise' }
		stroke.pointerDown({ x: 0, y: 0, ground: { x: 20, z: 20 }, shift: true })
		for (let t = 0; t < 30; t++) stroke.frame({ x: 20, z: 20 }, 1 / 30)
		stroke.pointerUp()
		expect(ground(editor, 20, 20)).toBeLessThan(0)
	})
})

describe('a brush that clears what stands in its way (Clear scenery and grass)', () => {
	/** A map with trees, rocks, a bridge, a soldier, a farm and a mine about (20, 20), and grass and bushes all over it */
	function forest(size = 48) {
		const editor = editorFor(size)
		for (const [x, z] of [
			[20.5, 20.5],
			[21.5, 19.5],
			[18.5, 21.5],
			[26.5, 20.5],
			[13.5, 20.5]
		])
			editor.objects.place('tree', MAP_NEUTRAL, { x, z })
		editor.objects.place('soldier', 1, { x: 19, z: 19 })
		editor.objects.place('supply', 1, { x: 22, z: 22 })
		editor.objects.place('mine', MAP_NEUTRAL, { x: 16, z: 18 })
		editor.markers.addDoodad('rock.glb', { x: 20, z: 21 })
		editor.markers.addDoodad('rock.glb', { x: 30, z: 30 })
		editor.markers.addDoodad('bridge.glb', { x: 19, z: 20 }, { bridge: true, radius: 1 })
		editor.map.cells = { grass: new Uint8Array(size * size).fill(1), bushes: new Uint8Array(size * size).fill(2) }
		return editor
	}
	const state = (editor: MapEditor) =>
		structuredClone({ objects: editor.map.objects, doodads: editor.map.doodads, cells: editor.map.cells, tiles: editor.map.tiles })
	const clears: Partial<BrushOptions> = { clears: true, clearCells: ['grass', 'bushes'] }
	const types = (editor: MapEditor) => editor.map.objects.map((object) => object.type).sort()

	it('clears nothing when the box is off: the brush draws around what stands', () => {
		const editor = forest()
		const before = state(editor)
		hold(editor, 'paint', { x: 20, z: 20 }, { radius: 3, tile: 2 }, 0)
		const after = state(editor)
		expect(after.objects).toEqual(before.objects)
		expect(after.doodads).toEqual(before.doodads)
		expect(after.cells).toEqual(before.cells)
		expect(tile(editor, 20, 20)).toBe(2)
	})

	it('takes away the trees and rocks under a paint stroke and cuts the grass there, nothing outside it; units, buildings, a mine and a bridge stay', () => {
		const editor = forest()
		hold(editor, 'paint', { x: 20, z: 20 }, { radius: 3, tile: 2, ...clears }, 0)
		// the trees within 3 of (20, 20) are gone, the two further off stay
		expect(types(editor)).toEqual(['mine', 'soldier', 'supply', 'tree', 'tree'])
		expect(editor.map.objects.filter((object) => object.type === 'tree').map((tree) => tree.x)).toEqual([26.5, 13.5])
		expect(editor.map.doodads.map((doodad) => doodad.model).sort()).toEqual(['bridge.glb', 'rock.glb'])
		expect(editor.map.doodads.find((doodad) => doodad.model === 'rock.glb')!.x).toBe(30)
		const grass = editor.map.cells!.grass
		const bushes = editor.map.cells!.bushes
		for (let z = 0; z < 48; z++)
			for (let x = 0; x < 48; x++) {
				const under = Math.hypot(x + 0.5 - 20, z + 0.5 - 20) <= 3
				expect(grass[z * 48 + x], `grass at ${x}, ${z}`).toBe(under ? 0 : 1)
				expect(bushes[z * 48 + x], `bushes at ${x}, ${z}`).toBe(under ? 0 : 2)
				expect(tile(editor, x, z), `paint at ${x}, ${z}`).toBe(under ? 2 : 0)
			}
	})

	it('is one step of the history, which keeps the part of each layer that changed: undone, all of it is back as it was, ids and all; redone, gone again', () => {
		const editor = forest()
		const before = state(editor)
		const operations: Operation[] = []
		editor.onOperation((operation, how) => void (how === 'done' && operations.push(operation)))
		editor.brushes.beginStroke('paint', { x: 16, z: 20 }, { ...brush, radius: 2.5, tile: 3, ...clears })
		for (let x = 16; x <= 24; x += 0.5) editor.brushes.continueStroke({ x, z: 20 }, 1 / 30)
		editor.brushes.endStroke()
		const after = state(editor)
		expect(after.objects.length).toBeLessThan(before.objects.length)
		expect(after.doodads.length).toBeLessThan(before.doodads.length)
		expect(operations).toHaveLength(1)
		expect(editor.steps.undo[0]).toBe('Paint the ground')
		// the rectangle the stroke went over, not the whole layer
		for (const change of operations[0].layers) expect(change.width * change.depth).toBeLessThanOrEqual(16 * 8)
		expect(operations[0].layers.map((change) => change.layer).sort()).toEqual(['cells:bushes', 'cells:grass', 'tiles'])
		expect(patchesOf(operations[0], 'objects').every((patch) => patch.before && !patch.after)).toBe(true)
		editor.undo()
		expect(state(editor)).toEqual(before)
		editor.redo()
		expect(state(editor)).toEqual(after)
	})

	it('clears under the heights brushes, a square brush to its corners', () => {
		const editor = forest()
		hold(editor, 'raise', { x: 20, z: 20 }, { radius: 2, shape: 'square', ...clears }, 0.2)
		// (21.5, 19.5) and (18.5, 21.5) are in the square, and (20.5, 20.5)
		expect(types(editor)).toEqual(['mine', 'soldier', 'supply', 'tree', 'tree'])
		expect(editor.map.cells!.grass[18 * 48 + 18]).toBe(0)
		expect(editor.map.cells!.grass[17 * 48 + 17]).toBe(1)
		expect(ground(editor, 20, 20)).toBeGreaterThan(0)
	})

	it('does not cut the grass the cells brush paints: the other layers and the scenery only', () => {
		const editor = forest()
		hold(editor, 'cells', { x: 20, z: 20 }, { radius: 3, cellLayer: 'grass', cellValue: 3, ...clears }, 0)
		expect(editor.map.cells!.grass[20 * 48 + 20]).toBe(3)
		expect(editor.map.cells!.bushes[20 * 48 + 20]).toBe(0)
		expect(editor.map.cells!.bushes[10 * 48 + 10]).toBe(2)
		expect(types(editor)).toEqual(['mine', 'soldier', 'supply', 'tree', 'tree'])
	})

	it('does not clear under fill, which has no footprint', () => {
		const editor = forest()
		const before = state(editor)
		hold(editor, 'fill', { x: 20, z: 20 }, { tile: 2, ...clears }, 0)
		expect(state(editor).objects).toEqual(before.objects)
		expect(state(editor).cells).toEqual(before.cells)
	})

	it('clears where the map’s symmetry mirrors the stroke too', () => {
		const editor = forest()
		editor.symmetry = 'x'
		// a tree where the mirror of (20, 20) is: (28, 20)
		editor.objects.place('tree', MAP_NEUTRAL, { x: 28.5, z: 20.5 })
		hold(editor, 'paint', { x: 20, z: 20 }, { radius: 1.2, tile: 2, ...clears }, 0)
		expect(editor.map.objects.some((object) => object.type === 'tree' && object.x === 28.5)).toBe(false)
		expect(editor.map.cells!.grass[20 * 48 + 27]).toBe(0)
		expect(editor.map.cells!.grass[20 * 48 + 20]).toBe(0)
		// and (26.5, 20.5), out of both
		expect(editor.map.objects.some((object) => object.type === 'tree' && object.x === 26.5)).toBe(true)
	})

	it('clears from the editor’s brush when its settings say so, the layers of grass and bushes alone (StrokeTool)', () => {
		for (const on of [false, true]) {
			const editor = forest()
			// a layer of the game's that is no grass: never cut
			editor.map.cells!.blight = new Uint8Array(48 * 48).fill(1)
			const tool = { picked: { kind: 'brush', brush: 'paint' }, brush: { ...brush, radius: 3, tile: 2 } as BrushOptions }
			const host = {
				doc: editor,
				tool,
				prefs: { ...DEFAULT_PREFS, clearUnderBrush: on },
				styles: {
					layers: () => [{ id: 'grass' }, { id: 'bushes' }, { id: 'blight' }],
					isFoliage: (layer: string) => layer !== 'blight'
				},
				changes: { mark: () => {} },
				changed: () => {},
				screen: { showBrush: () => {} }
			} as unknown as ToolHost
			const stroke = new StrokeTool(host)
			stroke.pointerDown({ x: 0, y: 0, ground: { x: 20, z: 20 }, shift: false })
			stroke.frame({ x: 21, z: 20 }, 1 / 30)
			stroke.pointerUp()
			expect(editor.map.cells!.grass[20 * 48 + 20]).toBe(on ? 0 : 1)
			expect(editor.map.cells!.bushes[20 * 48 + 20]).toBe(on ? 0 : 2)
			expect(editor.map.cells!.blight[20 * 48 + 20]).toBe(1)
			expect(types(editor).filter((type) => type === 'tree')).toHaveLength(on ? 2 : 5)
			// what the brush is set to is left as it was: the box is the settings', not the brush's
			expect(tool.brush.clears).toBeUndefined()
		}
	})

	it('is remembered with the editor’s settings, off when nothing was said', () => {
		expect(DEFAULT_PREFS.clearUnderBrush).toBe(false)
		expect(parsePrefs(null).clearUnderBrush).toBe(false)
		expect(parsePrefs(JSON.stringify({ clearUnderBrush: true })).clearUnderBrush).toBe(true)
		expect(parsePrefs(JSON.stringify({ clearUnderBrush: 'yes' })).clearUnderBrush).toBe(false)
	})
})

/**
 * The ground worked out again where it changed, not all over: a brush on a big map changes a few cells. What a patch
 * gives has to be what working the whole out again gives, number for number
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, mapTerrain, Rng, type Terrain, type Vec2 } from '@v12-engine/engine'
import { type BrushTool, MapEditor } from '../../../packages/editor/src/editor/MapEditor'
import { waterNormals } from '../../../packages/client/src/client/groundLooks'
import { GroundBuffers } from '../../../packages/client/src/lite/ground/buffers'
import { tileColors } from '../../../packages/client/src/client/groundColors'
import { melee } from '#example/games/melee/index'

const registry = createRegistry(melee)
const colors = tileColors(registry)
const TOOLS: BrushTool[] = [
	'raise',
	'lower',
	'smooth',
	'flatten',
	'setHeight',
	'noise',
	'terrace',
	'cliffUp',
	'cliffDown',
	'ramp',
	'unramp',
	'deepWater',
	'shallowWater',
	'dry',
	'paint',
	'fill'
]

/** Strokes of every brush at random, with some undone: what an afternoon in the editor does to a map */
function* afternoon(editor: MapEditor, seed: number, strokes: number): Generator<void> {
	const rng = new Rng(seed)
	const spot = (): Vec2 => ({ x: 4 + rng.next() * 56, z: 4 + rng.next() * 56 })
	for (let i = 0; i < strokes; i++) {
		if (rng.next() < 0.15 && editor.canUndo) editor.undo()
		else {
			const tool = TOOLS[Math.floor(rng.next() * TOOLS.length)]
			const options = {
				radius: 1 + rng.next() * 5,
				strength: 2 + rng.next() * 6,
				tile: 1 + Math.floor(rng.next() * 7),
				scatter: 'tree',
				looks: [],
				variance: 0,
				shape: rng.next() < 0.5 ? ('round' as const) : ('square' as const),
				softness: rng.next(),
				height: rng.next() * 6 - 1
			}
			editor.brushes.beginStroke(tool, spot(), options)
			for (let s = 0; s < 4; s++) editor.brushes.continueStroke(spot(), 1 / 30)
			editor.brushes.endStroke()
		}
		yield
	}
}

/** The largest difference between two lists of numbers */
const furthest = (a: ArrayLike<number>, b: ArrayLike<number>) => {
	let most = 0
	for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i]))
	return most
}

const terrainOf = (terrain: Terrain) => ({
	heights: terrain.heights,
	waterHeights: terrain.waterHeights,
	levels: terrain.levels,
	water: terrain.water,
	tiles: terrain.tiles
})

describe('the terrain of a map, worked out where it changed', () => {
	// a hundred and twenty strokes, each with the whole map worked out again to compare: slow when everything runs at once
	it('is what the whole map worked out again is, after every stroke', () => {
		const editor = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		let checked = 0
		for (const _ of afternoon(editor, 3, 120)) {
			expect(terrainOf(editor.terrain)).toEqual(terrainOf(mapTerrain(editor.map)))
			checked++
		}
		expect(checked).toBe(120)
	}, 30_000)

	it('is said to whoever draws it as the cells around the stroke, not the map', () => {
		const editor = new MapEditor(createMap({ width: 128, depth: 128 }), registry)
		// a new editor draws all of it once
		expect(editor.takeGroundChange()).toBe('all')
		expect(editor.takeGroundChange()).toBeNull()
		editor.brushes.beginStroke('raise', { x: 60, z: 60 }, { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 })
		editor.brushes.endStroke()
		const patch = editor.takeGroundChange()
		expect(patch).not.toBe('all')
		const { x, z, width, depth } = patch as Exclude<typeof patch, 'all' | null>
		// the brush, and the reach of a ramp around it
		expect(x).toBeGreaterThan(48)
		expect(z).toBeGreaterThan(48)
		expect(width).toBeLessThan(24)
		expect(depth).toBeLessThan(24)
		// undone: a patch around the corners the stroke changed, which the history knows exactly
		editor.undo()
		const undone = editor.takeGroundChange() as { x: number; z: number; width: number; depth: number }
		expect(Math.abs(undone.x + undone.width / 2 - 60)).toBeLessThan(1)
		expect(undone.width).toBeLessThan(24)
	})
})

describe('the ground drawn where it changed', () => {
	it('has the very positions, colours and normals the whole ground worked out again has', () => {
		const editor = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const { indices } = editor.terrain.buildMesh()
		const count = editor.terrain.heights.length
		const rng = new Rng(5)
		const shades = Float32Array.from({ length: count }, () => 0.94 + rng.next() * 0.12)
		const jitter = Float32Array.from({ length: count }, () => (rng.next() - 0.5) * 0.25)
		const patched = new GroundBuffers(editor.terrain, indices.slice(), shades, jitter)
		patched.update(colors)
		editor.takeGroundChange()
		let patches = 0
		for (const _ of afternoon(editor, 9, 60)) {
			const change = editor.takeGroundChange()
			if (!change) continue
			if (!patched.update(colors, change === 'all' ? undefined : change)) patches++
			const whole = new GroundBuffers(editor.terrain, indices.slice(), shades, jitter)
			whole.update(colors)
			expect(furthest(patched.positions, whole.positions)).toBe(0)
			expect(furthest(patched.colors, whole.colors)).toBeLessThan(1e-6)
			expect(furthest(patched.normals, whole.normals)).toBeLessThan(1e-6)
		}
		// most strokes leave the lowest and the highest ground as it was: those are patches
		expect(patches).toBeGreaterThan(20)
	})
})

describe('the colour of the ground', () => {
	it('stays where it is when a river is dug or a hill raised somewhere else', () => {
		const editor = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const { indices } = editor.terrain.buildMesh()
		const count = editor.terrain.heights.length
		const buffers = new GroundBuffers(editor.terrain, indices, new Float32Array(count).fill(1), new Float32Array(count))
		const colors = tileColors(registry)
		buffers.update(colors)
		const far = (10 * 65 + 10) * 4
		const before = [...buffers.colors.slice(far, far + 3)]
		const options = { radius: 4, strength: 6, tile: 1, scatter: 'tree', looks: [], variance: 0, shape: 'round' as const, softness: 0.5, height: 0 }
		for (const [tool, at] of [
			['deepWater', { x: 50, z: 50 }],
			['raise', { x: 40, z: 20 }]
		] as const) {
			editor.brushes.beginStroke(tool, at, options)
			for (let s = 0; s < 4; s++) editor.brushes.continueStroke(at, 1 / 30)
			editor.brushes.endStroke()
		}
		buffers.update(colors)
		expect([...buffers.colors.slice(far, far + 3)]).toEqual(before)
	})
})

describe('the light on water', () => {
	it('changes smoothly from vertex to vertex over uneven ground, and faces up where the water is flat', () => {
		const terrain = mapTerrain(createMap({ width: 16, depth: 16 }))
		const { vertsX, vertsZ } = terrain
		// a step in the surface halfway across: a grid of flat cells would turn at once there
		for (let iz = 0; iz < vertsZ; iz++) for (let ix = 0; ix < vertsX; ix++) terrain.waterHeights[iz * vertsX + ix] = ix < 8 ? 0 : 1
		const vertexOf = Int32Array.from({ length: vertsX * vertsZ }, (_, i) => i)
		const normals = waterNormals(terrain, vertexOf, vertsX * vertsZ)
		const x = (ix: number) => normals[(8 * vertsX + ix) * 3]
		// leaning away from the step on either side of it, more the nearer, and up far from it
		expect(x(2)).toBeCloseTo(0)
		expect(normals[(8 * vertsX + 2) * 3 + 1]).toBeCloseTo(1)
		expect(x(6)).toBeLessThan(0)
		expect(x(7)).toBeLessThan(x(6))
		for (let ix = 1; ix < vertsX; ix++) expect(Math.abs(x(ix) - x(ix - 1))).toBeLessThan(0.25)
	})
})

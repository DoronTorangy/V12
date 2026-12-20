/**
 * Working with many things at once in the editor: a map kept fair by symmetry, copies put down elsewhere and on
 * another map, things lined up and spread out, and doodads scattered with a brush
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, MAP_NEUTRAL } from '@v12-engine/engine'
import { type BrushOptions, MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const editorFor = (size = 64) => new MapEditor(createMap({ width: size, depth: size }), registry)
const brush: BrushOptions = { radius: 2, strength: 4, tile: 4, scatter: 'tree', looks: [], variance: 0 }
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6

describe('symmetry', () => {
	it('mirrors a place, and the way it faces, as the map is kept fair', () => {
		const editor = editorFor()
		const at = { x: 10, z: 20, facing: 0.5 }
		const places = (symmetry: MapEditor['symmetry']) => {
			editor.symmetry = symmetry
			return editor.batch.mirrors(at).map(({ x, z, facing }) => [x, z, Math.round(facing * 1000) / 1000])
		}
		expect(places('none')).toEqual([[10, 20, 0.5]])
		expect(places('x')).toEqual([
			[10, 20, 0.5],
			[54, 20, Math.round((Math.PI * 2 - 0.5) * 1000) / 1000]
		])
		expect(places('z')[1].slice(0, 2)).toEqual([10, 44])
		expect(places('both')).toHaveLength(4)
		expect(places('half')[1]).toEqual([54, 44, Math.round((0.5 + Math.PI) * 1000) / 1000])
		const quarter = places('quarter')
		expect(quarter.map(([x, z]) => [x, z])).toEqual([
			[10, 20],
			[44, 10],
			[54, 44],
			[20, 54]
		])
		// the middle is mirrored onto itself: once
		editor.symmetry = 'both'
		expect(editor.batch.mirrors({ x: 32, z: 32, facing: 0 })).toHaveLength(1)
	})

	it('puts down and paints on every side as one step', () => {
		const editor = editorFor()
		editor.symmetry = 'half'
		const placed = editor.batch.placeMirrored('soldier', 1, { x: 10.5, z: 12.5 }, 0)
		expect(placed.map((object) => [object.x, object.z])).toEqual([
			[10.5, 12.5],
			[53.5, 51.5]
		])
		expect(near(placed[1].facing, Math.PI)).toBe(true)
		expect(editor.steps.undo).toEqual(['Place Soldier'])
		editor.brushes.beginStroke('paint', { x: 8.5, z: 8.5 }, brush)
		editor.brushes.endStroke()
		expect(editor.map.tiles[8 * 64 + 8]).toBe(4)
		expect(editor.map.tiles[55 * 64 + 55]).toBe(4)
		editor.undo()
		expect(editor.map.tiles[55 * 64 + 55]).toBe(0)
		const doodads = editor.batch.addDoodadMirrored('props/rock.glb', { x: 5, z: 5 }, { yaw: 1 })
		expect(doodads.map((doodad) => [doodad.x, doodad.z])).toEqual([
			[5, 5],
			[59, 59]
		])
	})
})

describe('copying and pasting', () => {
	it('puts down copies around a point with ids and names of their own, as one step', () => {
		const editor = editorFor()
		const tower = editor.objects.place('tower', 1, { x: 10, z: 10 })!
		editor.names.setName({ object: tower.id }, 'gate')
		editor.objects.place('soldier', 1, { x: 14.5, z: 10.5 })
		const point = editor.markers.addPoint({ x: 12, z: 14 }, 1, 'spawn')!
		const doodad = editor.markers.addDoodad('props/rock.glb', { x: 12, z: 6 }, { tint: [1, 0, 0] })
		const clip = editor.batch.copy({ objects: editor.map.objects.map((o) => o.id), points: [point.id], doodads: [doodad.id] })
		// around their middle
		expect(clip.points[0]).toMatchObject({ name: 'spawn' })
		const made = editor.batch.paste(JSON.parse(JSON.stringify(clip)), { x: 40, z: 40 })
		expect(made.objects).toHaveLength(2)
		expect(made.points).toHaveLength(1)
		expect(made.doodads).toHaveLength(1)
		expect(editor.steps.undo[0]).toBe('Paste 4 copies')
		const pastedPoint = editor.markers.point(made.points[0])!
		expect(pastedPoint.name).toBe('spawn-2')
		expect(pastedPoint.facing).toBe(1)
		const pastedTower = editor.objects.object(made.objects[0])!
		expect(pastedTower.name).toBe('gate-2')
		expect(editor.markers.doodad(made.doodads[0])).toMatchObject({ tint: [1, 0, 0] })
		// kept apart as they were
		expect(pastedPoint.x - editor.markers.doodad(made.doodads[0])!.x).toBeCloseTo(point.x - doodad.x)
		editor.undo()
		expect(editor.map.objects).toHaveLength(2)
		expect(editor.map.points).toHaveLength(1)
	})

	it('leaves out what does not fit, or is not of the game, and gives what belongs to nobody here to the neutrals', () => {
		const editor = editorFor()
		const clip = {
			kind: 'v12-clip' as const,
			objects: [
				{ id: 1, type: 'soldier', owner: 7, x: 0, z: 0, facing: 0, scale: 1 },
				{ id: 2, type: 'dragon-of-another-game', owner: 1, x: 2, z: 0, facing: 0, scale: 1 }
			],
			camps: [],
			regions: [],
			points: [],
			paths: [],
			doodads: []
		}
		const made = editor.batch.paste(clip, { x: 20.5, z: 20.5 })
		expect(made.objects).toHaveLength(1)
		expect(editor.objects.object(made.objects[0])!.owner).toBe(MAP_NEUTRAL)
	})
})

describe('arranging', () => {
	it('lines things up, and spreads them out evenly', () => {
		const editor = editorFor()
		const a = editor.markers.addDoodad('props/rock.glb', { x: 10, z: 10 })
		const b = editor.markers.addDoodad('props/rock.glb', { x: 13, z: 14 })
		const c = editor.markers.addDoodad('props/rock.glb', { x: 22, z: 12 })
		const point = editor.markers.addPoint({ x: 30, z: 20 })!
		const ids = { doodads: [a.id, b.id, c.id], points: [point.id] }
		editor.batch.arrange(ids, 'alignX')
		expect(editor.map.doodads.map((d) => d.z)).toEqual([14, 14, 14])
		expect(editor.markers.point(point.id)!.z).toBe(14)
		editor.batch.arrange(ids, 'spreadX')
		expect(editor.map.doodads.map((d) => d.x)).toEqual([10, 16.67, 23.33])
		expect(editor.markers.point(point.id)!.x).toBe(30)
		expect(editor.steps.undo.slice(0, 2)).toEqual(['Spread out along x', 'Line up along x'])
	})
})

describe('scattering doodads', () => {
	it('puts down doodads of the models picked, one to a cell, each turned its own way', () => {
		const editor = editorFor()
		editor.brushes.beginStroke(
			'scatter',
			{ x: 32, z: 32 },
			{ ...brush, radius: 5, strength: 1, doodads: ['props/rock.glb', 'props/bush.glb'], variance: 0.3 }
		)
		editor.brushes.continueStroke({ x: 32, z: 32 }, 1 / 30)
		editor.brushes.endStroke()
		const { doodads } = editor.map
		expect(doodads.length).toBeGreaterThan(5)
		expect(new Set(doodads.map((d) => d.model))).toEqual(new Set(['props/rock.glb', 'props/bush.glb']))
		expect(new Set(doodads.map((d) => `${Math.floor(d.x)},${Math.floor(d.z)}`)).size).toBe(doodads.length)
		expect(doodads.every((d) => d.scale[0] >= 0.7 && d.scale[0] <= 1.3)).toBe(true)
		expect(editor.map.objects).toHaveLength(0)
		expect(editor.steps.undo).toHaveLength(1)
	})
})

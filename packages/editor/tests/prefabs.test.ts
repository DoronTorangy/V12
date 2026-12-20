/**
 * Prefabs: what was selected on a map saved with the game under a name, and put down again on any of its maps as
 * copies. The dev server keeps them as files of the game, `src/games/<game>/prefabs/<name>.prefab.json`
 */
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import { createMap, createRegistry, mapText, parseMap, withoutEditor } from '@v12-engine/engine'
import { answer } from '../plugin/editorFiles'
import * as looksFile from '@v12-engine/client/looks-file'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

describe('prefabs', () => {
	it('are kept as files of the game, and put down again on another map', async () => {
		const root = await mkdtemp(join(tmpdir(), 'vg-prefabs-'))
		try {
			await mkdir(join(root, 'src/games/fixture'), { recursive: true })
			const files = { ...engine, ...looksFile }
			const registry = createRegistry(fixture)
			const one = new MapEditor(createMap({ width: 48, depth: 48 }), registry)
			const tower = one.objects.place('tower', 1, { x: 10, z: 10 })!
			const fire = one.markers.addDoodad('props/flag.glb', { x: 12, z: 10 })
			const clip = one.batch.copy({ objects: [tower.id], doodads: [fire.id] })
			const file = { name: 'outpost', version: 1, contents: clip }
			expect((await answer(files, root, 'PUT', 'prefab?game=fixture&name=outpost', JSON.stringify(file))).status).toBe(200)
			expect(await readdir(join(root, 'src/games/fixture/prefabs'))).toEqual(['outpost.prefab.json'])
			const listed = (await answer(files, root, 'GET', 'prefabs?game=fixture')).body as { prefabs: { name: string; clip: typeof file }[] }
			expect(listed.prefabs.map((prefab) => prefab.name)).toEqual(['outpost'])
			// on another map: copies, around where it is put down
			const two = new MapEditor(createMap({ width: 48, depth: 48 }), registry)
			const made = two.batch.paste(listed.prefabs[0].clip.contents, { x: 30, z: 30 })
			expect(made.objects).toHaveLength(1)
			expect(made.doodads).toHaveLength(1)
			expect(two.markers.doodad(made.doodads[0])!.x - two.objects.object(made.objects[0])!.x).toBeCloseTo(2, 0)
			// nothing that is not a prefab's file (a bare copy is none), or by a name that leads out
			expect((await answer(files, root, 'PUT', 'prefab?game=fixture&name=bad', '{"kind":"map"}')).status).toBe(400)
			expect((await answer(files, root, 'PUT', 'prefab?game=fixture&name=bare', JSON.stringify(clip))).status).toBe(400)
			expect((await answer(files, root, 'PUT', 'prefab?game=fixture&name=../x', JSON.stringify(file))).status).toBe(400)
			// and a prefab is taken away
			expect(
				(await answer(files, root, 'PUT', 'prefab?game=fixture&name=gate', JSON.stringify({ name: 'gate', version: 3, contents: clip }))).status
			).toBe(200)
			expect((await answer(files, root, 'DELETE', 'prefab?game=fixture&name=gate', '')).status).toBe(200)
			expect((await answer(files, root, 'DELETE', 'prefab?game=fixture&name=gate', '')).status).toBe(404)
			expect(await readdir(join(root, 'src/games/fixture/prefabs'))).toEqual(['outpost.prefab.json'])
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})

/**
 * Prefabs with a source (master plan FA1): an instance placed stays linked to its prefab; moved as one; brought up to
 * the prefab's new version with the designer's changes kept, or made anew; written back as the prefab; let go of
 */
import { createWorldFromMap } from '@v12-engine/engine'
import { worldHash } from '@v12-engine/engine/testing'
import { type PrefabFile, readPrefabFile } from '#editor/editor/MapEditor'
import { editorDataOf } from '#editor/editor/map/editorData'

const registry = createRegistry(fixture)
const gate = (): PrefabFile => {
	const one = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
	const tower = one.objects.place('tower', 1, { x: 10, z: 10 })!
	const other = one.objects.place('tower', 1, { x: 16, z: 10 })!
	const flag = one.markers.addDoodad('props/flag.glb', { x: 13, z: 12 })
	const camp = one.objects.addCamp({ x: 13, z: 8 }, ['creep', 'creep'])!
	return { name: 'gate', version: 1, contents: one.batch.copy({ objects: [tower.id, other.id], doodads: [flag.id], camps: [camp.id] }) }
}

describe('an instance of a prefab', () => {
	it('is placed as its parts on the map and a record of them, and read off its parts', () => {
		const file = gate()
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(file, { x: 30, z: 30 })!
		expect(instance).toMatchObject({ id: 1, prefab: 'gate', version: 1 })
		expect(Object.keys(instance.parts.objects!)).toHaveLength(2)
		expect(Object.keys(instance.parts.doodads!)).toHaveLength(1)
		expect(Object.keys(instance.parts.camps!)).toHaveLength(1)
		expect(map.map.objects).toHaveLength(2)
		expect(map.prefabs.prefabInstances()).toEqual([instance])
		expect(map.prefabs.instanceOf({ object: map.map.objects[0].id })).toBe(instance)
		expect(map.prefabs.instanceOf({ doodad: map.map.doodads[0].id })).toBe(instance)
		const pose = map.prefabs.prefabPose(instance)
		expect(pose.at.x).toBeCloseTo(30, 0)
		expect(pose.at.z).toBeCloseTo(30, 0)
		expect(pose.turn).toBe(0)
		expect(pose.scale).toBe(1)
		expect(map.prefabs.instanceCount(instance)).toEqual({ present: 4, placed: 4 })
		// undone, nothing of it is left
		map.undo()
		expect(map.map.objects).toHaveLength(0)
		expect(map.prefabs.prefabInstances()).toEqual([])
		map.redo()
		expect(map.prefabs.prefabInstances()).toHaveLength(1)
	})

	it('is the editor’s own: a game played from the map is given its parts, not the record of them (bug 7)', () => {
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		map.prefabs.placePrefab(gate(), { x: 30, z: 30 })
		expect(editorDataOf(map.map).prefabs).toHaveLength(1)
		// in the map's editor table, not in the data the game's rules read
		expect(map.map.data).toEqual({})
		const played = withoutEditor(map.map)
		expect(played.editor).toBeUndefined()
		expect(played.objects).toBe(map.map.objects)
		// the map itself keeps it, for the editor to open again, and its file too
		expect(editorDataOf(map.map).prefabs).toHaveLength(1)
		expect(editorDataOf(parseMap(JSON.parse(mapText(map.map)))).prefabs).toEqual(editorDataOf(map.map).prefabs)
	})

	it('is placed turned and sized, and its pose says so', () => {
		const file = gate()
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(file, { x: 30, z: 30 }, { turn: Math.PI / 2, scale: 1.5 })!
		const pose = map.prefabs.prefabPose(instance)
		expect(pose.turn).toBeCloseTo(Math.PI / 2, 2)
		expect(pose.scale).toBeCloseTo(1.5, 2)
		expect(pose.at.x).toBeCloseTo(30, 0)
	})

	it('moves as one: its parts moved, the pose follows', () => {
		const file = gate()
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(file, { x: 30, z: 30 })!
		const ids = map.prefabs.instanceParts(instance)
		expect(map.objects.moveObjects([...ids.objects!].map((id) => ({ id, x: map.objects.object(id)!.x + 10, z: map.objects.object(id)!.z })))).toBe(
			true
		)
		map.batch.transformMarkers(map.batch.markersOf(ids), { x: 30, z: 30 }, { dx: 10 })
		for (const id of ids.camps!) map.objects.moveCamp(id, { x: map.objects.camp(id)!.x + 10, z: map.objects.camp(id)!.z })
		expect(map.prefabs.prefabPose(instance).at.x).toBeCloseTo(40, 0)
	})

	it('is brought to the prefab’s new version, keeping what was changed of it here', () => {
		const file = gate()
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(file, { x: 30, z: 30 })!
		// the designer: the first tower moved a little, the camp's units changed
		const [first, second] = file.contents.objects.map((o) => instance.parts.objects![o.id])
		const campId = instance.parts.camps![file.contents.camps[0].id]
		map.objects.moveObjects([{ id: first, x: map.objects.object(first)!.x - 2, z: map.objects.object(first)!.z }])
		map.objects.setCampUnits(campId, ['ogre'])
		// the prefab, a version on: the second tower is a barracks, the flag is gone, a supply is new, the camp has three creeps
		const next: PrefabFile = { ...file, version: 2, contents: structuredClone(file.contents) }
		next.contents.objects[1].type = 'barracks'
		next.contents.doodads = []
		next.contents.objects.push({ ...next.contents.objects[0], id: 99, type: 'supply', x: 0, z: 4 })
		next.contents.camps[0].units = ['creep', 'creep', 'creep']
		map.prefabs.updatePrefab(instance, next)
		const updated = map.prefabs.prefabInstance(instance.id)!
		expect(updated.version).toBe(2)
		// the override kept: the first tower where the designer put it
		expect(map.objects.object(first)!.x).toBeCloseTo(map.objects.object(second)!.x - 8, 0)
		// the prefab's: the second a barracks, the flag gone, the supply new, filed as a part
		expect(map.objects.object(second)!.type).toBe('barracks')
		expect(map.map.doodads).toHaveLength(0)
		expect(map.map.objects.map((o) => o.type).sort()).toEqual(['barracks', 'supply', 'tower'])
		expect(updated.parts.objects![99]).toBeDefined()
		// the designer's camp stays theirs
		expect(map.objects.camp(campId)!.units).toEqual(['ogre'])
		expect(map.prefabs.instanceOf({ object: updated.parts.objects![99] })).toBe(updated)
		// reverted: everything the prefab's, where it stands
		map.prefabs.updatePrefab(updated, next, { overrides: false })
		const reverted = map.prefabs.prefabInstance(instance.id)!
		expect(map.objects.camp(reverted.parts.camps![file.contents.camps[0].id])!.units).toEqual(['creep', 'creep', 'creep'])
		expect(map.map.objects.map((o) => o.type).sort()).toEqual(['barracks', 'supply', 'tower'])
		expect(map.prefabs.prefabPose(reverted).at.x).toBeCloseTo(30, 0)
	})

	it('is written back as the prefab, keeping the prefab’s ids of its parts, and unpacked', () => {
		const file = gate()
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(file, { x: 30, z: 30 }, { turn: Math.PI / 2 })!
		const campId = instance.parts.camps![file.contents.camps[0].id]
		map.objects.setCampUnits(campId, ['ogre'])
		const applied = map.prefabs.applyPrefab(instance)
		expect(applied.camps[0].id).toBe(file.contents.camps[0].id)
		expect(applied.camps[0].units).toEqual(['ogre'])
		// back in the prefab's own frame: the towers side by side along x again
		expect(Math.abs(applied.objects[0].z - applied.objects[1].z)).toBeLessThan(0.1)
		const next: PrefabFile = { ...file, version: 2, contents: applied }
		map.prefabs.appliedPrefab(instance, next)
		expect(map.prefabs.prefabInstance(instance.id)!.version).toBe(2)
		expect(map.prefabs.prefabProblems(new Map([['gate', next]]))).toEqual([])
		// another instance of version 1 is behind
		const other = map.prefabs.placePrefab(file, { x: 50, z: 50 })!
		const problems = map.prefabs.prefabProblems(new Map([['gate', next]]))
		expect(problems).toHaveLength(1)
		expect(problems[0].rule).toBe('prefab-behind')
		expect(problems[0].about).toEqual({ object: [...map.prefabs.instanceParts(other).objects!][0] })
		// a part gone, a prefab with no file
		map.objects.removeObjects([[...map.prefabs.instanceParts(other).objects!][0]])
		expect(
			map.prefabs
				.prefabProblems(new Map())
				.map((p) => p.rule)
				.sort()
		).toEqual(['prefab-missing', 'prefab-missing', 'prefab-parts-gone'])
		map.prefabs.unpackPrefab(other)
		expect(map.prefabs.prefabInstances()).toHaveLength(1)
		expect(map.map.objects.length).toBe(3)
	})

	it('reads a file, a copy with a name and a version (not a bare copy), and plays the same as a map without the record', async () => {
		const bare = gate().contents
		expect(readPrefabFile(bare, 'gate')).toBeUndefined()
		expect(readPrefabFile({ contents: bare }, 'gate')).toMatchObject({ name: 'gate', version: 1 })
		expect(readPrefabFile({ name: 'gate', version: 3, contents: bare }, 'x')!.version).toBe(3)
		expect(readPrefabFile({ kind: 'map' }, 'gate')).toBeUndefined()
		const map = new MapEditor(createMap({ width: 64, depth: 64, players: 2 }), registry)
		map.map.players[0].start = { x: 10, z: 10 }
		map.prefabs.placePrefab(gate(), { x: 30, z: 30 })
		const withRecord = await createWorldFromMap({ map: structuredClone(map.map), rules: fixture, seed: 3 })
		const stripped = structuredClone(map.map)
		delete stripped.editor
		const without = await createWorldFromMap({ map: stripped, rules: fixture, seed: 3 })
		for (let i = 0; i < 30; i++) {
			withRecord.step()
			without.step()
		}
		// the same game, to the hash: the record is the editor's, in the map's editor table, which no world takes (D11)
		const played = (world: typeof withRecord) => [...world.entities.values()].map((e) => [e.id, e.def.id, e.pos.x, e.pos.z, e.health, e.orders.length])
		expect(played(withRecord)).toEqual(played(without))
		expect(worldHash(withRecord)).toBe(worldHash(without))
		withRecord.dispose()
		without.dispose()
	})
})

import { prefabPicture } from '#editor/editor/prefabPicture'

describe('a prefab, kept', () => {
	it('has a picture drawn from its contents: a footprint for each building, a dot for each doodad', () => {
		const file = gate()
		const url = prefabPicture(file, registry)
		expect(url.startsWith('data:image/svg+xml')).toBe(true)
		const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1))
		expect(svg.match(/class="building"/g)).toHaveLength(2)
		expect(svg.match(/class="doodad"/g)).toHaveLength(1)
		expect(svg.match(/class="camp"/g)).toHaveLength(1)
		expect(prefabPicture({ ...file, contents: { ...file.contents, objects: [], doodads: [], camps: [] } }, registry)).toBe('')
	})

	it('renamed, its instances on the map follow, as one step', () => {
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const file = gate()
		map.prefabs.placePrefab(file, { x: 20, z: 20 })
		map.prefabs.placePrefab(file, { x: 40, z: 40 })
		map.prefabs.placePrefab({ ...file, name: 'other' }, { x: 40, z: 20 })
		map.prefabs.renamePrefabInstances('gate', 'gatehouse')
		expect(map.prefabs.prefabInstancesOf('gatehouse')).toHaveLength(2)
		expect(map.prefabs.prefabInstancesOf('gate')).toHaveLength(0)
		expect(map.prefabs.prefabInstancesOf('other')).toHaveLength(1)
		map.undo()
		expect(map.prefabs.prefabInstancesOf('gate')).toHaveLength(2)
	})
})

import { leaveOut } from '#editor/editor/map/prefabs'

describe('a placement that varies', () => {
	it('leaves parts out by their ids, by kind, and places what is left as an instance', () => {
		const file = gate()
		const [first] = file.contents.objects
		const without = leaveOut(file.contents, { objects: [first.id], doodads: file.contents.doodads.map((d) => d.id) })
		expect(without.objects).toHaveLength(1)
		expect(without.doodads).toHaveLength(0)
		expect(without.camps).toHaveLength(1)
		expect(leaveOut(file.contents, undefined)).toBe(file.contents)
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(file, { x: 30, z: 30 }, { without: { objects: [first.id] } })!
		expect(Object.keys(instance.parts.objects!)).toHaveLength(1)
		// the part left out stays out: an update does not bring it back, a revert neither, and nothing is said to be gone
		map.prefabs.updatePrefab(instance, { ...file, version: 2 })
		expect(map.map.objects).toHaveLength(1)
		map.prefabs.updatePrefab(map.prefabs.prefabInstance(instance.id)!, { ...file, version: 2 }, { overrides: false })
		expect(map.map.objects).toHaveLength(1)
		expect(map.prefabs.prefabProblems(new Map([['gate', { ...file, version: 2 }]]))).toEqual([])
	})
})

describe('a prefab with its ground', () => {
	/** A map with a hill at (20, 20): four cells high at the top, painted sand, with a pond beside it */
	const hilly = () => {
		const map = createMap({ width: 64, depth: 64, tileset: registry.tileIds })
		const vx = map.width + 1
		for (let iz = 14; iz <= 26; iz++)
			for (let ix = 14; ix <= 26; ix++) map.ground[iz * vx + ix] = 4 - Math.max(Math.abs(ix - 20), Math.abs(iz - 20)) * 0.5
		const sand = map.tileset.indexOf('sand') + 1
		for (let cz = 16; cz < 24; cz++) for (let cx = 16; cx < 24; cx++) map.tiles[cz * map.width + cx] = sand
		return map
	}
	const tower = (editor: MapEditor) => editor.objects.place('tower', 1, { x: 20, z: 20 })!

	it('is saved with the heights, paint and water around its parts, against its middle', () => {
		const editor = new MapEditor(hilly(), registry)
		const id = tower(editor).id
		const ground = editor.prefabs.copyGround({ objects: [id] }, 2)!
		// around the tower's footprint at (20, 20), the rectangle 2 cells wider each way: square, around the middle
		expect(ground.width).toBe(ground.depth)
		expect(ground.width).toBeGreaterThanOrEqual(5)
		expect(ground.x).toBe(-ground.width / 2)
		// the heights against the middle's: the top is 0, the rim lower
		const half = ground.width / 2
		expect(ground.heights[half * (ground.width + 1) + half]).toBe(0)
		expect(ground.heights[0]).toBeLessThan(0)
		expect(ground.tiles.filter((tile) => tile === 'sand').length).toBeGreaterThan(0)
		expect(editor.prefabs.copyGround({ objects: [] })).toBeUndefined()
	})

	it('is placed with its ground eased into the map, turned by quarters, kept where a hand changed it since', () => {
		const editor = new MapEditor(hilly(), registry)
		const id = tower(editor).id
		const file: PrefabFile = {
			name: 'fort',
			version: 1,
			contents: editor.batch.copy({ objects: [id] }),
			ground: editor.prefabs.copyGround({ objects: [id] }, 2)
		}
		const flat = new MapEditor(createMap({ width: 64, depth: 64, tileset: registry.tileIds }), registry)
		const vx = flat.map.width + 1
		// a flat map's ground is 1 everywhere: the prefab's middle lands there, the hill falling away from it
		const base = flat.map.ground[40 * vx + 40]
		const instance = flat.prefabs.placePrefab(file, { x: 40, z: 40 })!
		expect(instance.ground).toBeDefined()
		const { width } = file.ground!
		const half = width / 2
		expect(instance.ground!.rect).toEqual({ x: 40 - half, z: 40 - half, width, depth: width })
		// the middle as high as the hill's top against the ground there: the hill falls away from it, eased into the map's
		// own ground at the rim
		expect(flat.map.ground[40 * vx + 40]).toBeCloseTo(base, 1)
		expect(flat.map.ground[(40 - 1) * vx + 40 - 1]).toBeLessThan(base)
		expect(flat.map.ground[(40 - half) * vx + 40 - half]).toBeCloseTo(base, 1)
		const sand = flat.map.tileset.indexOf('sand') + 1
		expect(flat.map.tiles[40 * flat.map.width + 40]).toBe(sand)
		// undone, the ground is flat again
		flat.undo()
		expect(flat.map.tiles[40 * flat.map.width + 40]).toBe(0)
		flat.redo()
		// a hand paints a cell of it: an update keeps that cell, writes the rest anew
		const dirt = flat.map.tileset.indexOf('dirt') + 1
		flat.brushes.beginStroke('paint', { x: 41.5, z: 41.5 }, { radius: 0.5, strength: 1, tile: dirt, scatter: '', looks: [], variance: 0 })
		flat.brushes.endStroke()
		expect(flat.map.tiles[41 * flat.map.width + 41]).toBe(dirt)
		flat.prefabs.updatePrefab(instance, { ...file, version: 2 })
		expect(flat.map.tiles[41 * flat.map.width + 41]).toBe(dirt)
		expect(flat.map.tiles[40 * flat.map.width + 40]).toBe(sand)
		// turned by a quarter: the rectangle turns with it
		const turned = flat.prefabs.placePrefab(file, { x: 20, z: 20 }, { turn: Math.PI / 2 })!
		expect(turned.ground!.quarters).toBe(1)
		expect(turned.ground!.rect.width).toBe(width)
		// sized, the ground is left
		expect(flat.prefabs.placePrefab(file, { x: 50, z: 10 }, { scale: 1.5 })!.ground).toBeUndefined()
	})
})

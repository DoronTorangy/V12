/**
 * One index of every file the editor knows (master plan FB1): the map's files and the dev server's listing as
 * assets with their place, kind, tags and credit; where each is used over the map, the game's looks, its prefabs and
 * its cinematics; which are used by nothing; the tags written
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { AssetIndex, kindOfPath, soundNameOf } from '#editor/editor/assets/index'
import type { CinematicDef } from '@v12-engine/client'
import { MapEditor, type PrefabFile } from '#editor/editor/MapEditor'
import type { ProjectAsset } from '#editor/editor/project'

const game: Rules = {
	id: 'index-test',
	name: 'Index',
	units: [
		{ id: 'knight', name: 'Knight', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 },
		{ id: 'tower', name: 'Tower', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 600 }, sight: 8 }
	],
	victory: null
}
const registry = createRegistry(game)

const own: ProjectAsset[] = [
	{ path: 'models/units/knight.glb', kind: 'model', size: 10, modified: 1, tags: ['hero', 'horse'] },
	{ path: 'models/units/knight.lod1.glb', kind: 'model', size: 5, modified: 1 },
	{ path: 'models/props/barrel.glb', kind: 'model', size: 3, modified: 1 },
	{ path: 'sounds/hit_1.mp3', kind: 'sound', size: 2, modified: 1 },
	{ path: 'sounds/music/dawn.mp3', kind: 'music', size: 20, modified: 1 },
	{ path: 'textures/mud.png', kind: 'texture', size: 4, modified: 1 },
	{ path: 'icons/knight.png', kind: 'icon', size: 1, modified: 1, credit: 'Someone, CC0' }
]
const shared: ProjectAsset[] = [
	{ path: 'models/trees/oak.glb', kind: 'model', size: 30, modified: 1 },
	{ path: 'models/rocks/rock.glb', kind: 'model', size: 9, modified: 1, group: 'nature', groupName: 'Nature', credit: 'Someone else, CC-BY' }
]

/** A map that uses the oak as scenery, the hit as an emitter, dawn as music, mud for a tile, and places a knight */
function mapWith(): MapEditor {
	const editor = new MapEditor(createMap({ width: 32, depth: 32, tileset: [] }), registry)
	editor.markers.addDoodad('trees/oak.glb', { x: 5, z: 5 })
	editor.objects.place('knight', 1, { x: 10, z: 10 })
	editor.look.add('sounds', { sound: 'hit', x: 8, z: 8, reach: 8, volume: 0.8 })
	editor.look.setEnvironment({ music: ['dawn'], tiles: [{ id: 'mud', name: 'Mud', texture: 'mud.png', color: [0.3, 0.2, 0.1] }] })
	return editor
}

function indexOf(editor: MapEditor, more: Partial<ConstructorParameters<typeof AssetIndex>[0]> = {}) {
	const written: Record<string, string[]>[] = []
	const index = new AssetIndex({
		folder: 'games/index-test',
		map: () => editor.map,
		pack: () => ['models/map-only.glb', 'notes.txt'],
		looks: () => ({ knight: { model: { src: 'units/knight.glb', scale: 1 }, death: { sound: 'hit' } as never } }),
		icons: () => ({ units: { knight: 'knight.png' } }),
		registry,
		list: async () => ({ own, shared }),
		writeTags: async (tags) => void written.push(structuredClone(tags)),
		...more
	})
	return { index, written }
}

describe('the asset index', () => {
	it('shows the map’s files and rejects when the project’s could not be listed, rather than showing an empty project', async () => {
		const { index } = indexOf(mapWith(), {
			list: async () => {
				throw new Error('the dev server is not there')
			}
		})
		await expect(index.refresh()).rejects.toThrow('the dev server is not there')
		// what could be read is there meanwhile
		expect(index.all.map((asset) => asset.path)).toEqual(['models/map-only.glb'])
		expect(index.all.every((asset) => asset.place === 'map')).toBe(true)
	})

	it('lists every file with its place, kind, tags and credit, the map’s first', async () => {
		const { index } = indexOf(mapWith())
		await index.refresh()
		expect(index.all.map((asset) => asset.place)).toEqual(['map', ...own.map(() => 'game'), 'project', 'package'])
		expect(index.find('models/map-only.glb')?.place).toBe('map')
		expect(index.find('models/units/knight.glb')?.tags).toEqual(['hero', 'horse'])
		expect(index.find('icons/knight.png')?.credit).toBe('Someone, CC0')
		expect(index.find('models/rocks/rock.glb')).toMatchObject({ place: 'package', group: 'nature', credit: 'Someone else, CC-BY' })
		expect(index.byId('game:sounds/hit_1.mp3')?.kind).toBe('sound')
		expect(kindOfPath('sounds/music/x.mp3')).toBe('music')
		expect(kindOfPath('readme.txt')).toBeUndefined()
		expect(soundNameOf('hit_2.mp3')).toBe('hit')
	})

	it('finds where a file is used: the map, the looks, an icon, a prefab, a cinematic, the game’s own word', async () => {
		const editor = mapWith()
		const prefab: PrefabFile = { name: 'camp', version: 1, contents: editor.batch.copy({ doodads: editor.map.doodads.map((d) => d.id) }) }
		const cinematic = { id: 'intro', lanes: [{ kind: 'audio', items: [{ sound: 'dawn' }] }] } as unknown as CinematicDef
		const { index } = indexOf(editor, {
			prefabs: () => new Map([['camp', prefab]]),
			cinematics: () => new Map([['intro', cinematic]]),
			uses: (asset) => (asset.path === 'textures/mud.png' ? [{ what: 'loading screen', where: 'the game' }] : [])
		})
		await index.refresh()
		const where = (path: string) => index.usesOf(index.find(path)!).map((use) => `${use.what} @ ${use.where}`)
		expect(where('models/trees/oak.glb')).toEqual(['doodad @ New map', 'doodad @ the prefab camp'])
		expect(where('models/units/knight.glb')).toEqual(['unit type @ Knight (looks)', 'Knight @ New map'])
		expect(index.usesOf(index.find('models/units/knight.glb')!)[1].select).toEqual({ object: editor.map.objects[0].id })
		expect(where('sounds/hit_1.mp3')).toEqual(['sound emitter @ New map', 'unit type @ Knight (looks)', 'Knight @ New map'])
		expect(where('sounds/music/dawn.mp3')).toEqual(['music @ New map', 'cinematic @ intro'])
		expect(where('textures/mud.png')).toEqual(['tile Mud @ New map', 'loading screen @ the game'])
		expect(where('icons/knight.png')).toEqual(['icon @ Knight (view)'])
		expect(where('models/props/barrel.glb')).toEqual([])
		// the orphans: the game's own files nothing uses, a model's level never one of them
		expect(index.orphans().map((asset) => asset.path)).toEqual(['models/map-only.glb', 'models/props/barrel.glb'])
	})

	it('writes the tags of the game’s own files, cleaned, and refuses a shared file’s', async () => {
		const { index, written } = indexOf(mapWith())
		await index.refresh()
		const barrel = index.find('models/props/barrel.glb')!
		await index.setTags(barrel, [' Prop ', 'wood', 'prop', ''])
		expect(barrel.tags).toEqual(['prop', 'wood'])
		expect(written.at(-1)).toEqual({ 'models/units/knight.glb': ['hero', 'horse'], 'models/props/barrel.glb': ['prop', 'wood'] })
		await index.setTags(barrel, [])
		expect(written.at(-1)).toEqual({ 'models/units/knight.glb': ['hero', 'horse'] })
		await expect(index.setTags(index.find('models/trees/oak.glb')!, ['tree'])).rejects.toThrow(/shared file/)
	})
})

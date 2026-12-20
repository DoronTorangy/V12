/**
 * Map templates (EQ12): a map kept without what stands or is painted on it (players, look, size, markers and the
 * ground's shape kept), as `templates/<name>.vgmap.json` among the game's files; listed by name; a new map made of one,
 * opened as a map not saved yet once the map open may be let go of
 */
import { createMap, createRegistry, type GameMap, type Rules, mapText, parseMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorTemplates, mapTemplate, templatePath } from '#editor/editor/parts/templates'

const game: Rules = {
	id: 'template-test',
	name: 'Templates',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)

/** A map of four players with a footman, a doodad, paint, a raised corner, a region and a look of its own */
function mapOf(): GameMap {
	const editor = new MapEditor(createMap({ width: 32, depth: 32, tileset: ['grass', 'dirt'], players: 4 }), registry)
	editor.objects.place('footman', 1, { x: 4, z: 4 })
	editor.markers.addDoodad('trees/oak.glb', { x: 28, z: 28 })
	editor.markers.addRegion({ kind: 'circle', x: 16, z: 16, radius: 3 }, 'middle')
	const { map } = editor
	map.tiles[40] = 2
	map.ground[0] = 3
	map.players[0].start = { x: 6, z: 6 }
	map.environment = { fog: { color: [0.5, 0.5, 0.6], start: 20, end: 80 } } as GameMap['environment']
	map.editor = { groups: [{ name: 'gate', ids: [1] }] }
	map.cells = { bushes: new Uint8Array(32 * 32).fill(1) }
	return map
}

/** The game's files in memory, as `editor.files` keeps them */
function filesOf(kept = new Map<string, string>()) {
	return {
		kept,
		read: async (path: string) => kept.get(path),
		write: async (path: string, text: unknown) => void kept.set(path, String(text)),
		remove: async (path: string) => void kept.delete(path),
		list: async (dir = '') => [...kept.keys()].filter((path) => path.startsWith(`${dir}/`))
	}
}

describe('a template of a map', () => {
	it('keeps the size, ground, players, look and markers, without objects, doodads, paint or the editor’s own', () => {
		const map = mapOf()
		const template = mapTemplate(map, 'four')
		expect(template.name).toBe('four')
		expect([template.width, template.depth]).toEqual([32, 32])
		expect(template.ground[0]).toBe(3)
		expect(template.players).toHaveLength(4)
		expect(template.players[0].start).toEqual({ x: 6, z: 6 })
		expect(template.environment).toEqual(map.environment)
		expect(template.regions.map((region) => region.name)).toEqual(['middle'])
		expect(template.objects).toEqual([])
		expect(template.doodads).toEqual([])
		expect(template.camps).toEqual([])
		expect([...template.tiles].every((tile) => tile === 0)).toBe(true)
		expect(template.cells).toBeUndefined()
		expect(template.editor).toBeUndefined()
		// the map itself as it was
		expect(map.objects).toHaveLength(1)
		expect(map.tiles[40]).toBe(2)
		// and it reads back as a map
		expect(parseMap(JSON.parse(mapText(template))).regions).toHaveLength(1)
	})

	it('is kept as a file of the game’s by a name of letters, numbers and dashes', () => {
		expect(templatePath('four-players')).toBe('templates/four-players.vgmap.json')
		expect(() => templatePath('../x')).toThrow()
		expect(() => templatePath('')).toThrow()
	})
})

describe('the templates part', () => {
	function hostOf(discard = true) {
		const files = filesOf()
		const opened: GameMap[] = []
		const said: string[] = []
		const host = {
			map: mapOf(),
			files,
			changes: { mark: () => {} },
			mayDiscard: async () => discard,
			open: (map: GameMap) => (opened.push(map), true),
			say: (words: string) => said.push(words)
		}
		return { part: new EditorTemplates(host as never), files, opened, said }
	}

	it('saves the map as a template, lists it, and makes a new map of it', async () => {
		const { part, files, opened } = hostOf()
		expect(await part.list()).toEqual([])
		expect(await part.save('four')).toBe('templates/four.vgmap.json')
		files.kept.set('templates/old/inner.vgmap.json', '{}')
		files.kept.set('templates/notes.txt', 'x')
		expect(await part.list()).toEqual(['four'])
		expect(part.names()).toEqual(['four'])
		expect(await part.open('four')).toBe(true)
		expect(opened).toHaveLength(1)
		expect(opened[0].name).toBe('four')
		expect(opened[0].objects).toEqual([])
		expect(opened[0].players).toHaveLength(4)
		await part.remove('four')
		expect(await part.list()).toEqual([])
	})

	it('opens nothing for a template that is not there, or a map that is kept', async () => {
		const missing = hostOf()
		expect(await missing.part.open('none')).toBe(false)
		expect(missing.said).toEqual(['There is no template none'])
		const kept = hostOf(false)
		await kept.part.save('four')
		expect(await kept.part.open('four')).toBe(false)
		expect(kept.opened).toEqual([])
	})
})

/**
 * Maps as files of the project: what a map file reads like, the names file next to it, and the dev server's part,
 * which lists, reads and writes them in a game's folder and nowhere else
 */
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createMap, createRegistry, type GameMap, MAP_NEUTRAL, mapFileStem, mapNamesSource, mapText, parseMap, serializeMap } from '@v12-engine/engine'
import { answer, editorFiles, mapVersion } from '../plugin/editorFiles'
import * as engine from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)

/** A map with a bit of everything on it */
function someMap(): MapEditor {
	const editor = new MapEditor(createMap({ name: 'The Pass', width: 32, depth: 32, game: 'fixture' }), registry, undefined, { ids: 'inRow' })
	const mine = editor.objects.place('mine', MAP_NEUTRAL, { x: 16, z: 16 })!
	const tower = editor.objects.place('tower', 1, { x: 8, z: 8 })!
	editor.objects.place('soldier', 1, { x: 10.5, z: 12.25 }, 1.5)
	const camp = editor.objects.addCamp({ x: 24, z: 24 }, ['creep', 'creep'])!
	editor.names.setName({ object: tower.id }, 'gate')
	editor.names.setName({ object: mine.id }, 'rich mine')
	editor.names.setName({ camp: camp.id }, 'ogres')
	editor.objects.setProperties([mine.id], { amount: 300 })
	editor.players.setStart(1, { x: 6, z: 6 })
	editor.info.setData('difficulty', 'hard')
	return editor
}

describe('the text of a map file', () => {
	it('is read back as the same map', () => {
		const { map } = someMap()
		const text = mapText(map)
		expect(text.endsWith('}\n')).toBe(true)
		expect(JSON.parse(JSON.stringify(serializeMap(parseMap(JSON.parse(text)))))).toEqual(JSON.parse(JSON.stringify(serializeMap(map))))
	})

	it('has a part to a line, in a set order, and one object to a line in the order of their ids', () => {
		const editor = someMap()
		const lines = mapText(editor.map).split('\n')
		const keys = lines.flatMap((line) => /^\t"(\w+)":/.exec(line)?.[1] ?? [])
		expect(keys).toEqual([
			'format',
			'name',
			'description',
			'game',
			'width',
			'depth',
			'cliffHeight',
			'data',
			'players',
			'camps',
			'objects',
			'tileset',
			'ground',
			'levels',
			'ramps',
			'water',
			'tiles'
		])
		const objects = lines.filter((line) => line.startsWith('\t\t{ "id"') && line.includes('"type"'))
		expect(objects).toEqual([
			'\t\t{ "id": 1, "name": "rich mine", "type": "mine", "owner": 0, "x": 16, "z": 16, "facing": 0, "scale": 1, "amount": 300 },',
			'\t\t{ "id": 2, "name": "gate", "type": "tower", "owner": 1, "x": 8, "z": 8, "facing": 0, "scale": 1 },',
			'\t\t{ "id": 3, "type": "soldier", "owner": 1, "x": 10.5, "z": 12.25, "facing": 1.5, "scale": 1 }'
		])
		expect(lines).toContain('\t\t{ "id": 1, "name": "ogres", "x": 24, "z": 24, "units": ["creep","creep"] }')
	})

	it('changes by one line when one thing moves, whatever was done to the map before', () => {
		const editor = someMap()
		const before = mapText(editor.map).split('\n')
		// undone and done again, a delete puts the object back at the end of the list: the file does not show it
		editor.objects.removeObjects([2])
		editor.undo()
		expect(mapText(editor.map).split('\n')).toEqual(before)
		editor.objects.moveObjects([{ id: 3, x: 11, z: 13 }])
		const after = mapText(editor.map).split('\n')
		const changed = after.filter((line, i) => line !== before[i])
		expect(changed).toEqual(['\t\t{ "id": 3, "type": "soldier", "owner": 1, "x": 11, "z": 13, "facing": 1.5, "scale": 1 }'])
	})

	it('keeps what this version does not know, between what it does and the layers', () => {
		const { map } = someMap()
		const text = mapText({ ...map, extra: { weather: { rain: 0.4 }, ambience: 'wind' } })
		const keys = text.split('\n').flatMap((line) => /^\t"(\w+)":/.exec(line)?.[1] ?? [])
		expect(keys.slice(10, 15)).toEqual(['objects', 'tileset', 'ambience', 'weather', 'ground'])
		expect(parseMap(JSON.parse(text)).extra).toEqual({ weather: { rain: 0.4 }, ambience: 'wind' })
	})

	it('is called by the name of the map', () => {
		expect(mapFileStem('The Pass!')).toBe('the-pass')
		expect(mapFileStem('  Río  Grande 2 ')).toBe('r-o-grande-2')
		expect(mapFileStem('???')).toBe('map')
	})
})

describe('the names of a map, for the compiler', () => {
	it('are a type of what is named on it, and one of its camps', () => {
		const source = mapNamesSource('the-pass', someMap().map)
		expect(source).toContain("export type ThePassNames =\n\t| 'gate'\n\t| 'rich mine'\n")
		expect(source).toContain("export type ThePassCamps =\n\t| 'ogres'\n")
		expect(source).toContain('the-pass.vgmap.json')
	})

	it('are nothing for a map that names nothing, and cannot break out of the text', () => {
		const empty = mapNamesSource('2-rivers', createMap({ width: 16, depth: 16 }))
		expect(empty).toContain('export type Map2RiversNames = never')
		expect(empty).toContain('export type Map2RiversCamps = never')
		const map: GameMap = createMap({ width: 16, depth: 16 })
		const name = String.raw`'; process.exit() // "\ and more`
		map.objects.push({ id: 1, type: 'tower', owner: 1, x: 8, z: 8, facing: 0, scale: 1, name })
		const source = mapNamesSource('x', map)
		// read as code, what is between the quotes is that name again, all of it
		const literal = /\| ('.*')\n/.exec(source)![1]
		expect(new Function(`return ${literal}`)()).toBe(name)
	})
})

describe('the files of the project, for the editor', () => {
	const roots: string[] = []
	/** A project with one game in it, and nothing else */
	async function project(): Promise<string> {
		const root = await mkdtemp(join(tmpdir(), 'v12-'))
		roots.push(root)
		await mkdir(join(root, 'src/games/fixture'), { recursive: true })
		await writeFile(join(root, 'src/secret.ts'), 'export const secret = 1\n')
		return root
	}
	afterEach(async () => {
		for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
	})
	const fileOf = (map: GameMap) => JSON.stringify(serializeMap(map))

	it('are listed, written and read, in the folder of the game', async () => {
		const root = await project()
		const { map } = someMap()
		expect(await answer(engine, root, 'GET', 'maps?game=fixture')).toEqual({ status: 200, body: { maps: [] } })
		const written = await answer(engine, root, 'PUT', 'map?game=fixture&name=the-pass', fileOf(map))
		expect(written).toEqual({
			status: 200,
			body: {
				file: 'src/games/fixture/maps/the-pass.vgmap.json',
				names: 'src/games/fixture/maps/the-pass.names.ts',
				version: mapVersion(mapText(map))
			}
		})
		expect(await readdir(join(root, 'src/games/fixture/maps'))).toEqual(['the-pass.names.ts', 'the-pass.vgmap.json'])
		// as the reader here writes it, and the names next to it
		expect(await readFile(join(root, 'src/games/fixture/maps/the-pass.vgmap.json'), 'utf8')).toBe(mapText(map))
		expect(await readFile(join(root, 'src/games/fixture/maps/the-pass.names.ts'), 'utf8')).toBe(mapNamesSource('the-pass', map))
		const listed = (await answer(engine, root, 'GET', 'maps?game=fixture')).body as { maps: { name: string; size: number }[] }
		expect(listed.maps).toEqual([expect.objectContaining({ name: 'the-pass', size: mapText(map).length })])
		const read = await answer(engine, root, 'GET', 'map?game=fixture&name=the-pass')
		expect(read.status).toBe(200)
		expect(parseMap(read.body).objects.map((object) => object.name)).toEqual(['rich mine', 'gate', undefined])
	})

	it('keep the files a map brings beside it, as they were sent, and nothing that is not a file a game reads', async () => {
		const root = await project()
		const call = (method: string, body?: unknown) =>
			answer(engine, root, method, 'map-files?game=fixture&name=the-pass', body === undefined ? undefined : JSON.stringify(body))
		expect(await call('GET')).toEqual({ status: 200, body: { files: {} } })
		const grass = Buffer.from([1, 2, 3, 250]).toString('base64')
		const written = await call('PUT', { files: { 'textures/grass.png': grass, 'sounds/wind.mp3': grass } })
		expect(written).toEqual({
			status: 200,
			body: { folder: 'src/games/fixture/maps/the-pass.files', files: ['textures/grass.png', 'sounds/wind.mp3'] }
		})
		expect(await readFile(join(root, 'src/games/fixture/maps/the-pass.files/textures/grass.png'))).toEqual(Buffer.from([1, 2, 3, 250]))
		expect(await call('GET')).toEqual({ status: 200, body: { files: { 'sounds/wind.mp3': grass, 'textures/grass.png': grass } } })
		// sent again without one: it goes
		await call('PUT', { files: { 'textures/grass.png': grass } })
		expect((await call('GET')).body).toEqual({ files: { 'textures/grass.png': grass } })
		// nothing out of the folder, nothing a game does not read
		expect((await call('PUT', { files: { '../../secret.ts': grass } })).status).toBe(400)
		expect((await call('PUT', { files: { 'textures/notes.txt': grass } })).status).toBe(400)
		expect((await call('GET')).body).toEqual({ files: { 'textures/grass.png': grass } })
		// a test point saved from Play here (EQ2), in tests/, and only there and as a save
		const save = Buffer.from('{"format":5}').toString('base64')
		expect((await call('PUT', { files: { 'textures/grass.png': grass, 'tests/2m05s.save.json': save } })).status).toBe(200)
		expect(await readFile(join(root, 'src/games/fixture/maps/the-pass.files/tests/2m05s.save.json'), 'utf8')).toBe('{"format":5}')
		expect((await call('PUT', { files: { 'tests/deep/2m05s.save.json': save } })).status).toBe(400)
		expect((await call('PUT', { files: { 'tests/notes.json': save } })).status).toBe(400)
		// a replay of Play here (EQ11), in replays/
		expect((await call('PUT', { files: { 'replays/2026-10-29-0715.json': save } })).status).toBe(200)
		expect(await readFile(join(root, 'src/games/fixture/maps/the-pass.files/replays/2026-10-29-0715.json'), 'utf8')).toBe('{"format":5}')
		// a save that cannot be written whole leaves what was there: a file stands where a folder is asked for
		const kept = join(root, 'src/games/fixture/maps/the-pass.files')
		await call('PUT', { files: { 'textures/grass.png': grass } })
		// (the folders emptied are gone with what was in them)
		expect(await readdir(kept)).toEqual(['textures'])
		await writeFile(join(kept, 'sounds'), 'in the way')
		await call('PUT', { files: { 'sounds/wind.mp3': grass } }).catch(() => undefined)
		expect(await readFile(join(kept, 'textures/grass.png'))).toEqual(Buffer.from([1, 2, 3, 250]))
		await rm(join(kept, 'sounds'))
		expect((await call('PUT', { files: { 'replays/deep/a.json': save } })).status).toBe(400)
	})

	it('are not written over when they changed on disk since they were read (S25), unless the editor says so', async () => {
		const root = await project()
		const { map } = someMap()
		const first = await answer(engine, root, 'PUT', 'map?game=fixture&name=the-pass&version=', fileOf(map))
		const version = (first.body as { version: string }).version
		// read: the file and its version
		const read = await answer(engine, root, 'GET', 'map?game=fixture&name=the-pass')
		expect(read.headers).toEqual({ 'x-map-version': version })
		expect(await answer(engine, root, 'GET', 'map-version?game=fixture&name=the-pass')).toEqual({ status: 200, body: { version } })
		expect(await answer(engine, root, 'GET', 'map-version?game=fixture&name=nothing')).toEqual({ status: 200, body: { version: null } })

		// a teammate's change on disk: a save from the version read before is turned away, with the version now
		const theirs = { ...map, name: 'Their pass' }
		await writeFile(join(root, 'src/games/fixture/maps/the-pass.vgmap.json'), mapText(theirs))
		const refused = await answer(engine, root, 'PUT', `map?game=fixture&name=the-pass&version=${version}`, fileOf(map))
		expect(refused.status).toBe(409)
		expect(refused.body).toEqual({ error: expect.stringMatching(/changed on disk/), version: mapVersion(mapText(theirs)) })
		expect(parseMap(JSON.parse(await readFile(join(root, 'src/games/fixture/maps/the-pass.vgmap.json'), 'utf8'))).name).toBe('Their pass')
		// from the version as it is now, or told to, it is written
		const forced = await answer(engine, root, 'PUT', `map?game=fixture&name=the-pass&version=${version}&force=1`, fileOf(map))
		expect(forced.status).toBe(200)
		const again = await answer(
			engine,
			root,
			'PUT',
			`map?game=fixture&name=the-pass&version=${(forced.body as { version: string }).version}`,
			fileOf(map)
		)
		expect(again.status).toBe(200)
		// a file the editor never had: made, where there is none, and not written over where there is one
		expect((await answer(engine, root, 'PUT', 'map?game=fixture&name=the-pass&version=', fileOf(map))).status).toBe(409)
	})

	it('are maps, in a maps folder of a game that is there, and nothing else anywhere', async () => {
		const root = await project()
		const good = fileOf(someMap().map)
		const refused = async (method: string, request: string, body?: string) => {
			const { status, body: said } = await answer(engine, root, method, request, body)
			return [status, (said as { error: string }).error]
		}
		expect(await refused('PUT', 'map?game=fixture&name=../../secret', good)).toEqual([400, expect.stringMatching(/Which map/)])
		expect(await refused('PUT', 'map?game=fixture&name=a/b', good)).toEqual([400, expect.stringMatching(/Which map/)])
		expect(await refused('PUT', 'map?game=../..&name=x', good)).toEqual([400, expect.stringMatching(/Which game/)])
		expect(await refused('PUT', 'map?game=nosuch&name=x', good)).toEqual([404, expect.stringMatching(/no game "nosuch"/)])
		expect(await refused('GET', 'map?game=fixture&name=nosuch')).toEqual([404, expect.stringMatching(/no map "nosuch"/)])
		expect(await refused('PUT', 'map?game=fixture&name=x', 'export const hello = 1')).toEqual([400, expect.any(String)])
		expect(await refused('PUT', 'map?game=fixture&name=x', '{"format":1}')).toEqual([400, expect.stringMatching(/size/)])
		expect(await refused('PUT', 'map?game=fixture&name=x', fileOf(createMap({ width: 16, depth: 16, game: 'td' })))).toEqual([
			400,
			expect.stringMatching(/a map for the game "td"/)
		])
		expect(await refused('DELETE', 'map?game=fixture&name=x')).toEqual([405, expect.any(String)])
		expect(await refused('GET', 'secrets?game=fixture')).toEqual([404, expect.any(String)])
		// nothing was written by any of that
		expect(await readdir(join(root, 'src/games/fixture'))).toEqual([])
		expect(await readFile(join(root, 'src/secret.ts'), 'utf8')).toBe('export const secret = 1\n')
	})

	it('hold what was sent as a map, not as it was sent', async () => {
		const root = await project()
		const file = JSON.parse(fileOf(someMap().map))
		// more than a map: it is carried along as data of the map, never as text of its own
		file.script = '</script><script>alert(1)</script>'
		// what is not JSON at all is refused whole
		expect((await answer(engine, root, 'PUT', 'map?game=fixture&name=x', JSON.stringify(file) + '\n// and something after')).status).toBe(400)
		expect((await answer(engine, root, 'PUT', 'map?game=fixture&name=x', JSON.stringify(file))).status).toBe(200)
		const text = await readFile(join(root, 'src/games/fixture/maps/x.vgmap.json'), 'utf8')
		expect(text).toBe(mapText(parseMap(file)))
		expect(JSON.parse(text).script).toBe('</script><script>alert(1)</script>')
	})

	it('load a page again where a teammate wrote them, not where the editor did', async () => {
		const root = await project()
		const { map } = someMap()
		const dev = editorFiles()
		const file = join(root, 'src/games/fixture/maps/the-pass.vgmap.json')
		const names = join(root, 'src/games/fixture/maps/the-pass.names.ts')
		const update = (path: string) =>
			(dev.hotUpdate as (this: unknown, ctx: { file: string; modules: unknown[] }) => unknown).call({}, { file: path, modules: [] })
		await answer(engine, root, 'PUT', 'map?game=fixture&name=the-pass', fileOf(map))
		// the editor's own save: the page has it, nothing loads (the map and its names, once each)
		expect(update(file)).toEqual([])
		expect(update(names)).toEqual([])
		// the same file written by git pull: the page loads again
		expect(update(file)).toBeUndefined()
		expect(update(names)).toBeUndefined()
		// a save that changes nothing leaves nothing to hear of, so a later pull is not taken for it
		await answer(engine, root, 'PUT', 'map?game=fixture&name=the-pass', fileOf(map))
		expect(update(file)).toBeUndefined()
		// and a prefab
		const prefab = join(root, 'src/games/fixture/prefabs/camp.prefab.json')
		await mkdir(join(prefab, '..'), { recursive: true })
		expect(update(prefab)).toBeUndefined()
	})
})

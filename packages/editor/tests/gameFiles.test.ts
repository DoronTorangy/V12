/**
 * A game's own files, for its editor panels (editor-panels E2): read and written in the game's folder through the dev
 * server, never out of it, not written over when they changed on disk; or kept in this browser without a project;
 * and what a panel writes is a change until the map is saved
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { answer, type MapFiles } from '../plugin/editorFiles'
import { type EditorFiles, EditorGameFiles, gameFilePath } from '#editor/editor/gameFiles'

let root = ''
beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'vg-game-files-'))
	await mkdir(join(root, 'src/games/td'), { recursive: true })
})
afterEach(() => rm(root, { recursive: true, force: true }))

const ask = (method: string, request: string, body?: string) => answer({} as MapFiles, root, method, request, body)

describe('the dev server’s game files', () => {
	it('writes, reads and lists files in the game’s folder, with a version a write is checked against', async () => {
		expect(await ask('GET', 'game-files?game=td&path=waves.json')).toMatchObject({ status: 404, body: { version: null } })
		const put = await ask('PUT', 'game-files?game=td&path=waves/one.json&version=', '{"units":3}')
		expect(put).toMatchObject({ status: 200, body: { file: 'src/games/td/waves/one.json' } })
		expect(await readFile(join(root, 'src/games/td/waves/one.json'), 'utf8')).toBe('{"units":3}')
		const read = await ask('GET', 'game-files?game=td&path=waves/one.json')
		expect(read).toMatchObject({ status: 200, body: { text: '{"units":3}' } })
		const version = (read.body as { version: string }).version
		expect(await ask('GET', 'game-files?game=td&path=waves/one.json&version=1')).toEqual({ status: 200, body: { version } })
		expect(await ask('GET', 'game-files?game=td&dir=waves')).toEqual({ status: 200, body: { files: ['waves/one.json'] } })
		expect(await ask('GET', 'game-files?game=td&dir=')).toEqual({ status: 200, body: { files: ['waves/one.json'] } })

		// changed on disk since: not written over, unless forced
		await writeFile(join(root, 'src/games/td/waves/one.json'), '{"units":9}')
		const late = await ask('PUT', `game-files?game=td&path=waves/one.json&version=${version}`, '{"units":4}')
		expect(late.status).toBe(409)
		expect(await readFile(join(root, 'src/games/td/waves/one.json'), 'utf8')).toBe('{"units":9}')
		expect((await ask('PUT', `game-files?game=td&path=waves/one.json&version=${version}&force=1`, '{"units":4}')).status).toBe(200)
	})

	it('takes a file away, not one changed on disk since it was read, unless forced', async () => {
		await ask('PUT', 'game-files?game=td&path=cinematics/a.json&version=', 'a')
		const version = ((await ask('GET', 'game-files?game=td&path=cinematics/a.json')).body as { version: string }).version
		await writeFile(join(root, 'src/games/td/cinematics/a.json'), 'b')
		expect((await ask('DELETE', `game-files?game=td&path=cinematics/a.json&version=${version}`)).status).toBe(409)
		expect((await ask('DELETE', `game-files?game=td&path=cinematics/a.json&version=${version}&force=1`)).status).toBe(200)
		expect(await ask('GET', 'game-files?game=td&dir=cinematics')).toEqual({ status: 200, body: { files: [] } })
		expect((await ask('DELETE', 'game-files?game=td&path=../x.json')).status).toBe(400)
	})

	it('refuses a path out of the game’s folder, or a hidden one', async () => {
		for (const path of ['../rules.ts', 'waves/../../x.json', '/etc/passwd', '.env', 'a\\b.json', '%2e%2e/x.json'])
			expect((await ask('PUT', `game-files?game=td&path=${encodeURIComponent(path)}`, 'x')).status, path).toBe(400)
		expect((await ask('GET', 'game-files?game=td&dir=..')).status).toBe(400)
		expect(() => gameFilePath('../x.json')).toThrow()
		expect(gameFilePath('./waves.json')).toBe('waves.json')
	})

	it('writes and takes away data only, never the game’s code (RV39)', async () => {
		await writeFile(join(root, 'src/games/td/rules.ts'), 'export const rules = 1\n')
		for (const path of ['rules.ts', 'index.js', 'ui/panel.tsx', 'lib.mjs', 'index.html', 'waves/one.json.ts'])
			expect((await ask('PUT', `game-files?game=td&path=${encodeURIComponent(path)}`, 'x')).status, path).toBe(403)
		expect((await ask('DELETE', 'game-files?game=td&path=rules.ts&force=1')).status).toBe(403)
		expect(await readFile(join(root, 'src/games/td/rules.ts'), 'utf8')).toBe('export const rules = 1\n')
		// read, as before
		expect((await ask('GET', 'game-files?game=td&path=rules.ts')).status).toBe(200)
		for (const path of ['waves.json', 'notes.md', 'table.csv', 'spawns.yaml', 'lines.txt'])
			expect((await ask('PUT', `game-files?game=td&path=${path}`, 'x')).status, path).toBe(200)
	})

	it('keeps how the computers play a race in data.json’s ai.races, whole, beside the definitions (campaign plan AR4)', async () => {
		const files = { DATA_KINDS: ['units'] } as unknown as MapFiles
		const folder = join(root, 'src/games/td')
		await answer(files, root, 'PUT', 'data?game=td&kind=units&id=footman', JSON.stringify({ health: 5 }))
		const orc = { personality: 'rusher', plans: { order: [{ type: 'grunt', count: 2 }, 'barracks'], build: { placement: { tower: 'atEdge' } } } }
		expect(await answer(files, root, 'PUT', 'data?game=td&section=ai&race=orc', JSON.stringify(orc))).toMatchObject({
			status: 200,
			body: { file: 'src/games/td/data.json' }
		})
		await answer(files, root, 'PUT', 'data?game=td&section=ai&race=elf', JSON.stringify({ every: 2 }))
		// set again: in the place of the one before, not merged with it
		await answer(files, root, 'PUT', 'data?game=td&section=ai&race=elf', JSON.stringify({ difficulty: 'hard' }))
		const read = () => readFile(join(folder, 'data.json'), 'utf8').then((text) => JSON.parse(text) as Record<string, unknown>)
		expect(await read()).toEqual({ ai: { races: { elf: { difficulty: 'hard' }, orc } }, units: { footman: { health: 5 } } })
		// an empty one takes it out, and the section with the last
		await answer(files, root, 'PUT', 'data?game=td&section=ai&race=orc', '{}')
		await answer(files, root, 'PUT', 'data?game=td&section=ai&race=elf', '{}')
		expect(await read()).toEqual({ units: { footman: { health: 5 } } })
		expect((await answer(files, root, 'PUT', 'data?game=td&section=ai&race=../x', '{}')).status).toBe(400)
		expect((await answer(files, root, 'PUT', 'data?game=td&section=ai&race=orc', '[1]')).status).toBe(400)
	})

	it('keeps the rules as data in data.json’s rules, a part whole, and takes one out (campaign plan RC7)', async () => {
		const files = { DATA_KINDS: ['units'] } as unknown as MapFiles
		const folder = join(root, 'src/games/td')
		const heroes = { maxHeroes: 2 }
		await answer(files, root, 'PUT', 'data?game=td&kind=units&id=footman', JSON.stringify({ health: 5 }))
		expect((await answer(files, root, 'PUT', 'data?game=td&section=rules&path=heroes', JSON.stringify(heroes))).status).toBe(200)
		await answer(files, root, 'PUT', 'data?game=td&section=rules&path=supply', JSON.stringify({ max: 150 }))
		const read = async () => JSON.parse(await readFile(join(folder, 'data.json'), 'utf8')) as Record<string, unknown>
		expect(await read()).toEqual({ rules: { heroes, supply: { max: 150 } }, units: { footman: { health: 5 } } })
		await answer(files, root, 'PUT', 'data?game=td&section=rules&path=heroes', 'null')
		await answer(files, root, 'PUT', 'data?game=td&section=rules&path=supply', 'null')
		expect(await read()).toEqual({ units: { footman: { health: 5 } } })
		expect((await answer(files, root, 'PUT', 'data?game=td&section=rules&path=movement', '{}')).status).toBe(400)
	})

	it('keeps tags, callings and the default sets taken by id in data.json, and takes one out (items-and-spells plan, phase 9)', async () => {
		const files = { DATA_KINDS: ['units'] } as unknown as MapFiles
		const folder = join(root, 'src/games/td')
		const read = async () => JSON.parse(await readFile(join(folder, 'data.json'), 'utf8')) as Record<string, unknown>
		expect((await answer(files, root, 'PUT', 'data?game=td&section=tags&id=burn', JSON.stringify({ name: 'Burn', filter: true }))).status).toBe(200)
		await answer(files, root, 'PUT', 'data?game=td&section=callings&id=vanguard', JSON.stringify({ name: 'Bulwark' }))
		await answer(files, root, 'PUT', 'data?game=td&section=defaults&id=items', JSON.stringify({ except: ['sightWard'] }))
		await answer(files, root, 'PUT', 'data?game=td&section=defaults&id=heroSpells', JSON.stringify('none'))
		expect(await read()).toEqual({
			callings: { vanguard: { name: 'Bulwark' } },
			defaults: { heroSpells: 'none', items: { except: ['sightWard'] } },
			tags: { burn: { name: 'Burn', filter: true } }
		})
		await answer(files, root, 'PUT', 'data?game=td&section=tags&id=burn', 'null')
		await answer(files, root, 'PUT', 'data?game=td&section=callings&id=vanguard', 'null')
		expect(await read()).toEqual({ defaults: { heroSpells: 'none', items: { except: ['sightWard'] } } })
		expect((await answer(files, root, 'PUT', 'data?game=td&section=tags&id=../x', '{}')).status).toBe(400)
		expect((await answer(files, root, 'PUT', 'data?game=td&section=tags&id=x', '[1]')).status).toBe(400)
	})

	it('keeps the Data panel’s changes in a pack of content the project names, in place of data.json (campaign plan RC6)', async () => {
		const files = { DATA_KINDS: ['units', 'races'] } as unknown as MapFiles
		const folder = join(root, 'src/games/td')
		const read = async () => JSON.parse(await readFile(join(folder, 'packs/gnomes/pack.json'), 'utf8')) as Record<string, unknown>
		// none yet: made, with its id and a version
		await answer(files, root, 'PUT', 'data?game=td&kind=units&id=footman&pack=gnomes', JSON.stringify({ health: 5 }))
		expect(await read()).toEqual({ id: 'gnomes', version: '1.0.0', data: { units: { footman: { health: 5 } } } })
		// one made of nothing lands in it too, and what the pack has besides its data is left as it is
		await writeFile(join(folder, 'packs/gnomes/pack.json'), JSON.stringify({ ...(await read()), name: 'Gnomes', units: [{ id: 'tinker' }] }))
		await answer(files, root, 'PUT', 'data?game=td&kind=units&id=sapper&pack=gnomes', JSON.stringify({ new: true, kind: 'unit', name: 'Sapper' }))
		await answer(files, root, 'PUT', 'data?game=td&kind=units&id=grunt&removed=1&pack=gnomes')
		await answer(files, root, 'PUT', 'data?game=td&section=ai&race=gnome&pack=gnomes', JSON.stringify({ personality: 'turtle' }))
		expect(await read()).toEqual({
			id: 'gnomes',
			version: '1.0.0',
			name: 'Gnomes',
			units: [{ id: 'tinker' }],
			data: {
				ai: { races: { gnome: { personality: 'turtle' } } },
				removed: { units: ['grunt'] },
				units: { footman: { health: 5 }, sapper: { new: true, kind: 'unit', name: 'Sapper' } }
			}
		})
		// the game's data.json not written at all
		await expect(readFile(join(folder, 'data.json'), 'utf8')).rejects.toThrow()
		expect((await answer(files, root, 'PUT', 'data?game=td&kind=units&id=a&pack=../up', '{}')).status).toBe(400)
	})

	it('writes each file whole, and two saves of one file at once one after the other (RV39)', async () => {
		const files = { DATA_KINDS: ['units'] } as unknown as MapFiles
		const folder = join(root, 'src/games/td')
		// twenty definitions and twenty tunables saved at once: none lost to another's read of the file before it
		await Promise.all([
			...Array.from({ length: 20 }, (_, i) => answer(files, root, 'PUT', `data?game=td&kind=units&id=u${i}`, JSON.stringify({ health: i }))),
			...Array.from({ length: 20 }, (_, i) => answer(files, root, 'PUT', 'tuning?game=td', JSON.stringify({ [`t${i}`]: i })))
		])
		const data = JSON.parse(await readFile(join(folder, 'data.json'), 'utf8')) as { units: Record<string, unknown> }
		expect(Object.keys(data.units)).toHaveLength(20)
		expect(Object.keys(JSON.parse(await readFile(join(folder, 'tuning.json'), 'utf8')) as object)).toHaveLength(20)
		// a reader never sees half a file, however often it is written
		const big = (n: number) => JSON.stringify({ n, rows: Array.from({ length: 20_000 }, (_, i) => ({ i, name: `row ${i}` })) })
		await ask('PUT', 'game-files?game=td&path=big.json', big(0))
		let writing = true
		const reads: unknown[] = []
		const reader = (async () => {
			while (writing) reads.push(JSON.parse(await readFile(join(folder, 'big.json'), 'utf8')))
		})()
		for (let n = 1; n <= 10; n++) await ask('PUT', 'game-files?game=td&path=big.json&force=1', big(n))
		writing = false
		await reader
		expect(reads.length).toBeGreaterThan(0)
		// and nothing written on the way is left
		expect((await readdir(folder)).filter((file) => file.startsWith('.'))).toEqual([])
	})
})

/** A store in memory, that says what it was asked */
function memory(): EditorFiles & { files: Map<string, string> } {
	const files = new Map<string, string>()
	return {
		files,
		read: async (path) => files.get(path),
		write: async (path, text) => void files.set(path, text),
		list: async (dir = '') => [...files.keys()].filter((path) => path.startsWith(dir ? `${dir}/` : '')),
		remove: async (path) => void files.delete(path)
	}
}

describe('editor.files', () => {
	it('keeps what is written as a change until it is saved; read and list see it first', async () => {
		const store = memory()
		let changes = 0
		const files = new EditorGameFiles(store, () => changes++)
		const heard: (string | undefined)[] = []
		files.watch('waves.json', (text) => heard.push(text))
		await files.write('waves.json', { waves: [1, 2] })
		expect(store.files.size).toBe(0)
		expect(files.unsaved()).toEqual(['waves.json'])
		expect(await files.readJson('waves.json')).toEqual({ waves: [1, 2] })
		expect(await files.list()).toEqual(['waves.json'])

		expect(await files.save()).toEqual({ saved: ['waves.json'], failed: [] })
		expect(store.files.get('waves.json')).toBe('{\n\t"waves": [\n\t\t1,\n\t\t2\n\t]\n}\n')
		expect(files.unsaved()).toEqual([])

		// at once
		await files.write('notes.txt', 'words', { now: true })
		expect(store.files.get('notes.txt')).toBe('words')
		expect(heard).toHaveLength(1)
		expect(changes).toBe(3)
	})

	it('keeps what could not be saved as a change; forgets one on asking', async () => {
		const store = memory()
		store.write = async () => {
			throw new Error('changed on disk')
		}
		const files = new EditorGameFiles(store, () => {})
		await files.write('waves.json', 'x')
		const { failed } = await files.save()
		expect(failed.map((each) => each.path)).toEqual(['waves.json'])
		expect(files.unsaved()).toEqual(['waves.json'])
		files.discard('waves.json')
		expect(files.unsaved()).toEqual([])
		await expect(files.write('../out.json', 'x')).rejects.toThrow()
	})

	it('takes a file away as a change until it is saved; a store that cannot is said', async () => {
		const store = memory()
		store.files.set('cinematics/a.json', 'a')
		const files = new EditorGameFiles(store, () => {})
		await files.remove('cinematics/a.json')
		expect(await files.read('cinematics/a.json')).toBeUndefined()
		expect(await files.list('cinematics')).toEqual([])
		expect(files.unsaved()).toEqual(['cinematics/a.json'])
		expect(store.files.has('cinematics/a.json')).toBe(true)
		await files.save()
		expect(store.files.has('cinematics/a.json')).toBe(false)
		// written again after: there again
		await files.write('cinematics/a.json', 'c')
		expect(await files.list('cinematics')).toEqual(['cinematics/a.json'])
		const { remove: _, ...plain } = memory()
		await expect(new EditorGameFiles(plain, () => {}).remove('x.json')).rejects.toThrow(/cannot delete/)
	})
})

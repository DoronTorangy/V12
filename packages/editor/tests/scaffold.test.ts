/**
 * New code from the editor (CG2): `POST scaffold` writes a stub from a template into a folder the project lists and
 * nowhere else, never over a file, and takes no text; every template, filled, is code that compiles
 */
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRegistry, definitionIn, layData } from '@v12-engine/engine'
import { answer, type MapFiles } from '../plugin/editorFiles'
import { layoutOf } from '../plugin/projectLayout'
import { SCAFFOLD_KINDS, stubText } from '../plugin/scaffoldFiles'

let root = ''
let outside = ''
beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'vg-scaffold-'))
	outside = await mkdtemp(join(tmpdir(), 'vg-scaffold-out-'))
	await mkdir(join(root, 'src/games/td'), { recursive: true })
})
afterEach(async () => {
	await rm(root, { recursive: true, force: true })
	await rm(outside, { recursive: true, force: true })
})

const project = (scaffold: readonly string[] | ((game: string) => readonly string[]) = ['src/game']) => layoutOf(root, { scaffold })
const post = (stub: unknown, layout = project()) =>
	answer({} as MapFiles, layout, 'POST', 'scaffold?game=td', typeof stub === 'string' ? stub : JSON.stringify(stub))
const errorOf = (body: unknown) => (body as { error: string }).error

describe('POST scaffold', () => {
	it('writes each kind from its template into the folder on the list, and says where and at what line', async () => {
		for (const kind of SCAFFOLD_KINDS) {
			const { status, body } = await post({ kind, id: `my-${kind}`, name: 'My thing' })
			expect(status).toBe(200)
			const { file, line } = body as { file: string; line: number }
			expect(file).toBe(`src/game/my-${kind}.${kind === 'panel' ? 'tsx' : 'ts'}`)
			const text = await readFile(join(root, file), 'utf8')
			expect(text).toContain(`my-${kind}`)
			expect(text).not.toContain('{{')
			expect(text.split('\n')[line - 1]).toMatch(/^export /)
		}
	})

	it('never writes over a file, of either extension', async () => {
		await mkdir(join(root, 'src/game'))
		await writeFile(join(root, 'src/game/archer.ts'), 'mine')
		await writeFile(join(root, 'src/game/waves.tsx'), 'mine too')
		const over = await post({ kind: 'unit', id: 'archer' })
		expect(over.status).toBe(409)
		expect(errorOf(over.body)).toContain('src/game/archer.ts is there already')
		expect((await post({ kind: 'panel', id: 'archer' })).status).toBe(409)
		expect((await post({ kind: 'system', id: 'waves' })).status).toBe(409)
		expect(await readFile(join(root, 'src/game/archer.ts'), 'utf8')).toBe('mine')
		expect(await readFile(join(root, 'src/game/waves.tsx'), 'utf8')).toBe('mine too')
		expect((await post({ kind: 'unit', id: 'fresh' })).status).toBe(200)
		expect((await post({ kind: 'unit', id: 'fresh' })).status).toBe(409)
	})

	it('writes nothing where the project lists no folder, or one out of its code', async () => {
		const none = await answer({} as MapFiles, root, 'POST', 'scaffold?game=td', JSON.stringify({ kind: 'unit', id: 'archer' }))
		expect(none.status).toBe(403)
		expect(errorOf(none.body)).toContain('scaffold')
		expect((await post({ kind: 'unit', id: 'archer' }, layoutOf(root))).status).toBe(403)
		for (const folder of ['.', '..', 'public', 'src/../..']) expect((await post({ kind: 'unit', id: 'archer' }, project([folder]))).status).toBe(403)
		expect(await readdir(root)).toEqual(['src'])
		expect(await readdir(join(root, 'src'))).toEqual(['games'])
	})

	it('takes a folder only as the list has it', async () => {
		const layout = project(['src/game', 'src/more'])
		for (const folder of ['src/other', 'src/game/../..', '../outside', '/etc', 3]) {
			const { status } = await post({ kind: 'unit', id: 'archer', folder }, layout)
			expect(status).toBe(403)
		}
		expect((await post({ kind: 'unit', id: 'archer', folder: 'src/more' }, layout)).body).toMatchObject({ file: 'src/more/archer.ts' })
	})

	it('lists by game where the project says by game', async () => {
		const layout = project((game) => [`src/games/${game}/code`])
		const { body } = await answer({} as MapFiles, layout, 'GET', 'scaffold?game=td')
		expect(body).toEqual({ kinds: SCAFFOLD_KINDS, folders: ['src/games/td/code'] })
		expect((await post({ kind: 'order', id: 'escort' }, layout)).body).toMatchObject({ file: 'src/games/td/code/escort.ts' })
	})

	it('refuses an id that is not a word, a kind there is not, what is not JSON, and text', async () => {
		for (const id of ['../evil', 'a/b', 'a\\b', '', '.hidden', 'a..b', 'x.', "a'b", 'con', 7])
			expect((await post({ kind: 'unit', id })).status).toBe(400)
		for (const kind of ['constructor', 'text', '../unit', undefined]) expect((await post({ kind, id: 'archer' })).status).toBe(400)
		expect((await post('not json')).status).toBe(400)
		expect((await post('null')).status).toBe(400)
		expect((await post({ kind: 'unit', id: 'archer', name: 3 })).status).toBe(400)
		await post({ kind: 'unit', id: 'archer', text: 'process.exit(1)', template: 'process.exit(1)' })
		expect(await readFile(join(root, 'src/game/archer.ts'), 'utf8')).not.toContain('process.exit')
	})

	it('writes no file through a link out of the code', async () => {
		await symlink(outside, join(root, 'src/game'))
		expect((await post({ kind: 'unit', id: 'archer' })).status).toBe(403)
		expect(await readdir(outside)).toEqual([])
		await rm(join(root, 'src/game'))
		await mkdir(join(root, 'src/game'))
		await symlink(join(outside, 'gone.ts'), join(root, 'src/game/archer.ts'))
		expect((await post({ kind: 'unit', id: 'archer' })).status).toBe(409)
		expect(await readdir(outside)).toEqual([])
	})

	it('has no way to read or to write by another method', async () => {
		expect((await answer({} as MapFiles, project(), 'PUT', 'scaffold?game=td', '{}')).status).toBe(405)
		expect((await answer({} as MapFiles, project(), 'DELETE', 'scaffold?game=td')).status).toBe(405)
	})
})

describe('a stub and its data side', () => {
	it('are one definition once the rules list the stub, what data.json says over what the code says', () => {
		const archerUnit = { id: 'archer', name: 'From code', kind: 'unit', radius: 0.4, sight: 9, stats: { health: 100, moveSpeed: 4 } } as const
		const data = { units: { archer: { new: true, name: 'From data' } } }
		const registry = createRegistry(layData({ id: 'td', name: 'TD', units: [archerUnit], editable: 'all' }, data))
		const archer = definitionIn(registry, 'units', 'archer')!
		expect(archer.name).toBe('From data')
		expect(archer.radius).toBe(0.4)
		expect(registry.module!.units!.filter((unit) => unit.id === 'archer')).toHaveLength(1)
	})
})

describe('the templates', () => {
	const HOSTILE = `Bad */ name" \${x} {{id}}\n\`'; process.exit(1) //`

	it('keep a name a string and a comment, whatever it says', async () => {
		for (const kind of SCAFFOLD_KINDS) {
			const text = await stubText(kind, 'archer', HOSTILE)
			// no line of it runs: what it says is in a string or in the words of a comment
			expect(
				text.split('\n').filter((line) => line.includes('process.exit') && !line.includes(JSON.stringify(HOSTILE)) && !/^\s*(\*|\/\*\*)/.test(line))
			).toEqual([])
			// and a comment ends where it was written to
			const code = text.replaceAll(JSON.stringify(HOSTILE), '""')
			expect(code.match(/\*\//g)?.length).toBe(code.match(/\/\*\*/g)?.length)
		}
	})

	it('are code that compiles, each kind, for ids of every shape and a name that says anything', { timeout: 180_000 }, async () => {
		const work = join(__dirname, '.scaffold-check')
		await rm(work, { recursive: true, force: true })
		await mkdir(work)
		try {
			let n = 0
			const files: string[] = []
			for (const kind of SCAFFOLD_KINDS)
				for (const id of ['archer', 'my-unit', 'my_game.frogs', '2nd-wave', 'class', 'default']) {
					const file = `s${n++}.${kind === 'panel' ? 'tsx' : 'ts'}`
					files.push(file)
					await writeFile(join(work, file), await stubText(kind, id, HOSTILE))
				}
			await writeFile(
				join(work, 'tsconfig.json'),
				JSON.stringify({
					extends: '../../tsconfig.json',
					compilerOptions: { noEmit: true, types: ['vite/client', 'node'] },
					include: ['./*.ts', './*.tsx'],
					exclude: []
				})
			)
			let output = ''
			try {
				execFileSync('npx', ['tsc', '-p', join(work, 'tsconfig.json'), '--pretty', 'false'], {
					cwd: join(__dirname, '..'),
					encoding: 'utf8',
					stdio: 'pipe'
				})
			} catch (error) {
				output = String((error as { stdout?: string }).stdout ?? error)
			}
			expect(output).toBe('')
			expect(files.length).toBe(36)
		} finally {
			await rm(work, { recursive: true, force: true })
		}
	})
})

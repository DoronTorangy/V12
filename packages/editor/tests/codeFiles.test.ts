/**
 * The game's code shown (EDF6): `GET code` lists a game's files with the definitions found in them and reads one, and
 * refuses every path that is not in the game's folder: a `..`, an absolute path, a link that leads out
 */
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { answer, type MapFiles } from '../plugin/editorFiles'
import { definitionsIn } from '../plugin/codeFiles'

let repo = ''
let root = ''
let game = ''
beforeEach(async () => {
	repo = await mkdtemp(join(tmpdir(), 'vg-code-'))
	root = join(repo, 'app')
	game = join(root, 'src/games/td')
	await mkdir(join(game, 'ai'), { recursive: true })
	await writeFile(join(game, 'units.ts'), "export const footman = defineUnit({ id: 'footman', health: 10 })\nexport const wall = { id: \"wall\" }\n")
	await writeFile(join(game, 'ai/rush.ts'), "export default defineHook('rush', () => {})\n")
	await writeFile(join(game, 'data.json'), '{ "id": "x" }')
	await writeFile(join(game, 'model.glb'), 'binary')
	await mkdir(join(game, 'node_modules/x'), { recursive: true })
	await writeFile(join(game, 'node_modules/x/index.ts'), 'export {}')
	// what is outside the game's folder, and must stay unread
	await writeFile(join(root, 'secret.ts'), "export const secret = 'outside'\n")
	await writeFile(join(repo, 'outside.txt'), 'outside the app')
})
afterEach(() => rm(repo, { recursive: true, force: true }))

const ask = (request: string) => answer({} as MapFiles, root, 'GET', request)
const code = (path: string) => ask(`code?game=td&path=${encodeURIComponent(path)}`)

describe('GET code', () => {
	it('lists the files of the game that are code or data, with the definitions found in them', async () => {
		const { status, body } = await ask('code?game=td')
		expect(status).toBe(200)
		const files = (body as { files: { path: string; definitions: { name: string; kind: string; line: number }[] }[] }).files
		expect(files.map((file) => file.path)).toEqual(['ai/rush.ts', 'data.json', 'units.ts'])
		expect(files.find((file) => file.path === 'units.ts')!.definitions).toEqual([
			{ name: 'footman', kind: 'id', line: 1 },
			{ name: 'footman', kind: 'define', line: 1 },
			{ name: 'wall', kind: 'id', line: 2 }
		])
		expect(files.find((file) => file.path === 'ai/rush.ts')!.definitions).toEqual([{ name: 'rush', kind: 'define', line: 1 }])
		expect(files.find((file) => file.path === 'data.json')!.definitions).toEqual([])
	})

	it('reads one file, as it is', async () => {
		const { status, body } = await code('ai/rush.ts')
		expect(status).toBe(200)
		expect(body).toMatchObject({ path: 'ai/rush.ts', text: "export default defineHook('rush', () => {})\n" })
	})

	it('has no file that is not there, and none that is not code or data', async () => {
		expect((await code('nothing.ts')).status).toBe(404)
		expect((await code('model.glb')).status).toBe(400)
		expect((await code('node_modules/x/index.ts')).status).toBe(400)
	})

	it('cannot be written: it is read only', async () => {
		for (const method of ['PUT', 'POST', 'DELETE']) expect((await answer({} as MapFiles, root, method, 'code?game=td&path=units.ts', 'x')).status).toBe(405)
	})
})

describe('the game’s folder is where it stops', () => {
	it('refuses a path with .. in it, plain or hidden in the middle', async () => {
		for (const path of ['../secret.ts', '../../app/secret.ts', 'ai/../../secret.ts', 'ai/../units.ts', './units.ts', 'ai//rush.ts', '..']) {
			const { status, body } = await code(path)
			expect(status, path).toBe(400)
			expect(JSON.stringify(body)).not.toMatch(/outside the app|'outside'/)
		}
		// the same, as a browser or a client may send it: encoded dots, which `URL` reads as they are
		expect((await ask('code?game=td&path=%2e%2e%2fsecret.ts')).status).toBe(400)
	})

	it('refuses an absolute path, a drive and a backslash', async () => {
		for (const path of [join(root, 'secret.ts'), join(repo, 'outside.txt'), '/etc/passwd', 'C:/Windows/win.ini', 'c:\\secret.ts', '..\\secret.ts', 'ai\\rush.ts', 'units.ts\0.png']) {
			const { status, body } = await code(path)
			expect(status, path).toBe(400)
			expect(JSON.stringify(body)).not.toMatch(/outside the app|'outside'/)
		}
	})

	it('refuses a link to a file outside, and a path through a link to a folder outside', async () => {
		await symlink(join(root, 'secret.ts'), join(game, 'link.ts'))
		await symlink(repo, join(game, 'up'))
		await symlink('../../../../outside.txt', join(game, 'relative.json'))
		for (const path of ['link.ts', 'up/outside.txt', 'up/app/secret.ts', 'relative.json']) {
			const { status, body } = await code(path)
			expect(status, path).toBe(400)
			expect(JSON.stringify(body)).not.toContain('outside the app')
			expect(JSON.stringify(body)).not.toContain("'outside'")
		}
	})

	it('does not list a link that leads out, and lists one that stays in', async () => {
		await symlink(join(root, 'secret.ts'), join(game, 'link.ts'))
		await symlink(repo, join(game, 'up'))
		await symlink(join(game, 'units.ts'), join(game, 'same.ts'))
		const files = ((await ask('code?game=td')).body as { files: { path: string }[] }).files.map((file) => file.path)
		expect(files).toEqual(['ai/rush.ts', 'data.json', 'same.ts', 'units.ts'])
		// and the one that stays in reads
		expect((await code('same.ts')).status).toBe(200)
	})

	it('refuses a game that is not a name, so the folder cannot be chosen', async () => {
		for (const game of ['..', '../app', 'td/..', '%2e%2e']) expect((await ask(`code?game=${game}&path=units.ts`)).status, game).toBe(400)
	})
})

describe('definitionsIn', () => {
	it('finds ids and define calls, with their lines', () => {
		expect(definitionsIn("const a = 1\nconst unit = defineUnit<X>({ id: 'u' })\ndefineRule('r')\n")).toEqual([
			{ name: 'u', kind: 'id', line: 2 },
			{ name: 'unit', kind: 'define', line: 2 },
			{ name: 'r', kind: 'define', line: 3 }
		])
	})
})

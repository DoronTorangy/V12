/** The ids of a game, written beside its files as they change (CG1): `<game>.ids.ts`, by the dev server's part */
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import { answer, type MapFiles } from '../plugin/editorFiles'

let root = ''
beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'vg-ids-'))
	await mkdir(join(root, 'src/games/td'), { recursive: true })
})
afterEach(() => rm(root, { recursive: true, force: true }))

const ask = (method: string, request: string, body?: string, files: MapFiles = engine as unknown as MapFiles) =>
	answer(files, root, method, request, body)
const idsFile = () => readFile(join(root, 'src/games/td/td.ids.ts'), 'utf8')

describe('the ids file of a game', () => {
	it('is written with the first change of a file that names ids, and anew with each', async () => {
		await ask('PUT', 'data?game=td&kind=units&id=footman', '{"cost":{"gold":90}}')
		expect(await idsFile()).toContain("export const UNIT = defineIds(\n\t'footman'\n)")
		expect(await idsFile()).toContain("export const RESOURCE = defineIds(\n\t'gold'\n)")
		await ask('PUT', 'game-files?game=td&path=fx.json&version=', '{"burst":{}}')
		await ask('PUT', 'game-files?game=td&path=sounds.json&version=', '{"clang":{}}')
		await ask(
			'PUT',
			'game-files?game=td&path=cinematics/intro.json&version=',
			JSON.stringify({ id: 'td.intro', lanes: [{ items: [{ speaker: 'kesh' }] }] })
		)
		const text = await idsFile()
		expect(text).toContain("export const FX = defineIds(\n\t'burst'\n)")
		expect(text).toContain("export const SOUND = defineIds(\n\t'clang'\n)")
		expect(text).toContain("export const CINEMATIC = defineIds(\n\t'td.intro'\n)")
		expect(text).toContain("export const SPEAKER = defineIds(\n\t'kesh'\n)")
		// a cinematic taken away leaves its id
		const version = ((await ask('GET', 'game-files?game=td&path=cinematics/intro.json')).body as { version: string }).version
		await ask('DELETE', `game-files?game=td&path=cinematics/intro.json&version=${version}`)
		expect(await idsFile()).toContain('export const CINEMATIC = defineIds<never>()')
	})

	it('is not written for a read, for a file that names nothing, or where the engine writes none', async () => {
		await ask('GET', 'data?game=td')
		await ask('PUT', 'game-files?game=td&path=waves.json&version=', '{}')
		expect(await readdir(join(root, 'src/games/td'))).toEqual(['waves.json'])
		await ask('PUT', 'game-files?game=td&path=fx.json&version=', '{"a":{}}', {} as MapFiles)
		expect(await readdir(join(root, 'src/games/td'))).toEqual(['fx.json', 'waves.json'])
	})
})

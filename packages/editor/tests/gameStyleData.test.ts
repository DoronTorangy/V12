/**
 * The game's styles of a layer of cells kept for every map (`GameStyleFiles`) are read from its data as the dev server
 * has it: `{}` for a game with no `data.json` (the example's lanes), never a request for a file that is not there,
 * which the server answers 404 and the page logs as a failed load. A pack of the game's own (`project.dataPack`) has
 * its data read the same way
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as engine from '@v12-engine/engine'
import { EditorClient } from '#editor/editor/EditorClient'
import { EditorGameFiles, projectFiles } from '#editor/editor/gameFiles'
import { Project } from '#editor/editor/project'
import { answer, type MapFiles } from '../plugin/editorFiles'

let root = ''
/** What the page asked the dev server, with what it answered */
let asked: string[] = []

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'vg-style-data-'))
	await mkdir(join(root, 'src/games/lanes'), { recursive: true })
	await mkdir(join(root, 'src/games/td/packs/gnomes'), { recursive: true })
	await writeFile(join(root, 'src/games/td/data.json'), JSON.stringify({ cellLayers: { grass: { values: { 3: { name: 'Dry' } } } } }))
	await writeFile(
		join(root, 'src/games/td/packs/gnomes/pack.json'),
		JSON.stringify({ id: 'gnomes', version: '1.0.0', data: { cellLayers: { grass: { values: { 4: { name: 'Moss' } } } } } })
	)
	asked = []
	// the dev server's part answering in the place of the server
	vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
		const request = url.slice(url.indexOf('__editor/') + '__editor/'.length)
		const answered = await answer(engine as unknown as MapFiles, root, init?.method ?? 'GET', request, (init?.body as string | undefined) ?? '')
		asked.push(`${answered.status} ${request}`)
		return new Response(JSON.stringify(answered.body), { status: answered.status })
	})
})
afterEach(async () => {
	vi.unstubAllGlobals()
	await rm(root, { recursive: true, force: true })
})

/** As much of the editor as reading its styles' data reaches: the project, the game's files, the changes marked */
function editorOf(game: string, pack?: string) {
	const project = new Project()
	project.set(true)
	if (pack) project.dataPack = pack
	const editor = { game, project, files: new EditorGameFiles(projectFiles(game), () => {}), changes: { mark: vi.fn() } } as Record<string, unknown>
	const styleFiles = () => (EditorClient.prototype as unknown as { gameStyleFiles(): { data(layer: string): unknown } | undefined }).gameStyleFiles.call(editor)
	return { editor, styleFiles }
}

describe("the game's styles of a layer, kept for every map", () => {
	it('are none for a game with no data.json, with nothing asked that is not there', async () => {
		const { editor, styleFiles } = editorOf('lanes')
		expect(styleFiles()).toBeUndefined()
		await vi.waitFor(() => expect(styleFiles()).toBeDefined())
		expect((editor.changes as { mark: ReturnType<typeof vi.fn> }).mark).toHaveBeenCalledWith('map')
		expect(styleFiles()!.data('grass')).toBeUndefined()
		expect(asked.filter((each) => each.startsWith('404'))).toEqual([])
	})

	it("are the game's data.json's, or its pack's", async () => {
		const game = editorOf('td')
		game.styleFiles()
		await vi.waitFor(() => expect(game.styleFiles()).toBeDefined())
		expect(game.styleFiles()!.data('grass')).toEqual({ values: { 3: { name: 'Dry' } } })
		const pack = editorOf('td', 'gnomes')
		pack.styleFiles()
		await vi.waitFor(() => expect(pack.styleFiles()).toBeDefined())
		expect(pack.styleFiles()!.data('grass')).toEqual({ values: { 4: { name: 'Moss' } } })
		expect(asked.filter((each) => !each.startsWith('200'))).toEqual([])
	})
})

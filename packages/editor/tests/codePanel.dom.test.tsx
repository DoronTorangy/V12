/**
 * The Code panel drawn (EDF6): the game's files with their definitions, one shown read only at a line, searched, and
 * opened in the code editor; nothing in it writes
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { EditorCode, type CodeHost } from '#editor/editor/parts/code'
import { CodePanel } from '#editor/ui/CodePanel.tsx'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { CodeFile } from '#editor/editor/project'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

async function until<T>(what: () => T | null | undefined | false): Promise<T> {
	for (let i = 0; i < 200; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

const FILES: CodeFile[] = [
	{ path: 'ai/rush.ts', size: 40, definitions: [{ name: 'rush', kind: 'define', line: 2 }] },
	{
		path: 'units.ts',
		size: 90,
		definitions: [
			{ name: 'footman', kind: 'id', line: 1 },
			{ name: 'wall', kind: 'id', line: 3 }
		]
	},
	{ path: 'data.json', size: 10, definitions: [] }
]
const TEXTS: Record<string, string> = {
	'ai/rush.ts': "// rush\nexport default defineHook('rush', () => {})\n",
	'units.ts': "const footman = { id: 'footman' }\n\nconst wall = { id: 'wall' }\n",
	'data.json': '{}'
}

function open(has = true) {
	const said: string[] = []
	const openInEditor = vi.fn(async () => {})
	const panelOpen = vi.fn()
	const readCode = vi.fn(async (_game: string, path: string) => {
		if (!(path in TEXTS)) throw new Error(`"${path}" is not in the game’s folder`)
		return { path, text: TEXTS[path], definitions: FILES.find((file) => file.path === path)!.definitions }
	})
	const [known] = createSignal(has)
	const host = {
		game: 'td',
		say: (words: string) => void said.push(words),
		panels: { open: panelOpen },
		project: { has: known, folder: () => 'src/games/td', codeFiles: vi.fn(async () => FILES), readCode, openInEditor, scaffolds: vi.fn(async () => ({ kinds: [], folders: [] })) }
	} as unknown as CodeHost
	const code = new EditorCode(host)
	const editor = { ...host, code }
	const place = document.createElement('div')
	document.body.append(place)
	const panel = { run: (_what: string, work: Promise<unknown>) => work } as unknown as EditorPanelProps['panel']
	undo.push(
		render(
			place,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<CodePanel editor={editor as unknown as EditorPanelProps['editor']} panel={panel} />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
	)
	const at = (selector: string) => place.querySelector<HTMLElement>(selector)
	return { at, place, code, said, openInEditor, panelOpen, readCode }
}

describe('the Code panel', () => {
	it('lists the files of the game, and shows one read only, with its lines numbered', async () => {
		const { at, readCode } = open()
		await until(() => at('[data-code-file="units.ts"]'))
		expect(at('[data-code-file="ai/rush.ts"]')).toBeTruthy()
		expect(at('[data-code-file="data.json"]')).toBeTruthy()
		at('[data-code-file="units.ts"] button')!.click()
		const text = await until(() => at('[data-code-text]'))
		expect(text.textContent).toContain("const wall = { id: 'wall' }")
		expect(at('[data-code-path]')!.textContent).toBe('units.ts')
		expect(readCode).toHaveBeenCalledWith('td', 'units.ts')
		// read only: nothing to type into the file, nothing that saves
		expect(at('[data-code-view] textarea, [data-code-view] input, [contenteditable]')).toBeNull()
		expect(at('[data-code-definitions]')!.textContent).toContain('footman')
	})

	it('goes to a definition: the line is marked', async () => {
		const { at } = open()
		await until(() => at('[data-code-file="units.ts"]'))
		at('[data-code-file="units.ts"] button')!.click()
		await until(() => at('[data-code-text]'))
		at('[data-code-definitions] [data-code-definition=wall]')!.click()
		await until(() => at('[data-code-mark]'))
		expect(at('[data-code-mark]')!.style.top).toBe('36px')
	})

	it('searches the files by path and by definition, and the file shown by line', async () => {
		const { at, code } = open()
		await until(() => at('[data-code-file="units.ts"]'))
		code.search('rush')
		await until(() => !at('[data-code-file="units.ts"]'))
		expect(at('[data-code-file="ai/rush.ts"]')).toBeTruthy()
		code.search('wall')
		await until(() => at('[data-code-file="units.ts"]') && !at('[data-code-file="ai/rush.ts"]'))
		expect(at('[data-code-file="units.ts"] [data-code-definition=wall]')).toBeTruthy()
		await code.show('units.ts')
		const hits = await until(() => at('[data-code-hits]'))
		expect(hits.textContent).toContain("const wall = { id: 'wall' }")
		expect(code.hits().map((hit) => hit.line)).toEqual([3])
	})

	it('opens the file shown in the code editor, at its line, and says what the dev server refuses', async () => {
		const { at, code, openInEditor, said } = open()
		await until(() => at('[data-code-file="units.ts"]'))
		await code.show('units.ts', 3)
		await until(() => at('[data-code-open]'))
		at('[data-code-open]')!.click()
		expect(openInEditor).toHaveBeenCalledWith('src/games/td/units.ts', 3)
		expect(await code.show('../secret.ts')).toBe(false)
		expect(said.at(-1)).toContain('not in the game’s folder')
		expect(code.path()).toBe('units.ts')
	})

	it('shows where a definition is, opening the panel', async () => {
		const { code, panelOpen } = open()
		expect(await code.showDefinition('rush')).toBe(true)
		expect(panelOpen).toHaveBeenCalledWith('code')
		expect(code.path()).toBe('ai/rush.ts')
		expect(code.line()).toBe(2)
		expect(await code.showDefinition('nothing')).toBe(false)
	})

	it('says there is no project where there is none, and asks nothing', async () => {
		const { at, place } = open(false)
		await until(() => place.textContent?.includes('There is no project'))
		expect(at('[data-code-files]')).toBeNull()
	})
})

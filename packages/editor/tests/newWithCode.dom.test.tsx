/**
 * New with code (CG2) as the panels draw it: the Code panel's form for every kind, With code in the Data panel's New, the
 * stub opened in the code editor and the data side made at once, and nothing left of a refusal
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { createRegistry, type Rules } from '@v12-engine/engine'
import { EditorData } from '#editor/editor/data'
import { EditorCode, type CodeHost } from '#editor/editor/parts/code'
import { Project, type ScaffoldKind } from '#editor/editor/project'
import { CodePanel } from '#editor/ui/CodePanel.tsx'
import { DataPanel } from '#editor/ui/DataPanel.tsx'
import type { EditorPanelProps, PanelClient } from '#editor/editor/panels'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

async function until<T>(what: () => T | null | undefined | false): Promise<T> {
	for (let i = 0; i < 300; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

const game: Rules = {
	id: 'td',
	name: 'TD',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 420 }, sight: 8 }],
	abilities: [{ id: 'slam', name: 'Slam', target: 'none', cooldown: 8, effects: [] }],
	editable: 'all'
}

/** The editor's parts as they are, the dev server's answers as `scaffoldStub` gives them */
function world({
	folders = ['src/game'],
	has = true,
	refuse,
	campaign
}: { folders?: string[]; has?: boolean; refuse?: string; campaign?: { missions: { id: string }[] } } = {}) {
	const said: string[] = []
	const registry = createRegistry(game)
	const dataHost = { registry, game: 'td', project: new Project(), say: (text: string) => void said.push(text), dock: { open: () => {} } }
	const data = new EditorData(dataHost as never)
	const scaffoldStub = vi.fn(async (_game: string, stub: { kind: ScaffoldKind; id: string; name?: string; folder?: string }) => {
		if (refuse) throw new Error(refuse)
		return { file: `src/game/${stub.id}.ts`, line: 7 }
	})
	const openInEditor = vi.fn(async () => {})
	const addMission = vi.fn(async () => 'x')
	const project = {
		has: () => has,
		folder: () => 'src',
		codeFiles: vi.fn(async () => []),
		readCode: vi.fn(async (_game: string, path: string) => ({ path, text: 'export {}', definitions: [] })),
		scaffolds: vi.fn(async () => ({ kinds: [], folders })),
		scaffoldStub,
		openInEditor
	}
	const host = {
		game: 'td',
		say: (text: string) => void said.push(text),
		panels: { open: () => {} },
		project,
		data,
		campaign: { load: vi.fn(async () => campaign), addMission }
	} as unknown as CodeHost
	const code = new EditorCode(host)
	const client = { ...host, code, registry, changes: { of: () => {} }, said: () => {} }
	return { client, code, data, said, scaffoldStub, openInEditor, addMission }
}

function mount(view: () => unknown) {
	const place = document.createElement('div')
	document.body.append(place)
	undo.push(
		render(place, () => <OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>{view() as never}</OverlayPlaceContext.Provider>, {})
	)
	return (selector: string) => place.querySelector<HTMLElement>(selector)
}

function fill(field: HTMLElement | null, value: string) {
	const input = field as HTMLInputElement
	input.value = value
	input.dispatchEvent(new InputEvent('input', { bubbles: true }))
}

const codePanel = (made: ReturnType<typeof world>) => {
	const panel = { run: (_what: string, work: Promise<unknown>) => work } as unknown as EditorPanelProps['panel']
	return mount(() => <CodePanel editor={made.client as unknown as EditorPanelProps['editor']} panel={panel} />)
}

describe('the Code panel’s New with code', () => {
	it('writes the stub, opens it at its line and makes the data side at once', async () => {
		const made = world()
		const at = codePanel(made)
		;(await until(() => at('[data-code-new]'))).click()
		fill(await until(() => at('[data-code-new-id]')), 'archer')
		fill(at('[data-code-new-name]'), 'Archer')
		at('[data-code-new-make]')!.click()
		await until(() => made.openInEditor.mock.calls.length)
		expect(made.scaffoldStub).toHaveBeenCalledWith('td', { kind: 'unit', id: 'archer', name: 'Archer', folder: undefined })
		expect(made.openInEditor).toHaveBeenCalledWith('src/game/archer.ts', 7)
		expect(made.data.value('units', 'archer', 'name')).toBe('Archer')
		await until(() => !at('[data-code-new-form]'))
		// the file is shown here too, at the line
		expect(made.code.path()).toBe('game/archer.ts')
		expect(made.code.line()).toBe(7)
	})

	it('says why, and leaves the form, where the dev server refuses: nothing of the data side stays', async () => {
		const made = world({ refuse: 'src/game/archer.ts is there already: nothing was written' })
		const at = codePanel(made)
		;(await until(() => at('[data-code-new]'))).click()
		fill(await until(() => at('[data-code-new-id]')), 'archer')
		at('[data-code-new-make]')!.click()
		const why = await until(() => at('[data-code-new-why]'))
		expect(why.textContent).toContain('is there already')
		expect(at('[data-code-new-form]')).not.toBeNull()
		expect(made.openInEditor).not.toHaveBeenCalled()
		expect(made.data.value('units', 'archer', 'id')).toBeUndefined()
		expect(made.data.list({ unkept: true })).toEqual([])
	})

	it('has no form where the project lists no folder, and says how to list one', async () => {
		const at = codePanel(world({ folders: [] }))
		const none = await until(() => at('[data-code-new-none]'))
		expect(none.textContent).toContain("scaffold: ['src/game']")
		expect(at('[data-code-new]')).toBeNull()
	})

	it('has neither where there is no project', async () => {
		const at = codePanel(world({ has: false }))
		await new Promise((resolve) => setTimeout(resolve, 30))
		expect(at('[data-code-new]')).toBeNull()
		expect(at('[data-code-new-none]')).toBeNull()
	})
})

describe('editor.code.newWithCode', () => {
	it('refuses an id the game has, before anything is written', async () => {
		const made = world()
		const answer = await made.code.newWithCode('unit', 'footman')
		expect(answer).toEqual({ ok: false, why: 'There is already a unit "footman"' })
		expect(made.scaffoldStub).not.toHaveBeenCalled()
	})

	it('makes an ability of the game’s data, and writes an order, a system and a panel as code alone', async () => {
		const made = world()
		expect((await made.code.newWithCode('ability', 'fireball', 'Fireball')).ok).toBe(true)
		expect(made.data.value('abilities', 'fireball', 'name')).toBe('Fireball')
		const before = made.data.list({ unkept: true }).length
		for (const kind of ['order', 'system', 'panel'] as const) expect((await made.code.newWithCode(kind, `a-${kind}`)).ok).toBe(true)
		expect(made.data.list({ unkept: true }).length).toBe(before)
		expect(made.addMission).not.toHaveBeenCalled()
	})

	it('adds a mission to the campaign file where the game has one, and refuses an id it has', async () => {
		const made = world({ campaign: { missions: [{ id: 'first' }] } })
		expect((await made.code.newWithCode('mission', 'first')).ok).toBe(false)
		expect(made.scaffoldStub).not.toHaveBeenCalled()
		expect((await made.code.newWithCode('mission', 'bridge', 'The bridge')).ok).toBe(true)
		expect(made.addMission).toHaveBeenCalledWith({ id: 'bridge', name: 'The bridge' })
	})

	it('writes a mission where the game has no campaign, and makes none', async () => {
		const made = world()
		expect((await made.code.newWithCode('mission', 'bridge')).ok).toBe(true)
		expect(made.addMission).not.toHaveBeenCalled()
	})

	it('has the code alone where the game lets nothing of the kind be changed', async () => {
		const made = world()
		const refused = vi.spyOn(made.data, 'make').mockReturnValue({ ok: false, why: 'The game lets nothing of its units be changed' })
		const answer = await made.code.newWithCode('unit', 'archer')
		expect(refused).toHaveBeenCalled()
		expect(answer.ok).toBe(true)
		expect(made.said.at(-1)).toBe('src/game/archer.ts is written')
	})
})

describe('With code in the Data panel’s New', () => {
	const dataPanel = (made: ReturnType<typeof world>) => mount(() => <DataPanel client={made.client as unknown as PanelClient} />)

	it('writes the stub and makes the definition of the kind shown', async () => {
		const made = world()
		const at = dataPanel(made)
		at('[data-data-new]')!.click()
		const box = await until(() => at('[data-data-new-code]'))
		;((box.matches('input') ? box : box.querySelector('input')) as HTMLInputElement).click()
		await until(() => !at('[data-data-new-template]'))
		const form = at('[data-data-new-form]')!
		fill(form.querySelector('[aria-label="The id of the new one"]') as HTMLElement, 'archer')
		fill(form.querySelector('[aria-label="The name of the new one"]') as HTMLElement, 'Archer')
		at('[data-data-new-make]')!.click()
		await until(() => made.openInEditor.mock.calls.length)
		expect(made.scaffoldStub).toHaveBeenCalledWith('td', { kind: 'unit', id: 'archer', name: 'Archer', folder: undefined })
		expect(made.openInEditor).toHaveBeenCalledWith('src/game/archer.ts', 7)
		expect(made.data.value('units', 'archer', 'name')).toBe('Archer')
		await until(() => !at('[data-data-new-form]'))
	})

	it('makes as New always did, without it: no file', async () => {
		const made = world()
		const at = dataPanel(made)
		at('[data-data-new]')!.click()
		await until(() => at('[data-data-new-code]'))
		const form = at('[data-data-new-form]')!
		fill(form.querySelector('[aria-label="The id of the new one"]') as HTMLElement, 'archer')
		at('[data-data-new-make]')!.click()
		await until(() => !at('[data-data-new-form]'))
		expect(made.scaffoldStub).not.toHaveBeenCalled()
		expect(made.data.value('units', 'archer', 'id')).toBe('archer')
	})

	it('is not offered where the project lists no folder', async () => {
		const at = dataPanel(world({ folders: [] }))
		at('[data-data-new]')!.click()
		await until(() => at('[data-data-new-form]'))
		await new Promise((resolve) => setTimeout(resolve, 30))
		expect(at('[data-data-new-code]')).toBeNull()
	})
})

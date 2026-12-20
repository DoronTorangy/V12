/**
 * The Project panel drawn (EDF4): the app's scenes with their kinds, opened in a tab or the game; the maps with their
 * pictures, sizes and players; cinematics and campaign; what the project is; each with the way to its code
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { EditorOverview, type OverviewHost } from '#editor/editor/parts/overview'
import { ProjectPanel } from '#editor/ui/ProjectPanel.tsx'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { ProjectFacts, ProjectMapFacts } from '#editor/editor/project'
import { pageRuntime } from '@v12-engine/client'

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

const FACTS: ProjectFacts = {
	file: 'package.json',
	name: 'my-game',
	version: '1.2.3',
	scripts: [{ name: 'dev', command: 'vite', file: 'package.json', line: 5 }],
	library: [{ name: '@v12-engine/client', wanted: '^0.1.0', installed: '0.1.7', file: 'package.json', line: 9 }],
	workspaces: { patterns: ['apps/*'], file: '../../package.json', line: 3 },
	node: { running: 'v24.1.0', wanted: '24', file: '.nvmrc' },
	desktop: 'electron',
	servers: [{ script: 'server', command: 'tsx server.ts', file: 'server.ts' }],
	layers: ['editor', 'desktop'],
	entries: [{ entry: '@v12-engine/client/app', files: 3, file: 'src/main.ts', line: 2 }],
	app: { file: 'src/main.ts', line: 7 }
}
const MAPS: ProjectMapFacts[] = [
	{ name: 'road', title: 'The road', width: 64, depth: 32, players: 2, preview: 'data:image/png;base64,AA', version: 'v1', modified: 2, size: 10 },
	{ name: 'solo', title: 'Solo', width: 8, depth: 8, players: 1, preview: 'data:image/png;base64,BB', version: 'v2', modified: 1, size: 10 },
	{ name: 'broken', error: 'Unexpected token', modified: 0, size: 3 }
]

/** As much of an editor as the panel draws, with a project or without */
function open(has = true, scenes = true) {
	const said: string[] = []
	const openInEditor = vi.fn(async () => {})
	const openDefinition = vi.fn(async (_game: string, id: string) => {
		if (id !== 'home') throw new Error(`Nothing in the code says id: '${id}'`)
	})
	const openFile = vi.fn(async () => true)
	const goTo = vi.fn()
	const pin = vi.fn()
	const reveal = vi.fn()
	const panelOpen = vi.fn()
	const openMission = vi.fn(async () => true)
	const mayDiscard = vi.fn(async () => true)
	const [known] = createSignal(has)
	const host = {
		game: 'td',
		file: 'solo',
		mapId: undefined,
		runtime: pageRuntime,
		say: (words: string) => void said.push(words),
		mayDiscard,
		open: () => true,
		options: { goTo },
		panels: { reveal, open: panelOpen },
		tabs: { pin },
		mapFiles: { openFile },
		files: { read: async () => '{\n\t"missions": [\n\t\t{ "id": "one" }\n\t]\n}' },
		project: {
			has: known,
			folder: () => 'src/games/td',
			facts: async () => FACTS,
			mapFacts: async () => MAPS,
			loadMap: async () => undefined,
			openInEditor,
			openDefinition
		},
		scenes: {
			editor: 'editor',
			list: scenes
				? async () => [
						{ id: 'home', name: 'Home', kind: 'menu' },
						{ id: 'play', name: 'Play', kind: 'game', map: 'road' },
						{ id: 'intro', name: 'Intro', kind: 'game', cinematic: 'opening' },
						{ id: 'editor', name: 'Map editor', kind: 'editor' }
					]
				: undefined
		},
		cinematics: { ids: () => ['opening'], defs: () => new Map([['opening', { name: 'The opening' }]]) },
		campaign: {
			load: async () => undefined,
			path: () => 'campaign.json',
			file: () => ({ id: 'war', name: 'The war', missions: [{ id: 'one', name: 'First', map: 'road' }] }),
			openMap: openMission
		}
	} as unknown as OverviewHost
	const overview = new EditorOverview(host)
	const editor = { ...host, overview, campaign: host.campaign, pictureOf: () => undefined }
	const place = document.createElement('div')
	document.body.append(place)
	const panel = { run: (_what: string, work: Promise<unknown>) => work } as unknown as EditorPanelProps['panel']
	undo.push(
		render(
			place,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<ProjectPanel editor={editor as unknown as EditorPanelProps['editor']} panel={panel} />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
	)
	const at = (selector: string) => place.querySelector<HTMLElement>(selector)
	return { at, place, overview, said, openInEditor, openDefinition, openFile, goTo, pin, reveal, panelOpen, openMission, mayDiscard, host }
}

describe('the Project panel', () => {
	it('says what the project is, each with the way to its code', async () => {
		const { at, openInEditor } = open()
		const name = await until(() => at('[data-project-fact=name]'))
		expect(name.textContent).toContain('my-game')
		expect(name.textContent).toContain('1.2.3')
		expect(at('[data-project-fact=node]')!.textContent).toContain('v24.1.0')
		expect(at('[data-project-fact=node]')!.textContent).toContain('asks for 24')
		expect(at('[data-project-fact=layers]')!.textContent).toContain('editor, desktop')
		expect(at('[data-project-fact=desktop]')!.textContent).toContain('Electron, in electron')
		expect(at('[data-project-fact=library-client]')!.textContent).toContain('0.1.7')
		expect(at('[data-project-fact=script-dev]')!.textContent).toContain('vite')
		expect(at('[data-project-fact=server-server]')!.textContent).toContain('tsx server.ts')
		expect(at('[data-project-fact=workspaces]')!.textContent).toContain('apps/*')
		at('[data-project-fact=script-dev] [data-project-code]')!.click()
		expect(openInEditor).toHaveBeenLastCalledWith('package.json', 5)
		at('[data-project-fact=workspaces] [data-project-code]')!.click()
		expect(openInEditor).toHaveBeenLastCalledWith('../../package.json', 3)
		const entry = at('[data-project-entry="@v12-engine/client/app"]')!
		expect(entry.textContent).toContain('3 files')
		entry.querySelector<HTMLElement>('[data-project-code]')!.click()
		expect(openInEditor).toHaveBeenLastCalledWith('src/main.ts', 2)
	})

	it('has the scenes with their kinds: opened in a tab where they show something, in the game, and in the code', async () => {
		const { at, goTo, openFile, reveal, mayDiscard, openDefinition, openInEditor } = open()
		await until(() => at('[data-project-fact=name]'))
		expect(at('[data-project-scene=home]')!.textContent).toContain('home · menu')
		expect(at('[data-project-scene=play]')!.textContent).toContain('play · game')
		// nothing to open here of a menu, and the editor is not opened from itself
		expect(at('[data-project-scene=home] [data-project-edit-scene]')).toBeNull()
		expect(at('[data-project-scene=editor] [data-project-play-scene]')).toBeNull()
		at('[data-project-scene=play] [data-project-edit-scene]')!.click()
		await until(() => openFile.mock.calls.length)
		expect(openFile).toHaveBeenCalledWith('road')
		at('[data-project-scene=intro] [data-project-edit-scene]')!.click()
		expect(reveal).toHaveBeenCalledWith('cinematic', 'c:opening')
		// the game: what is not saved asked about first, then left
		at('[data-project-scene=home] [data-project-play-scene]')!.click()
		await until(() => goTo.mock.calls.length)
		expect(mayDiscard).toHaveBeenCalled()
		expect(goTo).toHaveBeenCalledWith('home')
		// where its id is said, else where the app starts
		at('[data-project-scene=home] [data-project-code]')!.click()
		await until(() => openDefinition.mock.calls.length)
		expect(openDefinition).toHaveBeenCalledWith('td', 'home')
		at('[data-project-scene=play] [data-project-code]')!.click()
		await until(() => openInEditor.mock.calls.length)
		expect(openInEditor).toHaveBeenCalledWith('src/main.ts', 7)
	})

	it('has the maps with their pictures, sizes and players; one opens in a tab, the map open kept in its own', async () => {
		const { at, openFile, pin, openInEditor } = open()
		const road = await until(() => at('[data-project-map=road]'))
		expect(road.querySelector('[data-project-map-facts]')!.textContent).toBe('64×32 · 2 players')
		expect(at('[data-project-map=solo] [data-project-map-facts]')!.textContent).toBe('8×8 · 1 player')
		expect(road.querySelector('img')!.getAttribute('src')).toBe('data:image/png;base64,AA')
		expect(road.querySelector('[data-map-picture=shown]')).not.toBeNull()
		// one that does not read says why, and is not opened
		expect(at('[data-project-map=broken] [data-project-map-facts]')!.textContent).toBe('Unexpected token')
		expect(at('[data-project-map=broken] [data-project-open-map]')).toHaveProperty('disabled', true)
		road.querySelector<HTMLElement>('[data-project-open-map]')!.click()
		await until(() => openFile.mock.calls.length)
		expect(openFile).toHaveBeenCalledWith('road')
		expect(pin).toHaveBeenCalled()
		// the map open already: nothing to do
		openFile.mockClear()
		at('[data-project-map=solo] [data-project-open-map]')!.click()
		await new Promise((resolve) => setTimeout(resolve, 10))
		expect(openFile).not.toHaveBeenCalled()
		road.querySelector<HTMLElement>('[data-project-code]')!.click()
		expect(openInEditor).toHaveBeenCalledWith('src/games/td/maps/road.vgmap.json')
	})

	it('has the cinematics and the campaign, each opened in its panel, a mission’s map in a tab, and their files', async () => {
		const { at, reveal, panelOpen, openMission, openInEditor } = open()
		await until(() => at('[data-project-fact=name]'))
		const cinematic = at('[data-project-cinematic=opening]')!
		expect(cinematic.textContent).toContain('The opening')
		cinematic.querySelector<HTMLElement>('button')!.click()
		expect(reveal).toHaveBeenCalledWith('cinematic', 'c:opening')
		cinematic.querySelector<HTMLElement>('[data-project-code]')!.click()
		expect(openInEditor).toHaveBeenLastCalledWith('src/games/td/cinematics/opening.json')
		const campaign = at('[data-project-campaign=war]')!
		expect(campaign.textContent).toContain('The war')
		campaign.querySelector<HTMLElement>('button')!.click()
		expect(panelOpen).toHaveBeenCalledWith('campaign')
		const mission = at('[data-project-mission=one]')!
		mission.querySelector<HTMLElement>('button')!.click()
		expect(openMission).toHaveBeenCalledWith('one')
		// at the mission, in its file
		mission.querySelector<HTMLElement>('[data-project-code]')!.click()
		await until(() => openInEditor.mock.calls.some((call) => (call as unknown[])[1] === 3))
		expect(openInEditor).toHaveBeenLastCalledWith('src/games/td/campaign.json', 3)
	})

	it('without a project says so and has no way to code; an editor that is no scene of an app has no scenes', async () => {
		const { at, place, overview } = open(false, false)
		await until(() => overview.loaded())
		expect(place.textContent).toContain('No project here')
		expect(place.textContent).toContain('This editor is no scene of an app')
		expect(at('[data-project-code]')).toBeNull()
		expect(overview.facts()).toBeUndefined()
		expect(await overview.playScene('home')).toBe(false)
	})

	it('is read again by its button', async () => {
		const { at, overview } = open()
		const load = vi.spyOn(overview, 'load')
		await until(() => at('[data-project-fact=name]'))
		at('[data-project-reload]')!.click()
		expect(load).toHaveBeenCalledTimes(1)
	})
})

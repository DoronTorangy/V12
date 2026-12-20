/**
 * The Assets panel's model (design review D18), with no page: the files of the index narrowed by kind, by the tree's
 * place and by the favourites; picked as lists pick (Shift between, Ctrl one more); opened at a file whatever the
 * filters were; a file the map brings taken out on the second press, not the first; files handed to what the panel
 * offers the others (`editor.importFiles`) taken in and picked; the game's models and pictures picked compressed, each
 * one's size said (ED10). And the details' one stage: a model picked put on it, the last picked shown
 */
import { pageRuntime } from '@v12-engine/client'
import { Project } from '#editor/editor/project'
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { type AssetStageLike, createAssetStage } from '#editor/editor/assets/assetStage'
import { AssetIndex } from '#editor/editor/assets/index'
import { createAssetsModel, type AssetsModelHost } from '#editor/editor/assets/panelModel'
import { EditorChanges } from '#editor/editor/changes'
import type { EditorPanelApis, EditorPanelProps, EditorPanelState } from '#editor/editor/panels'
import type { ProjectAsset } from '#editor/editor/project'

const game: Rules = { id: 'assets-model', name: 'Assets', units: [], victory: null }
const registry = createRegistry(game)

const own: ProjectAsset[] = [
	{ path: 'models/props/barrel.glb', kind: 'model', size: 3, modified: 1 },
	{ path: 'models/props/crate.glb', kind: 'model', size: 4, modified: 1 },
	{ path: 'sounds/hit_1.mp3', kind: 'sound', size: 2, modified: 1 },
	{ path: 'textures/mud.png', kind: 'texture', size: 4, modified: 1 }
]

/** The editor as the model reads it: an index of the files above and one the map brings, nothing of the game's own */
function clientOf(project: Pick<Project, 'has' | 'compressAsset'> = new Project()) {
	const pack: Record<string, Uint8Array> = { 'models/map-only.glb': new Uint8Array(1) }
	const map = createMap({ width: 16, depth: 16, tileset: [] })
	const index = new AssetIndex({
		folder: 'games/assets-model',
		map: () => map,
		pack: () => Object.keys(pack),
		looks: () => ({}),
		registry,
		list: async () => ({ own, shared: [] })
	})
	const removed: string[] = []
	const client = {
		game: game.id,
		assetIndex: index,
		pack,
		changes: new EditorChanges(),
		assets: { folder: 'games/assets-model', setManifest: () => {}, levelsOf: () => undefined },
		assetCategories: () => [],
		assetCategoryName: (id: string) => id,
		assetCategoryOf: () => undefined,
		shellState: {},
		screen: { modelInfo: () => new Promise(() => {}) },
		inspectModel: () => {},
		toast: () => {},
		mapFiles: {
			addToPack: (path: string, data: Uint8Array) => void (pack[path] = data),
			removeFromPack: (path: string) => {
				removed.push(path)
				delete pack[path]
			}
		},
		// no project unless one is given: nothing is written to the game's files
		project,
		runtime: pageRuntime
	}
	return { client: client as unknown as AssetsModelHost, removed }
}

/** A panel's handle as the model asks of it: its state and its search field in signals, and what it offers the others */
function panelOf(provided: { api?: EditorPanelApis['assets'] } = {}) {
	const [words, setWords] = createSignal('')
	const filter = Object.assign(() => words(), { clear: () => setWords(''), set: setWords })
	return {
		state<T>(_key: string, initial: T): EditorPanelState<T> {
			const [get, set] = createSignal(initial)
			const value = (() => get()) as EditorPanelState<T>
			value.get = get
			value.set = (next) => void set(next as never)
			return value
		},
		filter: () => filter,
		run: async <T>(_what: string, work: Promise<T>) => work,
		onReveal: () => () => {},
		provide: (api: EditorPanelApis['assets']) => void (provided.api = api)
	} as unknown as EditorPanelProps['panel']
}

async function modelOf(project?: Pick<Project, 'has' | 'compressAsset'>) {
	const { client, removed } = clientOf(project)
	const provided: { api?: EditorPanelApis['assets'] } = {}
	const { model, dispose } = createRoot((dispose) => ({ model: createAssetsModel(client, panelOf(provided)), dispose }))
	await model.refresh()
	return { model, removed, provided, dispose }
}

const paths = (assets: readonly { path: string }[]) => assets.map((asset) => asset.path)

describe('the Assets panel’s model', () => {
	it('narrows the files by kind, by where they are in the tree, by the favourites', async () => {
		const { model, dispose } = await modelOf()
		expect(model.shown()).toHaveLength(5)
		model.kind.set('model')
		expect(paths(model.shown()).sort()).toEqual(['models/map-only.glb', 'models/props/barrel.glb', 'models/props/crate.glb'])
		model.node.set('map')
		expect(paths(model.shown())).toEqual(['models/map-only.glb'])
		model.node.set('')
		model.toggleFavourite(model.shown().find((asset) => asset.path.endsWith('crate.glb'))!)
		model.setFlags({ favourites: true })
		expect(paths(model.shown())).toEqual(['models/props/crate.glb'])
		dispose()
	})

	it('picks as lists pick: alone, Ctrl one more, Shift everything between', async () => {
		const { model, dispose } = await modelOf()
		const [first, second, third] = model.shown()
		model.pick(first)
		expect(model.picked()?.id).toBe(first.id)
		model.pick(third, { ctrl: true })
		expect(model.pickedMany()).toHaveLength(2)
		expect(model.picked()).toBeUndefined()
		model.pick(first)
		model.pick(third, { shift: true })
		expect([...model.selected()]).toEqual([first.id, second.id, third.id])
		dispose()
	})

	it('opens at a file whatever the filters were, and shows it', async () => {
		const { model, dispose } = await modelOf()
		const asked: number[] = []
		model.attach({ upTo: (at) => asked.push(at), scrollTo: () => {} })
		model.kind.set('sound')
		model.reveal('textures/mud.png')
		expect(model.kind()).toBe('all')
		expect(model.picked()?.path).toBe('textures/mud.png')
		expect(asked).toEqual([model.ids().indexOf(model.picked()!.id)])
		dispose()
	})

	it('takes a file the map brings out on the second press: the first says what it is used by', async () => {
		const { model, removed, dispose } = await modelOf()
		model.pick(model.shown().find((asset) => asset.place === 'map')!)
		await model.remove()
		expect(model.confirming()).toBe(true)
		expect(removed).toEqual([])
		await model.remove()
		expect(removed).toEqual(['models/map-only.glb'])
		expect(model.selected().size).toBe(0)
		dispose()
	})

	it('takes in the files handed to what it offers the others, and picks the one file taken', async () => {
		const { model, provided, dispose } = await modelOf()
		await provided.api!.take([new File(['x'], 'tower.glb')])
		expect(model.picked()?.path).toBe('models/tower.glb')
		expect(model.picked()?.place).toBe('map')
		dispose()
	})

	it('compresses the models and pictures of the game’s picked, saying each one’s size before and after', async () => {
		const asked: string[] = []
		const project = {
			has: () => true,
			async compressAsset(folder: string, path: string) {
				asked.push(`${folder} ${path}`)
				if (path.endsWith('mud.png')) throw new Error('mud.png did not read as a picture')
				return path.endsWith('barrel.glb') ? { path, before: 3 * 1024 * 1024, size: 1024 * 1024 } : { path, before: 4, size: 4 }
			}
		}
		const { model, dispose } = await modelOf(project)
		// every file: the sound and the map's model among them, which are not compressed
		for (const asset of model.shown()) model.pick(asset, { ctrl: true })
		expect(model.pickedMany()).toHaveLength(5)
		await model.compress(model.pickedMany())
		expect(asked.sort()).toEqual([
			'games/assets-model models/props/barrel.glb',
			'games/assets-model models/props/crate.glb',
			'games/assets-model textures/mud.png'
		])
		const said = model.message().split('\n')
		expect(said).toContain('models/props/barrel.glb: 3.0 MB → 1.0 MB')
		expect(said).toContain('models/props/crate.glb: 4 B, as small as it was')
		expect(said).toContain('textures/mud.png: mud.png did not read as a picture')
		expect(said.at(-1)).toMatch(/^All of them: .* → /)
		// nothing that can be: said so, nothing asked
		asked.length = 0
		await model.compress(model.shown().filter((asset) => asset.kind === 'sound'))
		expect(asked).toEqual([])
		expect(model.message()).toMatch(/Nothing picked can be made smaller/)
		dispose()
	})

	it('compresses nothing without a project: the game’s folder is not written to', async () => {
		const { model, dispose } = await modelOf()
		await model.compress(model.shown())
		expect(model.message()).toMatch(/Nothing picked can be made smaller/)
		dispose()
	})
})

/** A stage as the details' view uses one: each model put on it after a wait of its own, what was done said */
function stageOf() {
	const done: string[] = []
	const waits = new Map<string, () => void>()
	const stage: AssetStageLike = {
		setModel: (model) =>
			new Promise((resolve) => {
				waits.set(model.src, () => {
					done.push(`shown ${model.src}`)
					resolve({ animations: [], meshes: [] })
				})
			}),
		clearModel: () => void done.push('cleared'),
		frame: () => void done.push('framed'),
		suspend: (hidden) => void done.push(hidden ? 'hidden' : 'drawn'),
		dispose: () => void done.push('gone')
	}
	return { stage, done, loaded: (src: string) => waits.get(src)!() }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the stage of the Assets panel’s details', () => {
	it('is made once, the first time a model is shown, and each model after is put on it in the place of the one before', async () => {
		const { stage, done, loaded } = stageOf()
		let made = 0
		const view = createRoot(() =>
			createAssetStage(async () => {
				made++
				return stage
			})
		)
		expect(view.state()).toEqual({ now: 'none' })
		// nothing: no stage made for it
		await view.show(undefined)
		expect(made).toBe(0)
		const first = view.show({ src: 'props/barrel.glb', scale: 1 })
		await settle()
		expect(view.state()).toEqual({ now: 'loading', src: 'props/barrel.glb' })
		loaded('props/barrel.glb')
		await first
		expect(view.state()).toEqual({ now: 'shown', src: 'props/barrel.glb' })
		const second = view.show({ src: 'props/crate.glb', scale: 1 })
		await settle()
		loaded('props/crate.glb')
		await second
		expect(made).toBe(1)
		expect(done).toEqual(['drawn', 'shown props/barrel.glb', 'framed', 'drawn', 'shown props/crate.glb', 'framed'])
		// a picture picked: nothing on it, and nothing drawn
		await view.show(undefined)
		expect(view.state()).toEqual({ now: 'none' })
		expect(done.slice(-2)).toEqual(['cleared', 'hidden'])
		view.dispose()
		await settle()
		expect(done.at(-1)).toBe('gone')
	})

	it('shows the model picked last: one picked while another loads comes after it, and one picked between not at all', async () => {
		const { stage, done, loaded } = stageOf()
		const view = createRoot(() => createAssetStage(async () => stage))
		const slow = view.show({ src: 'slow.glb', scale: 1 })
		// on its way onto the stage when the others are picked
		await settle()
		void view.show({ src: 'between.glb', scale: 1 })
		const last = view.show({ src: 'last.glb', scale: 1 })
		await settle()
		loaded('slow.glb')
		await slow
		await settle()
		loaded('last.glb')
		await last
		expect(done.filter((line) => line.startsWith('shown'))).toEqual(['shown slow.glb', 'shown last.glb'])
		expect(view.state()).toEqual({ now: 'shown', src: 'last.glb' })
	})

	it('says why a model did not show, and makes the stage again for the next where it could not be made', async () => {
		const { stage, loaded } = stageOf()
		let tries = 0
		const view = createRoot(() =>
			createAssetStage(async () => {
				if (++tries === 1) throw new Error('no WebGL')
				return stage
			})
		)
		await view.show({ src: 'rock.glb', scale: 1 })
		expect(view.state()).toEqual({ now: 'failed', src: 'rock.glb', why: 'no WebGL' })
		const again = view.show({ src: 'rock.glb', scale: 1 })
		await settle()
		loaded('rock.glb')
		await again
		expect(tries).toBe(2)
		expect(view.state()).toEqual({ now: 'shown', src: 'rock.glb' })
	})
})

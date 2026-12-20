/**
 * The Model view's model (design review D18), with no page and a stand-in for its stage: the model shown as it is
 * looked into, its parts as a tree from its file, a part picked from a mesh of the view, the look, the outline, a clip,
 * what is over the budget, its view's size kept, and its file imported and deleted
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'
import type { ModelAnatomy } from '@v12-engine/client/common'
import type { InspectedModel } from '#editor/editor/EditorClient'
import type { ModelStage } from '#editor/editor/ModelStage'
import { createModelViewModel, type ModelViewHost } from '#editor/editor/modelViewModel'

/** A knight of a body, a sword of two parts drawn apart, and a hand that is a bone of nothing drawn */
const ANATOMY = {
	tree: [
		{
			index: 0,
			name: 'Knight',
			kind: 'node',
			children: [
				{ index: 1, name: 'Body', kind: 'mesh', mesh: { primitives: [{ drawnAs: 'Body', triangles: 100 }] }, children: [] },
				{
					index: 2,
					name: 'Sword',
					kind: 'mesh',
					mesh: {
						primitives: [
							{ drawnAs: 'Sword_blade', triangles: 10 },
							{ drawnAs: 'Sword_hilt', triangles: 5 }
						]
					},
					children: []
				},
				{ index: 3, name: 'Hand', kind: 'bone', children: [] }
			]
		}
	],
	totals: { triangles: 20000, bones: 1 },
	file: { bytes: 4 * 1024 * 1024 }
} as unknown as ModelAnatomy

/** A stage that says what it was asked */
function stageOf() {
	const did: string[] = []
	const stage = {
		setModel: async (model: { hide?: string[] }) => (did.push(`model hide ${model.hide?.length}`), { animations: ['Idle', 'Walk'] }),
		frame: () => did.push('frame'),
		setLook: (look: { colour: string }) => (did.push(`look ${look.colour}`), [{ label: 'Steel', color: '#888', meshes: ['Sword_blade'] }]),
		outline: (meshes: string[], alone: boolean) => did.push(`outline ${meshes.join(',')}${alone ? ' alone' : ''}`),
		setShowBones: (on: boolean) => did.push(`bones ${on}`),
		play: (name?: string) => did.push(`play ${name}`),
		drawn: async () => ({ unit: { draws: 2 } }),
		invalidate: () => {},
		setLamp: (bright: number) => did.push(`lamp ${bright}`),
		setNight: (on: boolean) => did.push(`night ${on}`)
	}
	return { stage: stage as unknown as ModelStage, did }
}

function viewOf(where: 'map' | 'game' | 'shared' = 'map') {
	const said: string[] = []
	const inspected: InspectedModel[] = []
	const deleted: string[] = []
	const prefs: { modelView?: { width?: number; height?: number } } = {}
	const editor = {
		changes: { of: () => {} },
		prefs,
		setPrefs: (next: typeof prefs) => Object.assign(prefs, next),
		modelAnatomy: async () => ANATOMY,
		modelFileOf: () => where,
		assets: { levelsOf: () => undefined, folder: 'td' },
		importModel: async (files: File[]) => ({ ok: true, value: `models/${files[0].name}` }),
		deleteModel: async (file: string) => (deleted.push(file), { ok: true, value: undefined }),
		inspectModel: (model: InspectedModel) => inspected.push(model),
		said: <T>(result: T) => result,
		say: (text: string) => said.push(text)
	} as unknown as ModelViewHost
	const [model] = createSignal<InspectedModel>({ model: { src: 'models/knight.glb', scale: 1 }, title: 'knight', as: 'file' })
	const view = createRoot(() => createModelViewModel(editor, model))
	return { view, said, inspected, deleted, prefs }
}

describe('the Model view’s model', () => {
	it('shows the whole model on the stage it is given, with its clips, its legend and what it costs', async () => {
		const { view } = viewOf()
		const { stage, did } = stageOf()
		view.setStage(stage)
		await vi.waitFor(() => expect(view.drawn()).toEqual({ unit: { draws: 2 } }))
		// (its lamp is set as the stage comes, off)
		expect(did.filter((each) => !each.startsWith('lamp')).slice(0, 3)).toEqual(['model hide 0', 'frame', 'look as made'])
		expect(did).toContain('lamp 0')
		expect(view.clips()).toEqual(['Idle', 'Walk'])
		expect(view.legend().map((entry) => entry.label)).toEqual(['Steel'])
	})

	it('makes its parts a tree, and picks the part a mesh of the view is, the tree opened down to it', async () => {
		const { view } = viewOf()
		const { stage, did } = stageOf()
		view.setStage(stage)
		await vi.waitFor(() => expect(view.found().parts).toHaveLength(1))
		const knight = view.found().parts[0]
		// the hand, a bone of nothing drawn, is left out; the sword's two parts are its children
		expect(knight.children!.map((part) => part.label)).toEqual(['Body', 'Sword'])
		expect(view.expanded()).toContain('n:0')
		view.pickMesh('Sword_hilt')
		expect(view.picked()).toBe('p:Sword_hilt')
		expect(view.expanded()).toEqual(expect.arrayContaining(['n:0', 'n:2']))
		expect(did.at(-1)).toBe('outline Sword_hilt')
		view.setIsolate(true)
		expect(did.at(-1)).toBe('outline Sword_hilt alone')
		view.pickMesh(undefined)
		expect(view.pickedPart()).toBeUndefined()
	})

	it('draws it as it is set to, plays a clip, lights its lamp, and says what is over the budget', async () => {
		const { view } = viewOf()
		const { stage, did } = stageOf()
		view.setStage(stage)
		await vi.waitFor(() => expect(view.drawn()).toBeDefined())
		view.changeLook({ colour: 'part' })
		expect(did).toContain('look part')
		view.setClip('Walk')
		expect(did.at(-1)).toBe('play Walk')
		view.setLamp(2)
		expect(did.at(-1)).toBe('lamp 2')
		view.nightOn(true)
		expect(did.at(-1)).toBe('night true')
		expect(view.heavy(ANATOMY)).toEqual({
			triangles: '20,000 triangles is many for a unit seen from above',
			bones: false,
			bytes: '4.0 MB is big to load'
		})
	})

	it('keeps the view’s size as it was dragged, once', () => {
		const { view, prefs } = viewOf()
		view.keepSize(400, 300)
		expect(prefs.modelView).toEqual({ width: 400, height: 300 })
		view.keepSize(undefined, undefined)
		expect(prefs.modelView).toEqual({ width: 400, height: 300 })
	})

	it('imports files and looks into what they made; deletes its file once it is said to', async () => {
		const { view, said, inspected, deleted } = viewOf('map')
		await view.importModel([new File(['x'], 'tower.glb')])
		expect(inspected).toEqual([{ model: { src: 'models/tower.glb', scale: 1 }, title: 'tower.glb', as: 'file' }])
		const asked: string[] = []
		await view.remove(async (ask) => (asked.push(ask.message), false))
		expect(deleted).toEqual([])
		expect(asked).toEqual(['The map will no longer bring it.'])
		await view.remove(async () => true)
		expect(deleted).toEqual(['models/knight.glb'])
		expect(said).toEqual(['Imported models/tower.glb', 'Deleted models/knight.glb'])
		expect(view.working()).toBe(false)
	})
})

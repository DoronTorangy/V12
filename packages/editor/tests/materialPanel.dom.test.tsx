/**
 * The Material panel drawn (docs/editor/look.md#materials): a type with a model picked, its file's materials listed with
 * the meshes drawn with each; what is set of one a step of the history written into looks.json over the code's model
 * and laid over the view at once (drawn in the scene), undone with the history
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import type { ModelDef } from '@v12-engine/client'
import type { LooksFile } from '@v12-engine/client/looks-file'
import type { ModelAnatomy } from '@v12-engine/client/common'
import { createMaterialModel, type MaterialHost } from '#editor/editor/materialModel'
import type { EditorPanelProps } from '#editor/editor/panels'
import { MaterialPanel } from '#editor/ui/MaterialPanel.tsx'
import { createRoot } from 'solid-js'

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

const knight: ModelDef = { src: 'knight.glb', scale: 1 }

/** A file of two materials, one on a cape and one on a body and a helmet */
const anatomy = {
	tree: [
		{
			index: 0,
			name: 'root',
			kind: 'node',
			children: [
				{ index: 1, name: 'Body', kind: 'mesh', mesh: { index: 0, name: 'Body', primitives: [{ material: 0 }] }, children: [] },
				{ index: 2, name: 'Helmet', kind: 'mesh', mesh: { index: 1, name: 'Helmet', primitives: [{ material: 0 }] }, children: [] },
				{ index: 3, name: 'Cape', kind: 'mesh', mesh: { index: 2, name: 'Cape', primitives: [{ material: 1 }] }, children: [] }
			]
		}
	],
	materials: [
		{ index: 0, name: 'armor' },
		{ index: 1, name: 'cloth' }
	]
} as unknown as ModelAnatomy

/** As much of an editor as the panel takes: a game of a knight with a model, its looks file, the history */
function editorOf() {
	const steps: { name: string; do: () => void; undo: () => void; merge?: string }[] = []
	const taken: LooksFile[] = []
	const written: string[] = []
	const editor = {
		registry: { units: { keys: () => ['knight', 'peasant'] }, unit: (type: string) => ({ name: type === 'knight' ? 'Knight' : 'Peasant' }) },
		modelOfType: (type: string) => (type === 'knight' ? knight : undefined),
		modelAnatomy: async () => anatomy,
		view: {},
		files: { read: async () => undefined, watch: () => () => undefined, write: async (_name: string, text: string) => void written.push(text) },
		takeFile: (_def: unknown, file: LooksFile) => void taken.push(file),
		history: {
			step(step: { name: string; do: () => void; undo: () => void; merge?: string }) {
				step.do()
				steps.push(step)
			}
		}
	}
	return { editor, steps, taken, written }
}

function open() {
	const { editor, steps, taken, written } = editorOf()
	const place = document.createElement('div')
	document.body.append(place)
	undo.push(
		render(
			place,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<MaterialPanel editor={editor as unknown as EditorPanelProps['editor']} panel={{} as EditorPanelProps['panel']} />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
	)
	const at = (selector: string) => place.querySelector<HTMLElement>(selector)
	return { at, place, steps, taken, written }
}

describe('the Material panel’s model', () => {
	it('writes each change into the looks file over the code’s model, a knob turned again merged into one', () => {
		const { editor } = editorOf()
		let file: LooksFile = {}
		const merges: (string | undefined)[] = []
		const looks = { file: () => file, write: (next: LooksFile, _name: string, merge?: string) => void ((file = next), merges.push(merge)) }
		createRoot((dispose) => {
			const model = createMaterialModel(editor as unknown as MaterialHost, looks)
			// the types drawn with a model alone
			expect(model.types()).toEqual([{ value: 'knight', label: 'Knight' }])
			model.setType('knight')
			model.pick('armor')
			model.change({ color: [1, 0, 0] }, 'Colour of armor', 'color')
			model.change({ color: [0, 1, 0] }, 'Colour of armor', 'color')
			expect(file.knight?.model?.material).toEqual({ armor: { color: [0, 1, 0] } })
			expect(merges).toEqual(['material:knight:armor:color', 'material:knight:armor:color'])
			// what it says of every one, under the name's own
			model.pick('*')
			model.change({ roughness: 0.3 }, 'Roughness of every material')
			model.pick('armor')
			expect(model.def()).toEqual({ roughness: 0.3, color: [0, 1, 0] })
			expect(model.own()).toEqual({ color: [0, 1, 0] })
			model.change(null, 'Material armor as made')
			expect(file.knight?.model?.material).toEqual({ '*': { roughness: 0.3 } })
			dispose()
		})
	})
})

describe('the Material panel', () => {
	it('lists a type’s materials with their meshes, and writes a field set, undone with the history', async () => {
		const { at, place, steps, taken, written } = open()
		expect(place.textContent).toContain('Pick a unit type drawn with a model')
		// the type picked from its select (searched by typing: the kit's select over the registry's types)
		const field = await until(() => place.querySelector<HTMLElement>('[role="combobox"]'))
		field.click()
		const knightOption = await until(() =>
			[...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.includes('Knight'))
		)
		knightOption.click()
		const armor = await until(() => at('[data-material="armor"]'))
		expect(armor.textContent).toContain('Body, Helmet')
		expect(at('[data-material="cloth"]')!.textContent).toContain('Cape')
		armor.click()
		// both sides drawn: a step of the history, written into looks.json
		const row = [...place.querySelectorAll<HTMLElement>('[data-tip]')].find((each) => each.dataset.tip?.startsWith('Both sides'))!
		row.querySelector<HTMLElement>('[role="checkbox"], input[type="checkbox"], button')!.click()
		await until(() => steps.length > 0 || undefined)
		expect(steps).toHaveLength(1)
		expect(taken.at(-1)).toEqual({ knight: { model: { ...knight, material: { armor: { backFaces: true } } } } })
		expect(JSON.parse(written.at(-1)!).knight.model.material.armor.backFaces).toBe(true)
		await until(() => at('[data-material="armor"]')!.textContent?.includes('set'))
		// undone: the file as it was, laid again
		steps[0].undo()
		expect(taken.at(-1)).toEqual({})
	})
})

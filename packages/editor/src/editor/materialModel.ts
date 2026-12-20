import { createMemo, createResource, createSignal } from 'solid-js'
import type { MaterialDef, ModelDef } from '@v12-engine/client'
import { EVERY_MATERIAL, materialDefOf } from '#editor/editor/clientValues'
import type { LooksFile } from '@v12-engine/client/looks-file'
import type { MaterialFacts, ModelAnatomy } from '@v12-engine/client/common'
import type { EditorClient } from './EditorClient'

/*
 * What the Material panel shows and does (docs/editor/look.md#materials), with no page: a unit type's model picked, one
 * of its file's materials (or every one, `*`) by its name or by a mesh drawn with it, and what the look says of it
 * (`ModelDef.material`), changed field by field into the game's `looks.json` as steps of the history: laid at once over
 * the view (the scene draws it as it is set), saved with the map
 */

/** Takes out of a def what is left out (`undefined`): what the file is written with */
function trimmed(def: MaterialDef): MaterialDef {
	return Object.fromEntries(Object.entries(def).filter(([, value]) => value !== undefined)) as MaterialDef
}

/**
 * A model with what its look says of one of its materials changed: the fields given over what it said (one given as
 * `undefined` taken out), or with `null` nothing said of it. A material nothing is said of is taken out, and the model's
 * `material` with the last
 *
 * @internal
 */
export function withMaterialDef(model: ModelDef, name: string, patch: Partial<MaterialDef> | null): ModelDef {
	const { [name]: was, ...others } = model.material ?? {}
	const next = patch === null ? undefined : trimmed({ ...was, ...patch })
	const material = next && Object.keys(next).length ? { ...others, [name]: next } : others
	const { material: _, ...rest } = model
	return Object.keys(material).length ? { ...rest, material } : rest
}

/**
 * The looks file with a type's model as given: its entry's `model`, over what the code says. The rest of the file as it
 * was
 *
 * @internal
 */
export const withLookModel = (file: LooksFile, type: string, model: ModelDef): LooksFile => ({ ...file, [type]: { ...file[type], model } })

/** A material of the model's file as the panel lists it: its name and what its maker made it, the meshes drawn with it */
export interface MaterialRow {
	name: string
	facts?: MaterialFacts
	meshes: string[]
	/** Whether the look says something of it */
	said: boolean
}

/**
 * The materials of a file as the panel lists them: every one (`*`) first, then each by its name with the meshes drawn
 * with it, as its anatomy says; what the look says of a name the file has not got, after
 *
 * @internal
 */
export function materialRows(anatomy: ModelAnatomy | undefined, model: ModelDef | undefined): MaterialRow[] {
	const meshes = new Map<number, string[]>()
	const walk = (nodes: ModelAnatomy['tree']) => {
		for (const node of nodes) {
			for (const primitive of node.mesh?.primitives ?? [])
				if (primitive.material !== undefined)
					meshes.set(primitive.material, [...(meshes.get(primitive.material) ?? []), node.mesh!.name || node.name])
			walk(node.children)
		}
	}
	walk(anatomy?.tree ?? [])
	const said = new Set(Object.keys(model?.material ?? {}))
	const rows: MaterialRow[] = [{ name: EVERY_MATERIAL, meshes: [], said: said.has(EVERY_MATERIAL) }]
	for (const facts of anatomy?.materials ?? []) {
		if (rows.some((row) => row.name === facts.name)) continue
		rows.push({ name: facts.name, facts, meshes: [...new Set(meshes.get(facts.index) ?? [])], said: said.has(facts.name) })
	}
	for (const name of said) if (!rows.some((row) => row.name === name)) rows.push({ name, meshes: [], said: true })
	return rows
}

/** What the Material panel needs of the editor */
export type MaterialHost = Pick<EditorClient, 'registry' | 'modelOfType' | 'modelAnatomy' | 'view'>

/** What the panel writes the looks file with (`usePanelFile`) */
export interface MaterialFile {
	file: () => LooksFile
	write(next: LooksFile, name: string, merge?: string): void
}

/**
 * The Material panel's state and what it does: the type picked (one with a model), the material picked, what the look
 * says of it, and its changes, each a step of the history written into `looks.json`
 *
 * @internal
 */
export function createMaterialModel(editor: MaterialHost, looks: MaterialFile) {
	/** The types drawn with a model, by name */
	const types = createMemo(() =>
		[...editor.registry.units.keys()]
			.filter((type) => !!editor.modelOfType(type))
			.map((type) => ({ value: type, label: editor.registry.unit(type).name ?? type }))
			.sort((a, b) => a.label.localeCompare(b.label))
	)
	const [type, setType] = createSignal<string>()
	const [picked, pick] = createSignal<string>(EVERY_MATERIAL)
	/** The model as it is drawn now: the file's over the code's, once written */
	const model = (): ModelDef | undefined => {
		const chosen = type()
		if (!chosen) return undefined
		return looks.file()[chosen]?.model ?? editor.modelOfType(chosen)
	}
	const [anatomy] = createResource(
		() => model()?.src,
		(src) => editor.modelAnatomy(src).catch(() => undefined)
	)
	const rows = () => materialRows(anatomy(), model())
	/** What the look says of the material picked, as it is drawn: every material's with its own over it */
	const def = (): MaterialDef => {
		const drawn = model()
		return (drawn && materialDefOf(drawn, picked())) ?? {}
	}
	/** What the look says of it alone */
	const own = (): MaterialDef => model()?.material?.[picked()] ?? {}
	/** Changes what the look says of the material picked, a step of the history (`merge`: a knob turned again is one) */
	const change = (patch: Partial<MaterialDef> | null, name: string, merge?: string) => {
		const chosen = type()
		const drawn = model()
		if (!chosen || !drawn) return
		looks.write(
			withLookModel(looks.file(), chosen, withMaterialDef(drawn, picked(), patch)),
			name,
			merge && `material:${chosen}:${picked()}:${merge}`
		)
	}
	return { types, type, setType, picked, pick, model, anatomy, rows, def, own, change }
}

/** The Material panel's state (`createMaterialModel`) */
export type MaterialModel = ReturnType<typeof createMaterialModel>

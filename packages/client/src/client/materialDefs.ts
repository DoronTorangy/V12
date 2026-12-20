/**
 * What a model's look says of its materials (`ModelDef.material`), as data, for either renderer: a name's def over
 * what is said of every one (`materialDefOf`), the keys they are kept by (`materialDefKey`, `modelMaterialsKey`), and
 * one unit's own laid over its model (`withMaterials`: another model, drawn and baked as one). What Babylon makes of a
 * def is `modelMaterials.ts`'s; lite's, `lite/units/models.ts`'
 */
import type { MaterialDef, ModelDef } from './looks'

/**
 * Every material of a model's file, in `ModelDef.material`: a name's own is laid over it
 *
 * @beta
 */
export const EVERY_MATERIAL = '*'

/**
 * What a model's look says of one of its file's materials, by its name (`ModelDef.material`): what it says of every
 * one (`*`), with the name's own over it. Nothing where it says nothing
 *
 * @beta
 */
export function materialDefOf(model: Pick<ModelDef, 'material'>, name: string): MaterialDef | undefined {
	const all = model.material?.[EVERY_MATERIAL]
	const own = name === EVERY_MATERIAL ? undefined : model.material?.[name]
	if (!all || !own) return own ?? all
	return { ...all, ...own }
}

/** The keys of the defs met, worked out once a def (a Node Material's JSON is tens of kilobytes) */
const keys = new WeakMap<MaterialDef, string>()

/**
 * The key a material made with a def is kept by (`ModelLibrary`'s materials): what it says, a Node Material's JSON by a
 * sum of it. Empty for none
 *
 * @internal
 */
export function materialDefKey(def: MaterialDef | undefined): string {
	if (!def) return ''
	let key = keys.get(def)
	if (key === undefined) {
		keys.set(def, (key = JSON.stringify(def)))
	}
	return key
}

/**
 * The key of what a model's look says of its materials (`ModelDef.material`), each by its name: empty for nothing. What
 * a shared model of it is kept by, with the rest of it (`ModelLibrary.prototype`)
 *
 * @internal
 */
export function modelMaterialsKey(model: Pick<ModelDef, 'material'>): string {
	if (!model.material) return ''
	return Object.entries(model.material)
		.map(([name, def]) => `${name}=${materialDefKey(def)}`)
		.join(';')
}

/** The models with a unit's own materials laid over them, by the model then the materials' key: one def for each, kept */
const laid = new WeakMap<ModelDef, Map<string, ModelDef>>()

/**
 * A model with materials laid over its own, by name (`kit.setMaterial`): a def of its own, the same one each time for the
 * same materials, so its copies, its bakes and its spare copies are kept by it (`modelKey`). The model itself where
 * there are none
 *
 * @internal
 */
export function withMaterials(model: ModelDef, materials: Readonly<Record<string, MaterialDef>> | undefined): ModelDef {
	if (!materials) return model
	const names = Object.keys(materials)
	if (!names.length) return model
	const key = JSON.stringify(materials)
	let byKey = laid.get(model)
	if (!byKey) laid.set(model, (byKey = new Map()))
	let def = byKey.get(key)
	if (!def) {
		const material: Record<string, MaterialDef> = { ...model.material }
		for (const name of names) material[name] = { ...model.material?.[name], ...materials[name] }
		byKey.set(key, (def = { ...model, material }))
	}
	return def
}


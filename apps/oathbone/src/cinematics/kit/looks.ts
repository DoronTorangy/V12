/** Who an actor is, told from its model: its unit type, how such a one looks, sounds and how high its eyes are */
import type { AbilityLook, ModelDef, UnitLook } from '@v12-engine/client'
import type { AbilityDef } from '@v12-engine/engine'
import { folkRules } from 'folk'
import { actingStrides, looks, spells } from 'folk/view'

export { looks }

export const lookOf = (type: string | undefined): UnitLook | undefined => (type === undefined ? undefined : (looks as Record<string, UnitLook>)[type])

/** The unit type a model is of, by its file: `folk/tidesworn.glb`, and the same one's states and clips of a film (`folk/tidesworn.frozen.glb`) */
export function typeOf(model: ModelDef | string): string | undefined {
	const type = typeof model === 'string' ? model : /([^/.]+)(\.[^/]*)?$/.exec(model.src)?.[1]
	return type && lookOf(type) ? type : undefined
}

/**
 * How high the eyes of the named are in their models as they were made, before they are drawn at their size: the joint `lids`. A model made anew with
 * its head elsewhere fails the kit's test (`tests/filmKit.test.ts`), which says the new height
 */
export const EYES: Readonly<Record<string, number>> = {
	tidesworn: 1.709,
	whalebane: 1.734,
	cinderhart: 1.708,
	glazemother: 1.715,
	fusewick: 1.387,
	stormshepherd: 1.715,
	skyquiver: 1.758,
	herdfather: 1.923,
	duskregent: 1.953,
	silkreaver: 1.699,
	palewing: 1.73,
	krakenbride: 1.714,
	skarneth: 2.118
}
/** Who opens their mouth less than others while they talk, as a share of the usual: quiet people. A shout goes the whole way */
export const MUTTERS: Readonly<Record<string, number>> = { duskregent: 0.5, palewing: 0.55, fusewick: 0.6 }

/** The eyes of who is drawn with a model, `scale` times its size: about four fifths of the look's height where the model has no lids */
export function eyesOf(model: ModelDef, scale = 1): number {
	const type = typeOf(model)
	if (type && EYES[type]) return EYES[type] * model.scale * scale
	const look = lookOf(type)
	return ((look?.height ?? 2.2) - 0.35) * 0.84 * scale * (look ? 1 : model.scale)
}

/** Metres a second the feet cover in the walks made for films, where the model has them (`acting('tidesworn')`) */
export const stridesOf = (model: ModelDef, scale?: number) => (model.clipsFile ? actingStrides(typeOf(model) ?? '', scale) : {})

/** Beasts and engines, who are seen by the body and have no face of a person to frame */
const BEASTS = ['harborshell', 'thunderram', 'gloomstag', 'krakenarm']
export const isBeast = (type: string | undefined) => type !== undefined && BEASTS.includes(type)

export const spellOf = (ability: string): AbilityLook | undefined => (spells as Record<string, AbilityLook>)[ability]
const RULES = new Map((folkRules.abilities as readonly AbilityDef[]).map((each) => [each.id, each]))
export const ruleOf = (ability: string): AbilityDef | undefined => RULES.get(ability)

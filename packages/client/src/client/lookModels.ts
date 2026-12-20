import type { EntityView } from './GameState'
import type { AbilityLooks, ModelDef, UnitLook, UnitLooks } from './looks'

/** The models a look is drawn with: its own, its other looks, what it shoots (`shot` makes a model of a path), its simpler one, its stages */
export function modelsOfLook(look: UnitLook, shot: (src: string) => ModelDef): ModelDef[] {
	const models = [look.model, ...Object.values(look.looks ?? {})].filter((model): model is ModelDef => !!model)
	if (look.shot?.model) models.push(shot(look.shot.model))
	// the simpler model its copies are baked from
	if (typeof look.baked === 'object' && look.baked.model) models.push(look.baked.model)
	// the models of the stages it goes up through, and of its upgrade's (the file is what is loaded)
	const going = typeof look.construction === 'object' ? look.construction : undefined
	for (const stage of [...(going?.stages ?? []), ...(going?.upgrade?.stages ?? [])])
		if (stage.model) models.push(typeof stage.model === 'string' ? shot(stage.model) : stage.model)
	return models
}

/**
 * The buffs that draw their carrier as another unit type (`AbilityLook.drawnAs`: a polymorph), to that type, where the
 * view has a look for it
 *
 * @internal
 */
export function polymorphsOf(abilityLooks: AbilityLooks, unitLooks: UnitLooks): Map<string, string> {
	const made = new Map<string, string>()
	for (const [buff, look] of Object.entries(abilityLooks)) if (look.drawnAs && unitLooks[look.drawnAs]) made.set(buff, look.drawnAs)
	return made
}

/**
 * The unit type an entity is drawn as: the one a buff it carries draws it as (`polymorphsOf`), the one it looks like
 * (`likeness`), or its own
 *
 * @internal
 */
export function typeDrawnAs(entity: Pick<EntityView, 'state' | 'likeness' | 'def'>, polymorphs: ReadonlyMap<string, string>): string {
	const buffs = polymorphs.size ? entity.state.buffs : undefined
	if (buffs)
		for (const buff of buffs) {
			const as = polymorphs.get(buff)
			if (as) return as
		}
	return entity.likeness?.type ?? entity.def.id
}

/**
 * How much larger than the folk have them things are drawn in this mode: one plays from far above, one hero among few, and has to read who is who at a
 * glance. What they take up in the rules grows with it, a little (`WIDER` in `numbers.ts`)
 */
import type { EntityView, ModelDef, UnitLook } from '@v12-engine/client'
import type { UnitTypeDef } from '@v12-engine/engine'

const LARGER = { hero: 1.28, minion: 1.32, beast: 1.25, huge: 1.1, building: 1.22, called: 1.2 } as const

/** What is drawn larger, by what it is: nothing of what only lies or hangs there */
function largerBy({ hero, tags = [], kind }: UnitTypeDef): number {
	const is = (tag: string) => tags.includes(tag)
	if (hero || is('image')) return LARGER.hero
	if (is('guardian') || is('gaol') || is('host')) return LARGER.huge
	if (is('minion')) return LARGER.minion
	if (is('beast')) return LARGER.beast
	if (is('structure') && kind === 'building') return LARGER.building
	if (is('called') || is('summon') || is('risen')) return LARGER.called
	return 1
}

/** Each model at its larger size, made once: a look may pick one anew each frame (`UnitLook.modelFor`) */
function enlarger(by: number): (model: ModelDef) => ModelDef {
	const made = new WeakMap<ModelDef, ModelDef>()
	return (model) => {
		let large = made.get(model)
		if (!large) made.set(model, (large = { ...model, scale: (model.scale ?? 1) * by }))
		return large
	}
}

/** A look as large as its type is drawn here */
export function sized(type: UnitTypeDef | undefined, look: UnitLook): UnitLook {
	const by = type ? largerBy(type) : 1
	if (by === 1) return look
	const large = enlarger(by)
	const { modelFor } = look
	return {
		...look,
		height: look.height * by,
		...(look.model && { model: large(look.model) }),
		...(look.looks && { looks: Object.fromEntries(Object.entries(look.looks).map(([name, model]) => [name, large(model)])) }),
		...(modelFor && {
			modelFor: (entity: EntityView) => {
				const model = modelFor(entity)
				return model && large(model)
			}
		})
	}
}

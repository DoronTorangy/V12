/**
 * What the screens are told of abilities for their looks (E2E-PLAN AB19): the areas on the ground that last
 * (`Snapshot.areas`: a zone for its life, a delayed blast until it goes off), with their shape and time
 */
import { type EffectDef, type EffectShape, lowerChain } from '#engine/defs'
import { snapshotField } from '../replication'
import type { AreaState } from '../session/protocol'
import { type EffectContext, zoneContext } from './effects'
import { effectArea } from './shapes'
import { effectIndex, effectOfList } from './effectIndex'

/** What a list of effects covers where it lands, for the screen: the first of its effects with an area */
function listArea(context: EffectContext, effects: readonly EffectDef[]) {
	for (const effect of lowerChain(effects)) {
		const area = effectArea(context, effect)
		if (area) return area
	}
	return undefined
}

/** Rounded for the screen: a hundredth of a cell is nothing to see */
const r = (n: number) => Math.round(n * 100) / 100

/**
 * The areas of abilities on the ground the player is told of (`Snapshot.areas`): zones for their life and delayed
 * blasts until they go off, with their shape, their place and the seconds left; their side's, and others' where the
 * player sees them. None to a computer
 */
export const areasPart = snapshotField('areas', (view) => {
	if (view.forComputer) return undefined
	const { world } = view
	if (!world.zones.length && !world.delayed.length) return undefined
	const areas: AreaState[] = []
	const tell = (
		kind: AreaState['kind'],
		context: EffectContext,
		shape: { shape: EffectShape; x: number; z: number; heading: number; radius: number; length: number; width: number; angle: number },
		left: number,
		effect: EffectDef | undefined,
		extra: Partial<AreaState>
	) => {
		const { caster, ability, level } = context
		const ours = view.isAlly(caster.owner)
		if (!ours && !view.sees(shape.x, shape.z) && !view.sees(context.point.x, context.point.z)) return
		const index = effect && effectIndex(ability, effect)
		areas.push({
			kind,
			ability: ability.id,
			level,
			...(index !== undefined && { effect: index }),
			...(view.knows(caster) && { source: caster.id }),
			shape: shape.shape,
			x: r(shape.x),
			z: r(shape.z),
			heading: r(shape.heading),
			radius: r(shape.radius),
			...(shape.length && { length: r(shape.length) }),
			...(shape.width && { width: r(shape.width) }),
			...(shape.angle && { angle: r(shape.angle) }),
			left: r(left),
			...(ours && { ours }),
			...extra
		})
	}
	for (const zone of world.zones) {
		const context = zoneContext(world, zone)
		const area = effectArea(context, zone.effect) ?? listArea(context, zone.effect.effects ?? [])
		if (!area) continue
		tell('zone', context, area, zone.left, zone.effect, { id: zone.id, ...(zone.follows !== undefined && { follows: zone.follows }) })
	}
	for (const entry of world.delayed) {
		const { caster, ability, level, point, from, heading } = entry
		const context: EffectContext = { world, caster, ability, level, point, ...(from && { origin: from }), ...(heading !== undefined && { heading }) }
		const area = listArea(context, entry.effects)
		if (!area) continue
		tell('delayed', context, area, entry.left, effectOfList(ability, entry.effects), entry.impact ? { impact: entry.impact } : {})
	}
	return areas.length ? areas : undefined
})

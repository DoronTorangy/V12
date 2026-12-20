import type { EffectContext } from './abilities/effects'
import type { EffectDef, ProxyOrigin } from './defs'
import type { Entity } from './entity'
import { hypot } from './exactMath'
import type { World } from './world'

/*
 * Proxies (E2E-PLAN AB17): units of a caster's its effects go off from, as from itself (`EffectCommon.origin`): a
 * ninja's shadows, a mage's ball, dark spheres, sand soldiers. Each picked is the context's `origin` for the effect
 * (AB1), the caster staying who does it; `sendProxy` (`abilities/effects/proxy.ts`) moves one to
 * where it was aimed
 */

/** Who put a unit down, where the ground objects pack says (`madeBy`): read by its id, so that this brings in none of the pack */
const MADE_BY = 'core.madeBy'

/** Whether a unit is the caster's: put down by it, or, where nothing says who put it down, its owner's */
function isOf(world: World, unit: Entity, caster: Entity): boolean {
	const component = world.registry.component(MADE_BY)
	const made = component && (unit.get(component) as { by: number } | undefined)
	return made ? made.by === caster.id : unit.owner === caster.owner
}

/**
 * The units of the caster's an effect with a proxy origin goes off from (`ProxyOrigin`), in the order it goes off from
 * them: those of its type that are the caster's (put down by it: `madeBy`; or its owner's where nothing says who put one
 * down), within its `range` of the caster and `near` where it was aimed, and of those the ones it picks. The caster is
 * not among them (`ProxyOrigin.caster` says when it goes off from it too). For a game's own effect, and a screen
 *
 * @beta
 */
export function proxiesOf(context: Pick<EffectContext, 'world' | 'caster' | 'point'>, origin: ProxyOrigin): Entity[] {
	const { world, caster, point } = context
	const found: Entity[] = []
	const candidates = origin.range === undefined ? world.units.values() : world.spatial.query(caster.pos.x, caster.pos.z, origin.range + 2)
	for (const unit of candidates) {
		if (unit === caster || !unit.alive || unit.hidden || unit.def.id !== origin.proxy || !isOf(world, unit, caster)) continue
		if (origin.range !== undefined && hypot(unit.pos.x - caster.pos.x, unit.pos.z - caster.pos.z) > origin.range) continue
		if (origin.near !== undefined && hypot(unit.pos.x - point.x, unit.pos.z - point.z) > origin.near) continue
		found.push(unit)
	}
	// in the order they came into the world, whatever order they were found in
	found.sort((a, b) => a.id - b.id)
	switch (origin.pick ?? 'nearest') {
		case 'all':
			return found
		case 'newest':
			return found.slice(-1)
		case 'oldest':
			return found.slice(0, 1)
		default: {
			let best: Entity | undefined
			let gap = Infinity
			for (const unit of found) {
				const d = hypot(unit.pos.x - point.x, unit.pos.z - point.z)
				if (d < gap) [best, gap] = [unit, d]
			}
			return best ? [best] : []
		}
	}
}

/**
 * Runs an effect with a proxy origin (`EffectCommon.origin`): once from the caster where it says so, and once from each
 * proxy it picks, that one the `origin` (its place the `point` with `at: 'proxy'`, and the `target` with `target`)
 *
 * @internal
 */
export function fromProxies(context: EffectContext, effect: EffectDef, each: (context: EffectContext) => void): void {
	const origin = effect.origin!
	const picked = proxiesOf(context, origin)
	const fromCaster = origin.caster === true || (origin.caster === 'otherwise' && !picked.length)
	const atProxy = origin.at === 'proxy'
	if (fromCaster) each(atProxy ? { ...context, point: { x: context.caster.pos.x, z: context.caster.pos.z } } : context)
	for (const proxy of picked) {
		if (!proxy.alive) continue
		each({
			...context,
			origin: proxy,
			...(atProxy && { point: { x: proxy.pos.x, z: proxy.pos.z } }),
			...(origin.target && { target: proxy })
		})
	}
}

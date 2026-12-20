/**
 * Sight: the engine's effects that show a spot (`EffectTypes.reveal`) and find what is invisible (`detect`)
 */
import { detection, distanceToEdge, type Entity } from '#engine/entity'
import { valueOf } from '../amounts'
import { defineEffect } from '../effects'

const near: Entity[] = []

/** The caster's team sees the spot for a while, with nothing standing there */
export const revealEffect = defineEffect({ type: 'reveal', run: (context, effect) => {
		const { world, caster, point } = context
		world.reveal(world.player(caster.owner).team, point, valueOf(context, effect.radius, undefined, 8), valueOf(context, effect.duration, undefined, 5))
	}, fields: ['duration'] })

/** Finds what is invisible around the spot: the caster's team sees it for as long as `duration` says */
export const detectEffect = defineEffect({ type: 'detect', run: (context, effect) => {
		const { world, caster, point } = context
		const team = world.player(caster.owner).team
		const radius = valueOf(context, effect.radius, undefined, 10)
		const seconds = valueOf(context, effect.duration, undefined, 8)
		for (const entity of world.spatial.query(point.x, point.z, radius, near)) {
			if (!entity.alive || !world.sight.isInvisible(entity) || !world.areEnemies(caster.owner, entity.owner)) continue
			if (distanceToEdge(point, entity) > radius) continue
			let found = entity.get(detection)
			if (!found) entity.set(detection, (found = new Map()))
			found.set(team, Math.max(found.get(team) ?? 0, seconds))
		}
	}, fields: ['duration'] })

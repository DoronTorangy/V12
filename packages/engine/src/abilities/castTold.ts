import { abilityCast, castCancelled, castStarted, channelEnded, channelStarted } from '#engine/engineEvents'
import { replicateEvent } from '../replication'
import { aimOf } from '../defs'

/**
 * What players are told of casting (the cast order's events): the wind-up, a channel's start and end, the cast. Beside
 * the abilities, whose order emits them
 */

/** A spell being wound up, to those who see the caster: where it aims, and for how long */
export const toldWindup = replicateEvent(castStarted, 'windup', ({ caster, ability, point, duration }, view) => {
	if (!duration || !view.knows(caster)) return undefined
	const aim = point ?? caster.pos
	// what an item gives is at its first level
	const level = caster.abilities.find((state) => state.id === ability.id)?.level || 1
	return { type: 'windup', id: caster.id, ability: ability.id, level, x: aim.x, z: aim.z, duration }
})

/** A wind-up called off, to those who see the caster: its shape on the ground goes (B46) */
export const toldCastCancelled = replicateEvent(castCancelled, 'castCancelled', ({ caster, ability }, view) =>
	view.knows(caster) ? { type: 'castCancelled', id: caster.id, ability: ability?.id } : undefined
)

/** A channel begun, to those who see the caster */
export const toldChannelStarted = replicateEvent(channelStarted, 'channel', ({ caster, ability, duration }, view) =>
	view.knows(caster) ? { type: 'channel', id: caster.id, ability: ability.id, on: true, duration } : undefined
)

/** A channel over, to those who see the caster */
export const toldChannelEnded = replicateEvent(channelEnded, 'channel', ({ caster, ability, interrupted }, view) =>
	view.knows(caster) ? { type: 'channel', id: caster.id, ability: ability.id, on: false, interrupted } : undefined
)

/** A cast, to those who see the caster or where it lands */
export const toldCast = replicateEvent(abilityCast, 'cast', ({ caster, ability, level, target, point, charged }, view) => {
	if (!view.knows(caster) && !view.sees(point.x, point.z)) return undefined
	const aim = aimOf(ability, level)
	const radius = aim?.shape === 'circle' ? aim.radius : 0
	return {
		type: 'cast',
		id: view.knows(caster) ? caster.id : undefined,
		ability: ability.id,
		level,
		x: point.x,
		z: point.z,
		target: target && view.knows(target) ? target.id : undefined,
		radius: radius || undefined,
		charged
	}
})

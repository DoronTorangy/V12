import { attackStarted, impact, swingCancelled, missed as missedEvent, projectileRemoved } from '#engine/engineEvents'
import { replicateEvent, snapshotField } from '../replication'
import type { ProjectileState } from '../session/protocol'

/**
 * What players are told of fights (the combat system's events): a swing, a shot landing, a miss, a blast. Beside the
 * combat system, which emits them
 */

/** A swing, to those who see the attacker */
export const toldAttack = replicateEvent(attackStarted, 'attack', ({ attacker, target, weapon }, view) =>
	view.knows(attacker)
		? { type: 'attack', id: attacker.id, target: target && view.knows(target) ? target.id : undefined, ...(weapon > 0 && { weapon }) }
		: undefined
)

/** A swing called off before its blow, to those who see the attacker */
export const toldAttackCancelled = replicateEvent(swingCancelled, 'attackCancelled', ({ attacker }, view) =>
	view.knows(attacker) ? { type: 'attackCancelled', id: attacker.id } : undefined
)

/** A shot landing: to its side, and to those who see where */
export const toldShot = replicateEvent(projectileRemoved, 'shot', (shot, view) => {
	if (!view.isAlly(shot.owner) && !view.sees(shot.tx, shot.tz)) return undefined
	const target = shot.splash ? undefined : view.world.get(shot.target)
	return {
		type: 'shot',
		id: shot.id,
		x: shot.tx,
		z: shot.tz,
		target: target && view.knows(target) ? target.id : undefined,
		miss: shot.miss,
		crit: shot.crit
	}
})

/** A miss, to those who see who missed or who was missed */
export const toldMiss = replicateEvent(missedEvent, 'miss', ({ x, z, source, target }, view) =>
	(source && view.knows(source)) || (target && view.knows(target)) ? { type: 'miss', x, z } : undefined
)

/** A blast: to its side, and to those who see where */
export const toldImpact = replicateEvent(impact, 'impact', ({ x, z, radius, owner }, view) =>
	view.isAlly(owner) || view.sees(x, z) ? { type: 'impact', x, z, radius } : undefined
)

/** The projectiles in flight the player is told of: their side's, and those where they see (`Snapshot.projectiles`); none to a computer */
export const projectilesPart = snapshotField('projectiles', (view) => {
	const projectiles: ProjectileState[] = []
	if (view.forComputer) return projectiles
	const { world } = view
	for (const p of world.projectiles) {
		if (!view.isAlly(p.owner) && !view.sees(p.x, p.z)) continue
		const source = world.get(p.source)
		const state: ProjectileState = {
			id: p.id,
			x: p.x,
			z: p.z,
			kind: p.kind ?? '',
			owner: p.owner,
			crit: p.crit,
			damageType: p.type,
			look: p.look,
			source: source && view.knows(source) ? source.id : undefined
		}
		const target = p.splash ? undefined : world.get(p.target)
		if (target && view.knows(target)) state.target = target.id
		if (p.splash) {
			state.from = { x: p.sx, z: p.sz }
			state.to = { x: p.tx, z: p.tz }
		}
		projectiles.push(state)
	}
	return projectiles
})

/**
 * What each team of a world sees of its entities (`world.sight`): by the fog, what is invisible and who detects it, and
 * what the game makes of it (the `visible` hook: units in a bush)
 */
import { BuffFlag, buffFlags } from './abilities/buffs'
import { detection } from './entity'
import type { Entity } from './entity'
import { FOG_VISIBLE } from './fog'
import type { World } from './world'

/**
 * What each team sees of a world's entities
 *
 * @beta
 */
export class Sight {
	/**
	 * What is handed to the `visible` handlers, again and again, so that asking allocates nothing: the world's own, a
	 * handler that asks again getting an object of its own
	 */
	private readonly asking: { entity: Entity; team: number; visible: boolean } = { entity: undefined!, team: 0, visible: false }

	constructor(private readonly world: World) {}

	/** Whether a team currently sees the entity */
	sees(entity: Entity, team: number): boolean {
		if (entity.hidden) return false
		const owner = this.world.player(entity.owner)
		if (!owner.neutral && owner.team === team) return true
		const seen = this.inSight(entity, team)
		// what the game makes of it: units in brush, a tower that sees everything near it. Asked for every entity, team
		// and snapshot: the one object handed out again and again, so that asking allocates nothing
		if (!this.world.hooks.has('visible')) return seen
		// a handler that asks again, as it decides (a game's `seenBy`): an object of its own then
		const shared = this.asking.entity === undefined
		const asking = shared ? this.asking : { entity, team, visible: seen }
		asking.entity = entity
		asking.team = team
		asking.visible = seen
		const visible = this.world.hooks.run('visible', asking).visible
		if (shared) this.asking.entity = undefined!
		return visible
	}

	/** Whether an entity is invisible right now: by its type (`invisible`), or a buff that says so */
	isInvisible(entity: Entity): boolean {
		if (entity.unseen) return true
		if (!entity.buffs.length || !(buffFlags(this.world, entity) & BuffFlag.invisible)) return false
		for (const instance of entity.buffs) {
			const flag = this.world.registry.buff(instance.id).invisible
			if (typeof flag === 'function' ? flag(this.world, entity, instance) : flag) return true
		}
		return false
	}

	/** Whether a team sees an entity of someone else's, by the fog and what is invisible */
	private inSight(entity: Entity, team: number): boolean {
		if (this.isInvisible(entity) && !entity.get(detection)?.has(team)) return false
		// by whole cells, as the fog has them: a whole number is handed on as it is, where a fraction would be boxed for
		// each ask (every structure in every lit circle, every fog update)
		const { fog } = this.world
		const { x, z } = entity.pos
		if (entity.def.footprint) {
			// structures are visible as soon as any part of them is
			const hw = entity.halfWidth
			const hd = entity.halfDepth
			const left = Math.floor(x - hw + 0.5)
			const right = Math.floor(x + hw - 0.5)
			const front = Math.floor(z - hd + 0.5)
			const back = Math.floor(z + hd - 0.5)
			return (
				fog.stateAt(team, Math.floor(x), Math.floor(z)) === FOG_VISIBLE ||
				fog.stateAt(team, left, front) === FOG_VISIBLE ||
				fog.stateAt(team, right, front) === FOG_VISIBLE ||
				fog.stateAt(team, left, back) === FOG_VISIBLE ||
				fog.stateAt(team, right, back) === FOG_VISIBLE
			)
		}
		return fog.stateAt(team, Math.floor(x), Math.floor(z)) === FOG_VISIBLE
	}

	/**
	 * Whether a team has ever laid eyes on the entity. Kept up to date for structures only, see the fog system.
	 * A team that sees the whole map (out of the game, or a debug switch) has seen everything there is
	 */
	hasSeen(entity: Entity, team: number): boolean {
		return this.world.fog.isRevealed(team) || (entity.seenBy & this.world.fog.teamBit(team)) !== 0
	}
}

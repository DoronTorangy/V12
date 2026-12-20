/**
 * How things are hurt, healed and die in a world (`world.life`): damage through the hooks, armor and shields; healing;
 * death through its hooks, the entity leaving the world, a fallen hero waiting out of it. The world's `damage`, `heal`
 * and `kill` are this
 */
import { damaged, entityDied, healed as healedEvent } from '#engine/engineEvents'
import { dashing } from './dashing'
import { absorb, healthFloor, isInvulnerable, overheal } from './abilities/buffs'
import { footprintOf } from './defs'
import { type BuffInstance, type Entity, fighting, deposit } from './entity'
import type { Death } from './hooks'
import { hurtWhileChannelling } from './orders/cast'
import { cheatDeath } from './abilities/triggers'
import { clearOrders } from './orders/queue'
import { statsOf } from './stats'
import { expose } from './systems/fog'
import type { DamageOptions, DeathCause, DeathReason, World } from './world'
import { replicateEvent } from './replication'

/**
 * How a world's entities are hurt, healed and die
 *
 * @beta
 */
export class Life {
	/** Who died and is to be taken out of the world at the end of the tick (`World.step`) */
	readonly dead: Entity[] = []

	constructor(private readonly world: World) {}

	/**
	 * Deals damage. In order:
	 * 1. the `beforeDamage` hook, which can change the amount or call it off;
	 * 2. armor or magic resist take their part, then the damage is made more or less (`incomingDamage`, `outgoingDamage`:
	 *    `RuleSettings.combat.damageScale`), and shields take theirs;
	 * 3. the rest comes off the target's health, and it dies when nothing is left (see `kill`);
	 * 4. the `afterDamage` hook, for what follows from a hit: life steal, effects on hit.
	 */
	damage(target: Entity, amount: number, source?: Entity, options: DamageOptions = {}): void {
		// one already being killed takes no more: its death goes on as it began
		if (!target.alive || target.def.invulnerable || target.def.targetableBy || this.dying.has(target)) return
		// the cheat: what those who may use the debug tools own is not hurt
		if (this.world.cheats.invulnerable && this.world.debugPlayers.has(target.owner)) return
		// a buff that keeps it from harm (AB9): Divine Shield, a stasis
		if (target.buffs.length && isInvulnerable(this.world, target)) return
		const attack = options.attack ?? false
		const crit = options.crit ?? false
		const { ability, tags } = options
		let type = options.damageType ?? 'physical'
		// the event made only for a game that hears it: damage is dealt on every hit
		const { hooks } = this.world
		if (hooks.has('beforeDamage')) {
			const before = hooks.run('beforeDamage', { target, source, amount, type, attack, crit, ability, tags, cancelled: false })
			if (before.cancelled || !target.alive) return
			amount = before.amount
			type = before.type
		}
		const from = source ? statsOf(this.world, source) : undefined
		const { combat } = this.world.settings
		const own = statsOf(this.world, target)
		// armor or magic resist, then what makes it more or less for either side (`incomingDamage`, `outgoingDamage`)
		const arrived = Math.max(amount * combat.mitigation(type, own, from) * combat.damageScale(type, own, from), 0)
		// what counts hits takes one, however hard it is struck
		let dealt = target.def.uses ? 1 : target.buffs.length ? absorb(target, arrived) : arrived
		// a floor a buff keeps its health at (AB9): hurt down to it, never past it
		if (target.buffs.length && dealt > 0) {
			const floor = healthFloor(this.world, target)
			if (floor > 0 && target.health - dealt < floor) dealt = Math.max(target.health - floor, 0)
		}
		const taken = Math.min(dealt, target.health)
		target.health -= dealt
		target.hurtAt = this.world.time
		if (source && target.get(fighting)) target.get(fighting)!.lastAttacker = source.id
		// a recall, and whatever else is kept up only while unhurt, is broken off
		if (dealt > 0 && target.orders.length) hurtWhileChannelling(this.world, target)
		if (source && this.world.areEnemies(source.owner, target.owner)) expose(source, this.world.player(target.owner).team)
		this.world.events.emit(damaged, { target, source, amount: dealt, type, crit, attack, ability, tags })
		if (target.health <= 0)
			this.die(target, source, attack, 'damage', {
				type,
				amount: dealt,
				overkill: Math.max(dealt - taken, 0),
				crit,
				ability,
				tags,
				...(options.how && { how: options.how })
			})
		if (hooks.has('afterDamage')) hooks.run('afterDamage', { target, source, dealt, taken, type, attack, crit, ability, tags })
	}

	/**
	 * Gives health back, made more or less by what the target gets of it (`incomingHealing`:
	 * `RuleSettings.combat.healingScale`), then after the `beforeHeal` hook had its say. Returns how much of it was needed
	 */
	heal(target: Entity, amount: number, source?: Entity): number {
		if (!target.alive || amount <= 0 || this.dying.has(target)) return 0
		amount *= this.world.settings.combat.healingScale(statsOf(this.world, target), source && statsOf(this.world, source))
		if (amount <= 0) return 0
		const before = this.world.hooks.run('beforeHeal', { target, source, amount, cancelled: false })
		if (before.cancelled) return 0
		amount = before.amount
		const healed = Math.min(amount, target.maxHealth - target.health)
		// what spills over full health, where a buff of the healer's or the healed one's makes it a shield (`BuffDef.overheal`)
		if (amount > healed && (target.buffs.length || source?.buffs.length)) overheal(this.world, target, source, amount - Math.max(healed, 0))
		if (healed <= 0) return 0
		target.health += healed
		this.world.events.emit(healedEvent, { target, source, amount: healed })
		return healed
	}

	/**
	 * Kills an entity by the rules, not by damage: felled, cancelled, run out of time. `attack` says that an attack of
	 * the killer did it; `reason` why (`DeathReason`: `killed` when left out, or the game's own word, `sold`), for the
	 * hooks and the screen
	 */
	kill(entity: Entity, killer?: Entity, attack = false, reason: DeathReason = 'killed'): void {
		this.die(entity, killer, attack, reason)
	}

	/**
	 * How anything dies. In order:
	 * 1. the `beforeDeath` hook, which can keep it alive;
	 * 2. its orders and production are called off;
	 * 3. the `death` hook, while it still stands where it was: experience, loot, bounty;
	 * 4. it leaves the world (a fallen hero waits out of it to be brought back);
	 * 5. the `afterDeath` hook, for what follows: effects of the killer on a kill.
	 */
	private die(entity: Entity, killer: Entity | undefined, attack: boolean, reason: DeathReason, cause?: DeathCause): void {
		if (!entity.alive || this.dying.has(entity)) return
		if (this.world.hooks.run('beforeDeath', { entity, killer, attack, fromDamage: !!cause, cause, reason, cancelled: false }).cancelled) return
		// a passive that cheats death (`onFatal`, AB9), of a blow or a kill, not of what the rules take away
		if ((cause || reason === 'killed') && cheatDeath(this.world, entity)) return
		// from here on it is dying: still alive and where it was for the `death` hooks, but what they do to it, or what
		// what they do does to it (a blast that kills a neighbour whose own blast comes back), kills it no second time
		this.dying.add(entity)
		try {
			clearOrders(this.world, entity)
			this.world.leave(entity)
			// how the blow says it dies, for the `death` hook to keep or change
			const death: Death = { entity, killer, attack, cause, reason, ...(cause?.how && { how: cause.how }) }
			this.world.hooks.run('death', death)
			this.fall(entity, killer, attack, cause, death)
		} finally {
			this.dying.delete(entity)
		}
	}

	/** Who is being killed right now: their `death` hooks are running. They take no damage, no healing, and die once */
	private readonly dying = new Set<Entity>()

	/** Whether an entity is being killed right now: alive still, while its `death` hooks run, and past saving */
	isDying(entity: Entity): boolean {
		return this.dying.has(entity)
	}

	/** What follows the `death` hooks: the entity is gone from the world, and it is told */
	private fall(entity: Entity, killer: Entity | undefined, attack: boolean, cause: DeathCause | undefined, death: Death): void {
		entity.setAlive(false)
		entity.health = 0
		// what it carried, for what asks it after (an `onKill`'s effects, B44)
		if (entity.buffs.length) (death as { carried?: readonly BuffInstance[] }).carried = entity.buffs.slice()
		entity.clearBuffs()
		entity.remove(dashing)
		this.detach(entity)
		// what stays around, out of the world, until it is brought back: a fallen hero, where the heroes pack is on
		if (!this.world.hooks.has('fallenHero') || !this.world.hooks.run('fallenHero', { entity, killer, stays: false }).stays) this.dead.push(entity)
		this.world.events.emit(entityDied, { entity, killer, attack, cause, how: death.how, reason: death.reason })
		this.world.hooks.run('afterDeath', death)
		// a resource used up takes down what stood on it: there is nothing for it to stand on
		const above = this.world.get(entity.get(deposit)?.under)
		if (above?.alive && !this.isDying(above)) this.kill(above, undefined, false, 'removed')
	}

	private detach(entity: Entity): void {
		this.world.nav.removeAgent(entity.id)
		if (entity.isStructure) this.world.spatial.removeStatic(entity)
		if (entity.cell) {
			const fp = footprintOf(entity.def)
			this.world.grid.release(entity.cell.x, entity.cell.z, fp.w, fp.d, entity.id)
			this.world.nav.removeObstacle(entity.id)
		}
		// what stood on a resource: the resource has its ground again, and is free to be built on
		const under = this.world.get(entity.on)
		if (under?.get(deposit) && under.cell) {
			if (under.get(deposit)!.under === entity.id) under.get(deposit)!.under = undefined
			if (under.alive) {
				const fp = footprintOf(under.def)
				this.world.grid.occupy(under.cell.x, under.cell.z, fp.w, fp.d, under.id)
			}
		}
	}
}

/** A death, to those who see the dead: who killed it where they see the killer too (`SessionEvent` `death`) */
export const toldDeath = replicateEvent(entityDied, 'death', ({ entity, killer, attack, cause, how, reason }, view) => {
	if (!view.knows(entity)) return undefined
	const seen = killer && killer !== entity && view.knows(killer) ? killer : undefined
	return {
		type: 'death',
		id: entity.id,
		from: seen && { x: seen.pos.x, z: seen.pos.z },
		killer: seen?.id,
		killerType: seen?.def.id,
		attack,
		damageType: cause?.type,
		ability: cause?.ability,
		overkill: cause?.overkill,
		crit: cause?.crit,
		how,
		...(reason !== 'damage' && { reason }),
		...(cause?.tags?.length && { tags: [...cause.tags] })
	}
})

/** A hit, to those who see who took it: who dealt it where they see them too */
export const toldDamage = replicateEvent(damaged, 'damage', ({ target, source, amount, type, attack, crit, ability, tags }, view) => {
	if (!view.knows(target)) return undefined
	const seen = source && view.knows(source) ? source : undefined
	return {
		type: 'damage',
		id: target.id,
		amount,
		damageType: type,
		source: seen?.id,
		sourceType: seen?.def.id,
		attack,
		crit,
		ability: seen ? ability : undefined,
		tags
	}
})

/** Healing, to those who see who was healed */
export const toldHeal = replicateEvent(healedEvent, 'heal', ({ target, source, amount }, view) =>
	view.knows(target) ? { type: 'heal', id: target.id, amount, source: source && view.knows(source) ? source.id : undefined } : undefined
)

/** A critical strike's number over who took it */
export const toldCrit = replicateEvent(damaged, 'crit', ({ target, amount, crit }, view) =>
	crit && view.knows(target) ? { type: 'crit', id: target.id, amount: Math.round(amount) } : undefined
)

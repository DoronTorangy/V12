import { applyBuff, isSilenced, isStunned, removeBuff } from './abilities/buffs'
import { defineComponent } from './components'
import { defineCommand } from './commands'
import type { AbilityDef } from './defs'
import { channelEnded, channelStarted } from './engineEvents'
import type { Entity } from './entity'
import { atan2, cos, hypot, sin } from './exactMath'
import { defineListener } from './events'
import { ids, optional, point, string } from './fields'
import { defineHook } from './hooks'
import type { Vec2 } from './math'
import { type CastChannel, channelling, fire, notReady } from './orders/cast'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Holds and channels aimed as they go, an opt-in pack (E2E-PLAN AB15): an ability held to charge and let go (farther,
 * harder, or a tap's other effects), a channel whose aim follows the player's, and one kept up as the caster walks. A
 * game without it pays nothing for these; a tether (`channel.leash`) is the engine's own
 */

/**
 * The holds pack's id
 *
 * @beta
 */
export const HOLDS = 'core.holds'

/**
 * What a unit aims as it goes, told to its owner (whose pointer aims it): an ability it holds to charge (`held`: the
 * seconds held), or one it channels aimed (`AbilityDef.channel.aimed`, no `held`); where it was last aimed
 *
 * @beta
 */
export interface Aiming {
	/** The ability */
	ability: string
	/** The level it is cast at */
	level: number
	/** Seconds it has been held, for one held to charge: none for a channel */
	held?: number
	/** Where it was last aimed */
	point?: Vec2
}

/**
 * What a unit aims as it goes (`Aiming`): while it holds an ability to charge, or channels one aimed. Told to its owner
 *
 * @beta
 */
export const aiming = /* @__PURE__ */ defineComponent<Aiming>({
	id: 'core.aiming',
	replicate: 'owner',
	index: true,
	refs: (saved) => ({ abilities: [(saved as Aiming).ability] })
})

/**
 * A channel a unit keeps up as it walks (`AbilityDef.channel.walks`), as the cast order keeps one it stands in
 * (`CastChannel`)
 *
 * @beta
 */
export const walkingChannel = /* @__PURE__ */ defineComponent<CastChannel>({
	id: 'core.walkingChannel',
	index: true,
	refs: (saved) => ({ abilities: [(saved as CastChannel).ability] })
})

/**
 * How full an ability held to charge is (`AbilityDef.hold`), 0 to 1: none where the unit holds nothing
 *
 * @beta
 */
export function heldShare(world: World, entity: Entity): number | undefined {
	const held = entity.get(aiming)
	if (held?.held === undefined || !world.registry.abilities.has(held.ability)) return undefined
	const hold = world.registry.ability(held.ability).hold
	return hold ? Math.min(held.held / Math.max(hold.max, 1e-6), 1) : undefined
}

/** Where a hold let go at `aimed` goes off: brought as near as its reach held so long */
function reachedPoint(caster: Entity, ability: AbilityDef, share: number, aimed: Vec2): Vec2 {
	const range = ability.hold?.range
	if (!range) return aimed
	const reach = range.from + (range.to - range.from) * share
	const dx = aimed.x - caster.pos.x
	const dz = aimed.z - caster.pos.z
	const far = hypot(dx, dz)
	if (far <= reach) return aimed
	// aimed at its feet: the way it faces
	const way = far > 1e-6 ? atan2(dx, dz) : caster.facing
	return { x: caster.pos.x + sin(way) * reach, z: caster.pos.z + cos(way) * reach }
}

/** No longer held: the hold's buff off, the component gone */
function drop(world: World, entity: Entity, held: Aiming): void {
	entity.remove(aiming)
	if (!world.registry.abilities.has(held.ability)) return
	const buff = world.registry.ability(held.ability).hold?.buff
	if (buff) removeBuff(world, entity, buff, entity)
}

/**
 * Lets go of what a unit holds to charge (`AbilityDef.hold`), at `point` (where it was last aimed when left out): it
 * goes off as full as it was held, paid for then (`fire`), or a tap's effects where it was let go soon. False where it
 * held nothing, or what it held could not go off (the player told why)
 *
 * @beta
 */
export function releaseHold(world: World, entity: Entity, point?: Vec2): boolean {
	const held = entity.get(aiming)
	if (held?.held === undefined || !world.registry.abilities.has(held.ability)) return false
	const ability = world.registry.ability(held.ability)
	const hold = ability.hold
	const share = heldShare(world, entity) ?? 0
	drop(world, entity, held)
	const state = entity.abilities.find((each) => each.id === ability.id)
	if (!hold || !state || !entity.alive) return false
	const problem = notReady(world, entity, ability)
	if (problem) {
		world.message(entity.owner, problem)
		return false
	}
	const aimed = point ?? held.point ?? entity.pos
	const at = reachedPoint(entity, ability, share, aimed)
	if (hypot(at.x - entity.pos.x, at.z - entity.pos.z) > 0.05) entity.facing = atan2(at.x - entity.pos.x, at.z - entity.pos.z)
	state.point = { x: at.x, z: at.z }
	const tap = hold.tap && held.held < hold.tap.under ? hold.tap.effects : undefined
	fire(world, entity, ability, undefined, undefined, { share, ...(tap && { effects: tap }) })
	return true
}

/**
 * Aims what a unit aims as it goes (`Aiming`) at a point: what it holds to charge, or the channel it keeps up aimed
 * (`channel.aimed`: where it goes off at from now on, the caster turned to it). What the `aim` command does
 *
 * @beta
 */
export function aimAt(_world: World, entity: Entity, point: Vec2): void {
	const held = entity.get(aiming)
	if (!held) return
	held.point = { x: point.x, z: point.z }
	if (held.held !== undefined) return
	const channel = channelOf(entity, held.ability)
	if (!channel) return
	channel.point = { x: point.x, z: point.z }
	if (hypot(point.x - entity.pos.x, point.z - entity.pos.z) > 0.05) entity.facing = atan2(point.x - entity.pos.x, point.z - entity.pos.z)
}

/** The channel of an ability a unit keeps up: in its cast order, or as it walks */
function channelOf(entity: Entity, ability: string): CastChannel | undefined {
	const walking = entity.get(walkingChannel)
	if (walking?.ability === ability) return walking
	const order = entity.orders[0]
	const channel = order?.type === 'cast' ? (order.state.channel as CastChannel | undefined) : undefined
	return channel?.ability === ability && !channel.done ? channel : undefined
}

/**
 * Lets go of what the player's units hold of an ability (`releaseHold`): what the screen sends as the key is let go, or
 * on a click, with where the pointer is
 *
 * @beta
 */
export const releaseCommand = /* @__PURE__ */ defineCommand('release', { entities: optional(ids), ability: string, point: optional(point) }, (world, player, command) => {
	for (const entity of [...world.index.with(aiming)]) {
		if (entity.owner !== player || (command.entities && !command.entities.includes(entity.id))) continue
		if (entity.get(aiming)?.ability === command.ability) releaseHold(world, entity, command.point)
	}
})

/**
 * Aims what the player's units aim as they go of an ability (`aimAt`): what the screen sends, ten times a second at the
 * most, while one holds or channels it, for where the pointer is
 *
 * @beta
 */
export const aimCommand = /* @__PURE__ */ defineCommand('aim', { ability: string, point }, (world, player, command) => {
	for (const entity of world.index.with(aiming)) if (entity.owner === player && entity.get(aiming)?.ability === command.ability) aimAt(world, entity, command.point)
})

/** Holds charging, let go by themselves at their time; channels kept up as their casters walk */
const holdsSystem: System = {
	name: 'holds',
	phase: 'decide',
	before: ['abilities'],
	update(world, dt) {
		for (const entity of [...world.index.with(aiming)]) {
			const held = entity.get(aiming)
			if (held?.held === undefined) continue
			const ability = world.registry.abilities.has(held.ability) ? world.registry.ability(held.ability) : undefined
			// stunned, silenced or dead: let go of, for nothing
			if (!ability?.hold || !entity.alive || isStunned(world, entity) || isSilenced(world, entity, ability)) {
				drop(world, entity, held)
				continue
			}
			held.held += dt
			if (held.held >= (ability.hold.upTo ?? ability.hold.max)) releaseHold(world, entity)
		}
		for (const entity of [...world.index.with(walkingChannel)]) {
			const channel = entity.get(walkingChannel)
			if (!channel) continue
			const ability = world.registry.abilities.has(channel.ability) ? world.registry.ability(channel.ability) : undefined
			if (ability && entity.alive && !isStunned(world, entity) && !isSilenced(world, entity, ability)) {
				if (channelling(world, entity, channel, dt) === 'running') continue
			} else if (ability && !channel.done) {
				channel.done = true
				ability.channel?.interrupted?.(world, entity, channel.level)
				world.events.emit(channelEnded, { caster: entity, ability, interrupted: true })
			}
			entity.remove(walkingChannel)
		}
	}
}

/**
 * Holds and channels aimed as they go: what a game with it (`Rules.packs`) gets for abilities held to charge and let go
 * (`AbilityDef.hold`: cast, the hold starts where the caster stands, and it goes on with what it was doing; the `release`
 * command, the key let go or a click, sets it off as full as it was held: `HoldDef.range`, `scale`, a `tap`'s other
 * effects; it goes off by itself at `upTo`; a stun, a silence or its death lets go of it for nothing), channels aimed as
 * they go (`channel.aimed`: the `aim` command moves where they go off at) and channels kept up as the caster walks
 * (`channel.walks`). What a unit aims as it goes is the `aiming` component, told to its owner; `releaseHold`, `aimAt` and
 * `heldShare` in code
 *
 * @beta
 */
export function holdsPack(): GamePack {
	// cast: the hold starts, in place of the order; cast again while held, it is let go
	const press = defineHook({
		hook: 'beforeOrder',
		id: 'holds',
		run(world, event) {
			const { order, entity } = event
			const init = order.init as { ability?: string; point?: Vec2; item?: number }
			if (order.type !== 'cast' || !init.ability || init.item !== undefined || !world.registry.abilities.has(init.ability)) return
			const ability = world.registry.ability(init.ability)
			if (!ability.hold) return
			event.rejected = true
			const held = entity.get(aiming)
			if (held?.ability === ability.id && held.held !== undefined) {
				releaseHold(world, entity, init.point)
				return
			}
			const state = entity.abilities.find((each) => each.id === ability.id)
			if (!state || state.level < 1 || held || isStunned(world, entity)) return
			const problem = notReady(world, entity, ability)
			if (problem) {
				world.message(entity.owner, problem)
				return
			}
			entity.set(aiming, { ability: ability.id, level: state.level, held: 0, ...(init.point && { point: { x: init.point.x, z: init.point.z } }) })
			if (ability.hold.buff && world.registry.buffs.has(ability.hold.buff)) applyBuff(world, entity, ability.hold.buff, undefined, entity, state.level, ability.id)
		}
	})
	// a channel kept up as the caster walks: the cast order is done, the pack keeps it up
	const walks = defineHook({
		hook: 'afterCast',
		id: 'holds',
		run(world, event) {
			const { caster, ability, level, target, point, item } = event
			const kept = ability.channel
			if (!kept?.walks || item || !caster.alive) return
			const seconds = typeof kept.duration === 'function' ? kept.duration(world, caster, level) : kept.duration
			caster.set(walkingChannel, { ability: ability.id, level, target: target?.id, point: { x: point.x, z: point.z }, left: seconds, elapsed: 0 })
			world.events.emit(channelStarted, { caster, ability, duration: seconds })
		}
	})
	// a channel aimed as it goes: its caster aims it while it lasts
	const aimed = defineListener({
		id: 'holds.aimed',
		event: channelStarted,
		run(_world, { caster, ability }) {
			if (ability.channel?.aimed && caster.alive && !caster.get(aiming)) {
				const level = caster.abilities.find((each) => each.id === ability.id)?.level ?? 1
				caster.set(aiming, { ability: ability.id, level })
			}
		}
	})
	const ended = defineListener({
		id: 'holds.ended',
		event: channelEnded,
		run(_world, { caster, ability }) {
			const held = caster.get(aiming)
			if (held && held.held === undefined && held.ability === ability.id && !channelOf(caster, ability.id)) caster.remove(aiming)
		}
	})
	return {
		id: HOLDS,
		components: [aiming, walkingChannel],
		commands: [releaseCommand, aimCommand],
		systems: [holdsSystem],
		hooks: [press, walks],
		listeners: [aimed, ended]
	}
}

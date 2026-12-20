import { valueOf } from './abilities/amounts'
import { defineEffect, effectTargets } from './abilities/effects'
import { detection, type Entity, exposure } from './entity'
import { defineHook } from './hooks'
import { distSq } from './math'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Vision, an opt-in pack (E2E-PLAN AB18): a unit revealed for a time wherever it goes (a mark, a hunt), camouflage that
 * is seen only from near, and true sight that finds the invisible and the camouflaged. All of it goes through what a
 * team sees (`world.isVisibleTo`) and through `detection`, which the fog lights where the found one stands: so what the
 * rules pick, the computer players and each player's snapshot and fog agree
 */

/**
 * The vision pack's id
 *
 * @beta
 */
export const VISION = 'core.vision'

/**
 * Lets a team see a unit wherever it is for so many seconds (the longer of these and what it had): in the fog (lit where
 * it stands), in a bush, invisible or camouflaged. What the `revealUnit` effect does, for a game's own code. Works in any
 * game: the engine's fog and sight read it
 *
 * @beta
 */
export function revealUnit(world: World, entity: Entity, team: number, seconds: number): void {
	if (!entity.alive || seconds <= 0) return
	if (entity.scenery) world.wake(entity)
	let found = entity.get(detection)
	if (!found) entity.set(detection, (found = new Map()))
	found.set(team, Math.max(found.get(team) ?? 0, seconds))
}

/**
 * How near its enemies have to come to see a camouflaged unit (`BuffDef.camouflage`): the most of what its buffs say, or
 * undefined where it is not camouflaged
 *
 * @beta
 */
export function camouflageOf(world: World, entity: Entity): number | undefined {
	let most: number | undefined
	for (const instance of entity.buffs) {
		const camouflage = world.registry.buff(instance.id).camouflage
		if (camouflage === undefined) continue
		const range = typeof camouflage === 'function' ? camouflage(world, entity, instance) : camouflage
		if (most === undefined || range > most) most = range
	}
	return most
}

/** How far a unit finds the invisible and the camouflaged: its type's true sight, or the most of its buffs' */
function trueSightOf(world: World, entity: Entity): number {
	let most = entity.def.trueSight ?? 0
	for (const instance of entity.buffs) most = Math.max(most, world.registry.buff(instance.id).trueSight ?? 0)
	return most
}

/** The caster's team sees each unit it reaches for `duration` seconds, wherever it goes */
const revealUnitEffect = /* @__PURE__ */ defineEffect({
	type: 'revealUnit',
	run: (context, effect) => {
		const { world, caster } = context
		const team = world.player(caster.owner).team
		for (const target of effectTargets(context, effect, 'enemies')) revealUnit(world, target, team, valueOf(context, effect.duration, target, 4))
	},
	fields: ['duration']
})

/** Scratch of who stands about one with true sight, and about one camouflaged: each walked before anything else asks */
const near: Entity[] = []
const around: Entity[] = []

/**
 * Who is revealed by a buff or found by true sight this round: seen until the next (a round and a half, so that what
 * ends with its buff is not seen a round after), before `life` counts it down and the fog lights it
 */
const visionSystem: System = {
	name: 'vision',
	phase: 'cleanup',
	before: ['life', 'fog'],
	update(world, dt) {
		const keep = dt * 1.5
		for (const entity of world.units.values()) {
			if (!entity.alive || entity.hidden) continue
			for (const instance of entity.buffs) {
				if (!world.registry.buff(instance.id).revealed) continue
				const source = world.get(instance.source)
				if (source && source !== entity) revealUnit(world, entity, world.player(source.owner).team, keep)
			}
			const sight = trueSightOf(world, entity)
			if (!sight) continue
			const owner = world.player(entity.owner)
			if (owner.neutral) continue
			for (const other of world.spatial.query(entity.pos.x, entity.pos.z, sight + 2, near)) {
				if (!other.alive || other.hidden || !world.areEnemies(entity.owner, other.owner)) continue
				if (distSq(other.pos, entity.pos) > sight * sight) continue
				if (world.sight.isInvisible(other) || camouflageOf(world, other) !== undefined) revealUnit(world, other, owner.team, keep)
			}
		}
	}
}

/**
 * Vision: what a game with it (`Rules.packs`) gets for what is seen. A buff that reveals its carrier to the team of
 * whoever put it on (`BuffDef.revealed`), the `revealUnit` effect (the caster's team sees each it reaches for its
 * `duration`; `revealUnit` in code), camouflage (`BuffDef.camouflage`: enemies see the carrier only from that near) and
 * true sight (`UnitTypeDef.trueSight`, `BuffDef.trueSight`: the invisible and camouflaged enemies that near are found).
 * Everything that asks what a team sees goes by it (`world.isVisibleTo`: what units pick, the commands a player may give,
 * the computer players, each player's snapshot), and the fog is lit where a revealed or found unit stands, as for what a
 * `detect` found. Nothing of its own is saved: what is revealed is the `detection` component
 *
 * @beta
 */
export function visionPack(): GamePack {
	// seen only from near, unless found, revealed, or it attacked them a moment ago
	const camouflaged = defineHook({
		hook: 'visible',
		id: 'vision',
		run(world, event) {
			if (!event.visible) return
			const { entity, team } = event
			if (!entity.buffs.length) return
			const range = camouflageOf(world, entity)
			if (range === undefined) return
			if (entity.get(exposure)?.has(team) || entity.get(detection)?.has(team)) return
			const { x, z } = entity.pos
			for (const other of world.spatial.query(x, z, range + 2, around)) {
				if (other === entity || !other.alive || other.hidden) continue
				const owner = world.player(other.owner)
				if (owner.neutral || owner.team !== team) continue
				if (distSq(other.pos, entity.pos) <= range * range) return
			}
			event.visible = false
		}
	})
	return { id: VISION, effects: [revealUnitEffect], systems: [visionSystem], hooks: [camouflaged] }
}

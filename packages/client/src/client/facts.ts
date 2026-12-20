import { abilityAsCast, type AbilityDef, chargesLeft, type Message, type PlayerFacts, type ReadyFacts, type Registry, silences, type TargetFacts } from '@v12-engine/engine'
import type { EntityView, GameState } from './GameState'

/**
 * What a player's screen knows, put the way the engine's shared rules (`targetRefusal`, `abilityRefusal`,
 * `trainRefusal`) take it: the same facts the simulation gives them, from the snapshot instead of the world.
 * `apps/example/tests/client-rules.test.ts` checks that both come to the same answers.
 */

/** The player, for whether they can make something */
export function playerFacts(state: GameState): PlayerFacts {
	const me = state.me
	// every hero counts, the ones in a queue too
	const heroes = me.heroes.map((hero) => hero.type)
	for (const entity of state.entities.values()) {
		const queue = entity.queue
		if (!queue.length || !state.isMine(entity)) continue
		for (const item of queue) if (item.kind === 'unit' && state.registry.unit(item.id).hero) heroes.push(item.id)
	}
	return {
		resources: me.resources,
		supplyUsed: me.supplyUsed,
		supplyCap: me.supplyCap,
		...(me.supplies && { supplies: me.supplies }),
		tech: me.tech,
		heroes,
		unlocks: me.unlocks,
		race: state.player(state.playerId).race,
		availability: me.availability
	}
}

/**
 * An ability of a unit as its next cast is: with its window to be cast again open (`AbilityInfo.recast`), its recast
 * (`abilityAsCast`), aimed and paid as that is; the ability itself otherwise
 */
export function abilityNow(registry: Pick<Registry, 'ability'>, caster: EntityView | undefined, id: string): AbilityDef {
	return abilityAsCast(registry.ability(id), caster?.own?.abilities?.find((ability) => ability.id === id))
}

/** A unit of the player's and one of its abilities, for whether it can be used now: as it was reported */
export function readyFacts(
	state: GameState,
	caster: EntityView,
	ability: AbilityDef,
	ready: { level: number; cooldown: number; charges?: number; decided?: Message | null; recast?: unknown },
	noManaCosts = false,
	/** Filled in and given back, where there is one, rather than a new one made */
	out = {} as ReadyFacts
): ReadyFacts {
	out.level = ready.level
	// a recast waits for no cooldown, and spends no charge
	ability = abilityAsCast(ability, ready)
	out.cooldown = ready.recast ? 0 : ready.cooldown
	out.charges = chargesLeft(ability, ready)
	out.decided = ready.decided
	out.mana = caster.state.mana ?? 0
	out.health = caster.health
	out.maxHealth = caster.maxHealth
	out.spell = caster.def.hero?.spells?.includes(ability.id) ?? false
	out.silenced = silenced(state, caster, ability)
	out.noManaCosts = noManaCosts
	out.healthPerMana = healthPerManaOf(state, caster)
	out.item = undefined
	return out
}

/** What the caster pays in health for each point of mana, by the buffs it carries (`BuffDef.paysWithHealth`): 0 for mana */
function healthPerManaOf(state: GameState, caster: EntityView): number {
	let rate = 0
	for (const buff of caster.state.buffs ?? []) {
		const pays = state.registry.buff(buff).paysWithHealth
		if (pays) rate = Math.max(rate, pays === true ? 1 : pays)
	}
	return rate
}

function silenced(state: GameState, caster: EntityView, ability: AbilityDef): boolean {
	const buffs = caster.state.buffs
	if (buffs) for (const buff of buffs) if (silences(state.registry.buff(buff).silence, ability)) return true
	return false
}

/** A target, for whether an ability of a unit of the player's may be used on it */
export function targetFacts(state: GameState, caster: EntityView | undefined, target: EntityView): TargetFacts {
	const grounded = target.state.buffs?.some((buff) => state.registry.buff(buff).grounds) ?? false
	const relation = target === caster ? 'self' : state.isEnemy(target) ? 'enemy' : state.player(target.owner).neutral ? 'neutral' : 'ally'
	return {
		kind: target.def.kind,
		layer: target.def.flying && !grounded ? 'air' : 'ground',
		hero: !!target.def.hero,
		// a buff's that says so as data (AB9): what code decides is the simulation's to know
		invulnerable: !!target.def.invulnerable || (target.state.buffs?.some((buff) => state.registry.buff(buff).invulnerable === true) ?? false),
		...(target !== caster && target.state.buffs?.some((buff) => state.registry.buff(buff).untargetable === true) && { untargetable: true }),
		...(target.def.targetableBy && { targetableBy: target.def.targetableBy }),
		...(target.def.tags && { tags: target.def.tags }),
		relation,
		// what code decides is the simulation's to know: the screen goes by what is declared
		spellImmune: target.def.spellImmune === true || (target.state.buffs?.some((buff) => state.registry.buff(buff).spellImmune === true) ?? false)
	}
}

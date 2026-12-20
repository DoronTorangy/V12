import { defineEffect, effectTargets } from './abilities/effects'
import { valueOf } from './abilities/amounts'
import { defineCommand } from './commands'
import { defineComponent } from './components'
import type { AbilityState, Entity, PlayerId } from './entity'
import { id, string } from './fields'
import { defineHook } from './hooks'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Abilities changed at runtime, an opt-in pack (E2E-PLAN AB16): an ability given for a while or so many casts, one
 * giving way to another in its place (a stance, an awakened ability), one taken from another unit (a stolen ultimate), one
 * made into a better one for good (an inventor's augments), and a unit made the caster's (Charm). A game without it pays
 * nothing for these
 */

/**
 * The ability changes pack's id
 *
 * @beta
 */
export const ABILITY_CHANGES = 'core.abilityChanges'

/**
 * An ability a unit was given for a while (`grantAbility`, `swapAbility`, a stolen one): seconds `left`, casts left
 * (`uses`), and what it took the place of (`replaced`), back as it is gone
 *
 * @beta
 */
export interface AbilityGrant {
	/** The ability given */
	ability: string
	/** Seconds until it is gone, where it is for a time */
	left?: number
	/** Casts of it before it is gone, where it is for so many */
	uses?: number
	/** The ability it took the place of, as it was (its cooldown running on meanwhile): back in its place as this goes */
	replaced?: AbilityState
}

/**
 * What a unit's owner is told of its abilities given for a while (`AbilityGrant`): which, for how long, how many casts,
 * and in place of which
 *
 * @beta
 */
export interface GrantSent {
	/** The ability given */
	ability: string
	/** Seconds until it is gone */
	left?: number
	/** Casts of it before it is gone */
	uses?: number
	/** The ability it took the place of, by id */
	replaces?: string
}

/**
 * A unit's abilities given for a while (`AbilityGrant`), in the order they were given. Told to its owner
 *
 * @beta
 */
export const abilityGrants = /* @__PURE__ */ defineComponent<AbilityGrant[], GrantSent[]>({
	id: 'core.abilityGrants',
	replicate: 'owner',
	index: true,
	refs: (saved) => ({ abilities: (saved as AbilityGrant[]).flatMap((grant) => (grant.replaced ? [grant.ability, grant.replaced.id] : [grant.ability])) }),
	snapshot: (grants) =>
		grants.map((grant) => ({
			ability: grant.ability,
			...(grant.left !== undefined && { left: Math.ceil(grant.left) }),
			...(grant.uses !== undefined && { uses: grant.uses }),
			...(grant.replaced && { replaces: grant.replaced.id })
		}))
})

/**
 * Whose a unit made someone else's for a while (`convert` with a `duration`) was, and for how much longer
 *
 * @beta
 */
export interface Converted {
	/** Whose it was, and is again as the time is up */
	owner: PlayerId
	/** Seconds left */
	left: number
}

/**
 * Whose a unit made someone else's for a while was (`Converted`)
 *
 * @beta
 */
export const converted = /* @__PURE__ */ defineComponent<Converted>({ id: 'core.converted', index: true })

/**
 * Options of a change of a unit's abilities (`grantAbility`, `swapAbility`): its level, for how long or how many casts,
 * where on the card
 *
 * @beta
 */
export interface GrantOptions {
	/** The level it is given at: 1, or that of what it takes the place of, when left out */
	level?: number
	/** Seconds until it is gone (and what it took the place of back): for good when left out */
	until?: number
	/** Casts of it before it is gone: for good when left out */
	uses?: number
	/** Where among its abilities (and so on the card) it goes: after the rest when left out */
	slot?: number
}

/** The state of an ability as a unit is first given it */
const fresh = (world: World, ability: string, level: number): AbilityState => ({
	id: ability,
	level,
	cooldown: 0,
	autocast: world.registry.ability(ability).autocast ?? false
})

/** Keeps how long a change lasts, where it does not last for good */
function keep(entity: Entity, grant: AbilityGrant): void {
	if (grant.left === undefined && grant.uses === undefined && !grant.replaced) return
	entity.set(abilityGrants, [...(entity.get(abilityGrants) ?? []).filter((each) => each.ability !== grant.ability), grant])
}

/** The record of a change that lasts a while, of an ability a unit has */
const grantOf = (entity: Entity, ability: string) => entity.get(abilityGrants)?.find((grant) => grant.ability === ability)

/** Takes a change's record off */
function forget(entity: Entity, ability: string): void {
	const left = (entity.get(abilityGrants) ?? []).filter((grant) => grant.ability !== ability)
	if (left.length) entity.set(abilityGrants, left)
	else entity.remove(abilityGrants)
}

/**
 * Gives a unit an ability it has not (`GrantOptions`: at a level, for a while or so many casts, at a place on its card).
 * What lasts a while needs the ability changes pack (`abilityChangesPack`) to end; for good, it does not. False where
 * the ability is none or the unit has it already
 *
 * @beta
 */
export function grantAbility(world: World, entity: Entity, ability: string, options: GrantOptions = {}): boolean {
	if (!world.registry.abilities.has(ability) || entity.abilities.some((each) => each.id === ability)) return false
	const list = [...entity.abilities]
	const slot = Math.min(Math.max(options.slot ?? list.length, 0), list.length)
	list.splice(slot, 0, fresh(world, ability, options.level ?? 1))
	entity.setAbilities(list)
	keep(entity, { ability, ...(options.until !== undefined && { left: options.until }), ...(options.uses !== undefined && { uses: options.uses }) })
	return true
}

/**
 * Takes an ability off a unit; what it took the place of, where it was given in place of another for a while, is back
 * there. False where it had none
 *
 * @beta
 */
export function removeAbility(world: World, entity: Entity, ability: string): boolean {
	const at = entity.abilities.findIndex((each) => each.id === ability)
	if (at < 0) return false
	const grant = grantOf(entity, ability)
	forget(entity, ability)
	const list = [...entity.abilities]
	if (grant?.replaced && world.registry.abilities.has(grant.replaced.id)) list[at] = grant.replaced
	else list.splice(at, 1)
	entity.setAbilities(list)
	return true
}

/**
 * Puts an ability in the place of another of a unit's (`from`), at its level (or `options.level`): for good, or for a
 * while or so many casts (`until`, `uses`: then `from` is back, its cooldown having run on). A stance, an awakened
 * ability, a weapon of a set. False where it has no `from`, the new one is none or it has it already
 *
 * @beta
 */
export function swapAbility(world: World, entity: Entity, from: string, to: string, options: Omit<GrantOptions, 'slot'> = {}): boolean {
	const at = entity.abilities.findIndex((each) => each.id === from)
	if (at < 0 || !world.registry.abilities.has(to) || entity.abilities.some((each) => each.id === to)) return false
	const old = entity.abilities[at]
	// given back to what it took the place of, where it was itself in the place of another: that one in the end
	const before = grantOf(entity, from)
	forget(entity, from)
	const list = [...entity.abilities]
	list[at] = fresh(world, to, options.level ?? old.level)
	entity.setAbilities(list)
	const lasts = options.until !== undefined || options.uses !== undefined
	if (lasts)
		keep(entity, {
			ability: to,
			...(options.until !== undefined && { left: options.until }),
			...(options.uses !== undefined && { uses: options.uses }),
			replaced: before?.replaced ?? old
		})
	else if (before?.replaced) keep(entity, { ...before, ability: to })
	return true
}

/**
 * Makes an ability of a unit's into one it may become (`AbilityDef.upgrades`), for good: at its level, with its cooldown.
 * False where it has no such ability or that is not one it may become
 *
 * @beta
 */
export function upgradeAbility(world: World, entity: Entity, from: string, to: string): boolean {
	const state = entity.abilities.find((each) => each.id === from)
	if (!state || !world.registry.abilities.has(from) || !world.registry.ability(from).upgrades?.includes(to)) return false
	const cooldown = state.cooldown
	if (!swapAbility(world, entity, from, to)) return false
	entity.abilities.find((each) => each.id === to)!.cooldown = cooldown
	return true
}

/** What a change that lasted a while leaves as it ends: what it took the place of back, or nothing */
function end(world: World, entity: Entity, grant: AbilityGrant): void {
	if (entity.abilities.some((each) => each.id === grant.ability)) removeAbility(world, entity, grant.ability)
	else forget(entity, grant.ability)
}

/** Which of a unit's abilities a steal takes (`EffectFields.pick`) */
function picked(world: World, victim: Entity, pick: 'ultimate' | 'first' | 'random'): AbilityState | undefined {
	const castable = victim.abilities.filter(
		(state) => state.level >= 1 && world.registry.abilities.has(state.id) && world.registry.ability(state.id).target !== 'passive'
	)
	if (pick === 'first') return castable[0]
	if (pick === 'random') return castable.length ? castable[world.rng.int(0, castable.length - 1)] : undefined
	return castable.find((state) => world.registry.ability(state.id).ultimate)
}

const grantEffect = /* @__PURE__ */ defineEffect({
	type: 'grantAbility',
	run: (context, effect) => {
		const until = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		for (const entity of effectTargets(context, effect, 'allies'))
			if (entity.isUnit) grantAbility(context.world, entity, effect.ability, { level: effect.atLevel ?? context.level, until, uses: effect.uses })
	},
	fields: [
		{ path: 'ability', kind: 'id', of: 'abilities', hint: 'The ability given' },
		{ path: 'atLevel', kind: 'integer', min: 1, hint: 'The level it is given at: the effect’s own when left out' },
		'duration',
		{ path: 'uses', kind: 'integer', min: 1, hint: 'Casts of it before it is gone: for good with neither this nor a duration' }
	]
})

const swapEffect = /* @__PURE__ */ defineEffect({
	type: 'swapAbility',
	run: (context, effect) => {
		const until = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		swapAbility(context.world, context.caster, effect.from ?? context.ability.id, effect.ability, { level: effect.atLevel, until, uses: effect.uses })
	},
	fields: [
		{ path: 'ability', kind: 'id', of: 'abilities', hint: 'The ability that takes the other’s place' },
		{ path: 'from', kind: 'id', of: 'abilities', hint: 'The caster’s ability that gives way: the one the effect belongs to when left out' },
		{ path: 'atLevel', kind: 'integer', min: 1, hint: 'The level it is given at: that of the one it takes the place of when left out' },
		'duration',
		{ path: 'uses', kind: 'integer', min: 1, hint: 'Casts of it before the other is back: for good with neither this nor a duration' }
	]
})

const stealEffect = /* @__PURE__ */ defineEffect({
	type: 'stealAbility',
	run: (context, effect) => {
		const { world, caster, target, ability, level } = context
		if (!target?.alive || target === caster) return
		const stolen = picked(world, target, effect.pick ?? 'ultimate')
		if (!stolen) return
		const until = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		swapAbility(world, caster, ability.id, stolen.id, { level, until, uses: effect.uses ?? (until === undefined ? 1 : undefined) })
	},
	fields: [
		{ path: 'pick', options: ['ultimate', 'first', 'random'], hint: 'Which of the target’s abilities it takes: its ultimate when left out' },
		'duration',
		{ path: 'uses', kind: 'integer', min: 1, hint: 'Casts of it before it is given back: one when left out' }
	]
})

const convertEffect = /* @__PURE__ */ defineEffect({
	type: 'convert',
	run: (context, effect) => {
		const { world, caster } = context
		const until = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		for (const entity of effectTargets(context, effect, 'enemies')) {
			if (!entity.isUnit || entity.def.hero || entity.owner === caster.owner) continue
			const was = entity.get(converted)?.owner ?? entity.owner
			world.setOwner(entity, caster.owner)
			if (until !== undefined) entity.set(converted, { owner: was, left: until })
			else entity.remove(converted)
		}
	},
	fields: ['duration']
})

/** Changes that last a while running out, what they took the place of cooling down meanwhile; units made another's given back */
const changesSystem: System = {
	name: 'abilityChanges',
	phase: 'decide',
	after: ['abilities'],
	update(world, dt) {
		for (const entity of [...world.index.with(abilityGrants)]) {
			for (const grant of [...(entity.get(abilityGrants) ?? [])]) {
				if (grant.replaced) grant.replaced.cooldown = Math.max(grant.replaced.cooldown - dt, 0)
				if (grant.left === undefined) continue
				grant.left -= dt
				if (grant.left <= 0) end(world, entity, grant)
			}
		}
		for (const entity of [...world.index.with(converted)]) {
			const was = entity.get(converted)!
			was.left -= dt
			if (was.left > 0 && entity.alive) continue
			entity.remove(converted)
			if (entity.alive) world.setOwner(entity, was.owner)
		}
	}
}

/**
 * Makes one of a unit's abilities into one it may become (`upgradeAbility`): an inventor's augment chosen
 *
 * @beta
 */
export const upgradeAbilityCommand = /* @__PURE__ */ defineCommand('upgradeAbility', { entity: id, ability: string, into: string }, (world, player, command) => {
	const entity = world.get(command.entity)
	if (entity?.alive && world.mayCommand(player, entity)) upgradeAbility(world, entity, command.ability, command.into)
})

/**
 * Abilities changed at runtime: what a game with it (`Rules.packs`) gets. The effects `grantAbility` (an ability given,
 * for a while or so many casts), `swapAbility` (one in the place of another on the card, and back), `stealAbility` (the
 * target's ultimate in the place of the one cast, for one cast: Spellsnatch) and `convert` (the target the caster's: Charm);
 * an ability's `upgrades`, one chosen for good (the `upgradeAbility` command); what lasts a while kept in the
 * `abilityGrants` component, told to the owner (a stolen one shown in the place of what it took). `grantAbility`,
 * `removeAbility`, `swapAbility` and `upgradeAbility` in code
 *
 * @beta
 */
export function abilityChangesPack(): GamePack {
	// cast so many times: gone, and what it took the place of back
	const used = defineHook({
		hook: 'afterCast',
		id: 'abilityChanges',
		run(world, event) {
			if (event.item) return
			const grant = grantOf(event.caster, event.ability.id)
			if (grant?.uses === undefined) return
			grant.uses--
			if (grant.uses <= 0) end(world, event.caster, grant)
		}
	})
	return {
		id: ABILITY_CHANGES,
		components: [abilityGrants, converted],
		effects: [grantEffect, swapEffect, stealEffect, convertEffect],
		commands: [upgradeAbilityCommand],
		systems: [changesSystem],
		hooks: [used]
	}
}
